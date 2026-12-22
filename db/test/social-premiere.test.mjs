// VD-524: a premiere is a scheduled episode everyone waits for: one start, one shared answer, comments half an hour before.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { at, items, stage, word } from "./social-world.ts";

/** @type {import("./social-world.ts").World} */
let w;
/** @type {import("./social-world.ts").Named} */
let creator;
before(async () => {
  ({ w, creator } = await stage("socprem", "app.premieres"));
});
after(async () => {
  await w.close();
});

/** Past the release guards. @param {string} sql @param {unknown[]} values */
async function force(sql, values) {
  await w.admin.query("set session_replication_role = replica");
  await w.admin.query(sql, values);
  await w.admin.query("set session_replication_role = origin");
}
/** A drama nobody can see yet, its first episode planned so many minutes from now. @param {number} minutes */
async function planned(minutes) {
  const { id } = await w.drama(creator, 0);
  const episode = randomUUID();
  await force("update app.dramas set state = 'draft', published_at = null where id = $1", [id]);
  await w.admin.query(
    `insert into app.episodes (id, drama_id, owner_id, number, state, release_at)
     values ($1, $2, $3, 1, 'scheduled', now() + make_interval(mins => $4))`,
    [episode, id, creator.id, minutes],
  );
  return { id, episode };
}
/** @param {string} episode */
const read = (episode) => w.call(`GET /api/v1/public/premieres/${episode}`);
/** @param {string} episode */
const announce = (episode, who = creator) =>
  w.call(`PUT /api/v1/creator/episodes/${episode}/premiere`, who);

test("one shared answer gives the start and the server's time; the start follows the plan", async () => {
  const [me, { id, episode }] = [await w.named(), await planned(120)];
  assert.equal((await read(episode)).status, 404, "a plan alone tells nobody");
  assert.equal((await announce(episode, me)).status, 404);
  assert.equal((await w.call(`PUT /api/v1/creator/episodes/${episode}/premiere`)).status, 401);
  assert.equal((await announce(episode)).status, 200);
  const asked = Date.now();
  const [guest, signed] = await Promise.all([
    read(episode),
    w.call(`GET /api/v1/public/premieres/${episode}`, me),
  ]);
  assert.partialDeepStrictEqual(guest.body, {
    episode_id: episode,
    drama_id: id,
    title: "Secret title",
    number: 1,
    started: false,
    comments_open: false,
  });
  assert.equal(at(guest.body, "starts_at"), at(signed.body, "starts_at"));
  const server = new Date(word(guest.body, "server_time")).getTime();
  assert.ok(Math.abs(server - asked) < 2000, "the server's own time, within 2 s");
  assert.ok(Math.abs(new Date(guest.headers.get("date") ?? "").getTime() - asked) < 2000);
  assert.match(guest.headers.get("cache-control") ?? "", /s-maxage=[12],/u);
  assert.ok(!guest.text.includes(creator.id));
  await w.admin.query(
    "update app.episodes set release_at = release_at + interval '1 day' where id = $1",
    [episode],
  );
  assert.notEqual(at((await read(episode)).body, "starts_at"), at(guest.body, "starts_at"));
  await w.admin.query("update app.dramas set held = true where id = $1", [id]);
  assert.equal((await read(episode)).status, 404, "a held drama has no premiere");
});

test("an hour ahead at least, only a planned episode, and it can be taken back", async () => {
  const [soon, later] = [await planned(50), await planned(70)];
  assert.equal(at((await announce(soon.episode)).body, "code"), "MOVE_REFUSED");
  assert.equal((await announce(later.episode)).status, 200);
  const { episodes } = await w.drama(creator, 1);
  assert.equal(at((await announce(episodes[0] ?? "")).body, "code"), "MOVE_REFUSED");
  assert.equal(
    (await w.call(`DELETE /api/v1/creator/episodes/${later.episode}/premiere`, creator)).status,
    200,
  );
  assert.equal((await read(later.episode)).status, 404);
});

test("comments open half an hour before the start, pass the filter, and stay after it", async () => {
  const [me, { id, episode }] = [await w.named(), await planned(120)];
  await announce(episode);
  const path = `/api/v1/public/episodes/${episode}/comments`;
  assert.equal((await w.comment(me, episode, "Too early")).status, 404);
  assert.equal((await w.call(`GET ${path}`)).status, 404);
  await w.admin.query(
    "update app.episodes set release_at = now() + interval '29 minutes' where id = $1",
    [episode],
  );
  assert.equal(at((await read(episode)).body, "comments_open"), true);
  assert.equal((await w.comment(me, episode, "Cannot wait!")).status, 200);
  assert.equal((await w.comment(me, episode, "Tu kamina hai")).status, 200);
  const lines = await w.call(`GET ${path}?order=newest`);
  assert.partialDeepStrictEqual(items(lines.body), [{ text: "Cannot wait!" }]);
  assert.equal(at(lines.body, "open"), true);
  const line = `GET /api/v1/public/comments/${word(items(lines.body)[0] ?? null, "id")}`;
  assert.equal((await w.call(line)).status, 200, "the bell opens it before the start too");
  assert.equal(
    (await w.call(`GET /api/v1/episodes/${episode}`, me)).status,
    404,
    "the video stays unknown",
  );
  const { episode: plain } = await planned(20);
  assert.equal(
    (await w.comment(me, plain, "Is it out?")).status,
    404,
    "a plan without a premiere stays unknown",
  );
  await force("update app.dramas set state = 'published', published_at = now() where id = $1", [
    id,
  ]);
  await force(
    "update app.episodes set state = 'published', published_at = now(), release_at = now() where id = $1",
    [episode],
  );
  assert.equal(at((await read(episode)).body, "started"), true);
  assert.match(await w.newest(episode), /Cannot wait/u);
  assert.equal((await w.comment(me, episode, "What a start")).status, 200);
});

test("shares, posts, polls and premieres are closed to an ended session and to nobody at all", async () => {
  const [me, id] = [await w.named(), randomUUID()];
  await w.admin.query("update app.sessions set revoked_at = now() where id = $1", [me.session]);
  const routes = [
    "POST /api/v1/viewer/share",
    "GET /api/v1/creator/posts",
    `PUT /api/v1/creator/posts/${id}`,
    `DELETE /api/v1/creator/posts/${id}`,
    `GET /api/v1/me/polls?ids=${id}`,
    `PUT /api/v1/me/polls/${id}`,
    `PUT /api/v1/creator/episodes/${id}/premiere`,
    `DELETE /api/v1/creator/episodes/${id}/premiere`,
  ];
  for (const route of routes) {
    assert.equal(at((await w.call(route, me)).body, "code"), "SESSION_EXPIRED", route);
    assert.equal(at((await w.call(route)).body, "code"), "NOT_AUTHENTICATED", route);
  }
});
