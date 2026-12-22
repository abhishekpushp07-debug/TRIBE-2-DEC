// VD-514, VD-515: comments with one level of replies, one cached page for everyone, and three orders that hold.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { at, items, word, World } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Person} Person */
/** @type {typeof import("../../apps/worker/dist/src/social/counts.js")} */
let counts;
/** @type {Person} */
let creator;
/** @type {World} */
let w;

before(async () => {
  w = await World.open("soccomm", "app.comments");
  counts = await import("../../apps/worker/dist/src/social/counts.js");
  creator = await w.named();
});
after(async () => {
  await w.close();
});

/** `on` is an episode, or a comment under it. @param {Person} me @param {string | { episode: string, parent: string }} on @param {string} text */
async function say(me, on, text) {
  const id = randomUUID();
  const { episode, parent_id } =
    typeof on === "string" ? { episode: on } : { episode: on.episode, parent_id: on.parent };
  const body = { id, text, parent_id };
  const sent = await w.call(`POST /api/v1/episodes/${episode}/comments`, me, body);
  assert.equal(sent.status, 200, sent.text);
  return id;
}
/** @param {string} episode @param {string} [query] */
const page = (episode, query = "") =>
  w.call(`GET /api/v1/public/episodes/${episode}/comments${query}`);
/** @param {import("./social-world.ts").Json} body */
const ids = (body) => items(body).map((x) => at(x, "id"));
async function episode() {
  const [first = ""] = (await w.drama(creator, 1)).episodes;
  return first;
}

test("one page is the same bytes for everyone, at most 10 seconds old, and never holds an account id", async () => {
  const [me, ep] = [await w.named(), await episode()];
  const top = await say(me, ep, "What an ending!");
  const reply = await say(creator, { episode: ep, parent: top }, "Thank you");
  await counts.foldCounts(w.work);
  const [guest, signed] = [
    await page(ep),
    await w.call(`GET /api/v1/public/episodes/${ep}/comments`, me),
  ];
  assert.equal(guest.text, signed.text);
  const life = guest.headers.get("cache-control") ?? "";
  const seconds = [...life.matchAll(/=(\d+)/gu)].map(([, n]) => Number(n));
  assert.ok(seconds.reduce((sum, n) => sum + n, 0) < 10, life);
  assert.partialDeepStrictEqual(guest.body, {
    open: true,
    count: 2,
    items: [{ id: top, text: "What an ending!", replies: 1, by: { handle: me.handle } }],
  });
  assert.ok(!guest.text.includes(me.id) && !guest.text.includes(creator.id));
  const under = await w.call(`GET /api/v1/public/comments/${top}/replies`);
  assert.partialDeepStrictEqual(items(under.body), [
    { id: reply, creator: true, by: { name: "Test channel" } },
  ]);
  const deeper = { id: randomUUID(), text: "No third level", parent_id: reply };
  assert.equal((await w.call(`POST /api/v1/episodes/${ep}/comments`, me, deeper)).status, 404);
});

test("a first comment asks for a public name once, and only a live channel may speak", async () => {
  const [me, ep] = [await w.person(), await episode()];
  const body = { id: randomUUID(), text: "My first words" };
  const path = `POST /api/v1/episodes/${ep}/comments`;
  assert.equal(at((await w.call(path, me, body)).body, "code"), "NAME_NEEDED");
  await w.as(me, "insert into app.channels (owner_id, name) values ($1, 'New here')", [me.id]);
  assert.equal((await w.call(path, me, body)).status, 200);
  assert.partialDeepStrictEqual(items((await page(ep)).body), [{ by: { name: "New here" } }]);
  await w.admin.query("update app.channels set state = 'suspended' where owner_id = $1", [me.id]);
  const silent = await w.call(path, me, { ...body, id: randomUUID() });
  assert.equal(at(silent.body, "code"), "FORBIDDEN");
  assert.partialDeepStrictEqual(items((await page(ep)).body), [{ by: null }]);
});

test("a deleted comment leaves no text anywhere, and its replies stay in the tree", async () => {
  const [me, ep] = [await w.named(), await episode()];
  const top = await say(me, ep, "Words to forget");
  const lonely = await say(me, ep, "Nobody answered this");
  const reply = await say(creator, { episode: ep, parent: top }, "I read it");
  for (const id of [top, lonely])
    assert.equal((await w.call(`DELETE /api/v1/me/comments/${id}`, me)).status, 200);
  await counts.foldCounts(w.work);
  const shown = await page(ep);
  assert.partialDeepStrictEqual(shown.body, {
    count: 1,
    items: [{ id: top, deleted: true, text: "", by: null }],
  });
  assert.equal(items(shown.body).length, 1, "a deleted comment without replies is gone");
  assert.deepEqual(ids((await w.call(`GET /api/v1/public/comments/${top}/replies`)).body), [reply]);
  const left =
    "select count(*) n from app.comments where account_id = $1 and (body <> '' or plain <> '')";
  assert.equal(await w.count(left, [me.id]), 0);
});

test("a resend is one comment; only its writer edits it, for 15 minutes", async () => {
  const [me, other, ep] = [await w.named(), await w.named(), await episode()];
  const body = { id: randomUUID(), text: "First try" };
  const path = `/api/v1/episodes/${ep}/comments`;
  const sent = await Promise.all([1, 2, 3].map(() => w.call(`POST ${path}`, me, body)));
  assert.deepEqual(
    sent.map((r) => r.status),
    [200, 200, 200],
  );
  assert.equal(await w.count("select count(*) n from app.comments where episode_id = $1", [ep]), 1);
  const mine = `/api/v1/me/comments/${body.id}`;
  assert.equal((await w.call(`PATCH ${mine}`, me, { text: "Second try" })).status, 200);
  assert.partialDeepStrictEqual(items((await page(ep)).body), [
    { text: "Second try", edited: true },
  ]);
  assert.equal((await w.call(`PATCH ${mine}`, other, { text: "Hacked" })).status, 404);
  assert.equal((await w.call(`DELETE ${mine}`, other)).status, 404);
  assert.equal(
    (await w.call(`PATCH ${mine}`, creator, { text: "Not even the creator" })).status,
    404,
  );
  await w.admin.query(
    "update app.comments set created_at = now() - interval '16 minutes' where id = $1",
    [body.id],
  );
  assert.equal(
    at((await w.call(`PATCH ${mine}`, me, { text: "Too late" })).body, "code"),
    "MOVE_REFUSED",
  );
  assert.equal((await w.call(`POST ${path}`, null, body)).status, 401);
  assert.equal((await w.call(`POST ${path}`, me, { id: randomUUID(), text: " " })).status, 400);
  await w.admin.query("update app.sessions set revoked_at = now() where id = $1", [me.session]);
  assert.equal(at((await w.call(`POST ${path}`, me, body)).body, "code"), "SESSION_EXPIRED");
});

/** Every id of an order, page by page. @param {string} ep @param {string} order */
async function readAll(ep, order) {
  const seen = [];
  let next = "";
  do {
    const read = await page(ep, `?order=${order}${next}`);
    seen.push(...ids(read.body));
    next = at(read.body, "next") === null ? "" : `&after=${word(read.body, "next")}`;
  } while (next !== "");
  return seen;
}

test("top, newest and the creator's pin each hold, page by page", async () => {
  const ep = await episode();
  const fans = await Promise.all(Array.from({ length: 5 }, () => w.named()));
  /** @type {string[]} */
  const said = [];
  for (const me of fans) {
    for (let n = 0; n < 9; n += 1) said.push(await say(me, ep, `Thought ${said.length}`));
  }
  const [oldest = "", second = "", third = "", pinned = ""] = said;
  const [fan] = fans;
  assert.ok(fan);
  for (const me of fans) await w.call(`PUT /api/v1/me/comments/${oldest}/like`, me);
  await w.call(`PUT /api/v1/me/comments/${second}/like`, creator);
  await counts.foldCounts(w.work);
  const top = await page(ep, "?order=top");
  assert.partialDeepStrictEqual(items(top.body), [
    { id: oldest, likes: 5 },
    { id: second, likes: 1 },
  ]);
  const pin = `/api/v1/creator/comments/${pinned}/pin`;
  assert.equal((await w.call(`PUT ${pin}`, fan)).status, 404, "only the creator pins");
  await w.call(`PUT /api/v1/creator/comments/${third}/pin`, creator);
  assert.equal((await w.call(`PUT ${pin}`, creator)).status, 200, "a new pin replaces the old one");
  const newest = [pinned, ...said.toReversed().filter((id) => id !== pinned)];
  assert.deepEqual(await readAll(ep, "newest"), newest);
  const liked = await readAll(ep, "top");
  assert.deepEqual(liked.slice(0, 3), [pinned, oldest, second]);
  assert.equal(new Set(liked).size, 45);
});

test("my own marks and comments on an episode come in one call, and comment counts equal the recount", async () => {
  const [me, other, ep] = [await w.named(), await w.named(), await episode()];
  const [mine, theirs] = [await say(me, ep, "Mine"), await say(other, ep, "Theirs")];
  await w.call(`PUT /api/v1/me/comments/${theirs}/like`, me);
  const own = await w.call(`GET /api/v1/me/comments?episode=${ep}`, me);
  assert.deepEqual(ids(own.body), [mine]);
  assert.deepEqual(at(own.body, "liked"), [theirs]);
  await w.call(`DELETE /api/v1/me/comments/${theirs}/like`, me);
  await counts.foldCounts(w.work);
  assert.equal(await counts.recount(w.work), 0);
  assert.partialDeepStrictEqual((await page(ep)).body, {
    count: 2,
    items: [{ likes: 0 }, { likes: 0 }],
  });
  await w.admin.query(
    "update app.target_counts set n = 9 where metric in ('likes', 'comments') and target_id = any ($1)",
    [[theirs, ep]],
  );
  assert.equal(await counts.recount(w.work), 2);
  assert.partialDeepStrictEqual((await page(ep)).body, {
    count: 2,
    items: [{ likes: 0 }, { likes: 0 }],
  });
});

test("nobody comments on what they cannot watch", async () => {
  const [me, drama] = [await w.named(), await w.drama(creator, 6)];
  const [first = "", sixth = ""] = [drama.episodes[0], drama.episodes[5]];
  const body = { id: randomUUID(), text: "Let me in" };
  const locked = await w.call(`POST /api/v1/episodes/${sixth}/comments`, me, body);
  assert.equal(at(locked.body, "code"), "EPISODE_LOCKED");
  await say(creator, sixth, "The creator may");
  await w.admin.query("update app.dramas set held = true where id = $1", [drama.id]);
  const hidden = await w.call(`POST /api/v1/episodes/${first}/comments`, me, body);
  const unknown = await w.call(`POST /api/v1/episodes/${randomUUID()}/comments`, me, body);
  assert.deepEqual([hidden.status, at(hidden.body, "code")], [404, at(unknown.body, "code")]);
  assert.equal((await page(sixth)).status, 404);
  await w.admin.query("update app.dramas set held = false where id = $1", [drama.id]);
  await w.admin.query(
    "insert into app.grants (account_id, drama_id, episode_id, source, source_key) values ($1, $2, $3, 'staff', $4)",
    [me.id, drama.id, sixth, randomUUID()],
  );
  assert.equal((await w.call(`POST /api/v1/episodes/${sixth}/comments`, me, body)).status, 200);
});
