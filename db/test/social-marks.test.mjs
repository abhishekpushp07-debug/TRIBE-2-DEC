// VD-508 to VD-511: likes, saves and follows settle to one state, and their counts never touch a hot row.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { at, items, word, World } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Person} Person */
/** @typedef {import("../../apps/worker/dist/src/social/counts.js")} Counts */
/** @type {World} */
let w;
/** @type {Counts} */
let counts;
/** @type {Person} */
let creator;

before(async () => {
  w = await World.open("socmarks", "app.marks");
  counts = await import("../../apps/worker/dist/src/social/counts.js");
  creator = await w.person();
});
after(async () => {
  await w.close();
});

/** @param {string} target */
const rows = (target) => w.count("select count(*) n from app.marks where target_id = $1", [target]);

/** The caller's own marks on some targets. @param {Person} me @param {string[]} ids */
const mine = async (me, ids) =>
  items((await w.call(`GET /api/v1/me/reactions?ids=${ids.join(",")}`, me)).body);
/** The public numbers of one target. @param {string} id */
const shown = async (id) => (await w.call(`GET /api/v1/public/counts?ids=${id}`)).body;

/** Five runs of 1 to 10 taps; the last one of a run comes after the others. @param {Person} me @param {string} episode */
async function fiveRuns(me, episode) {
  const like = `/api/v1/me/episodes/${episode}/like`;
  for (let run = 0; run < 5; run += 1) {
    const last = Math.random() < 0.5;
    const taps = Array.from({ length: Math.floor(Math.random() * 10) }, () =>
      Math.random() < 0.5 ? "PUT" : "DELETE",
    );
    await Promise.all(taps.map((verb) => w.call(`${verb} ${like}`, me)));
    assert.equal((await w.call(`${last ? "PUT" : "DELETE"} ${like}`, me)).status, 200);
    assert.partialDeepStrictEqual(await mine(me, [episode]), [{ id: episode, like: last }]);
  }
}

test("any run of taps on an episode, from two phones, ends in the state of the last one", async () => {
  const drama = await w.drama(creator);
  const [first = "", second = ""] = drama.episodes;
  const [me] = await Promise.all(
    Array.from({ length: 8 }, async () => {
      const people = [
        await w.person(),
        await w.person(),
        await w.person(),
        await w.person(),
        await w.person(),
      ];
      for (const who of people) await fiveRuns(who, first);
      return people[0];
    }),
  );
  const most =
    "select coalesce(max(c), 0) n from (select count(*) c from app.marks where target_id = $1 group by account_id) x";
  assert.ok((await w.count(most, [first])) <= 1, "one row at most for a person and an episode");
  await w.admin.query("update app.episodes set state = 'hidden' where id = $1", [second]);
  assert.equal((await w.call(`PUT /api/v1/me/episodes/${second}/like`, me)).status, 404);
  assert.equal(
    (await w.call(`PUT /api/v1/me/dramas/${drama.id}/dislike`, me)).status,
    404,
    "there is no dislike",
  );
});

test("one account changes 60 likes a minute, counted over two API processes", async () => {
  const [me, calm, drama] = [await w.person(), await w.person(), await w.drama(creator, 80)];
  const twin = await w.twin();
  const second = new Date().getSeconds();
  if (second > 50) await sleep((61 - second) * 1000); // the whole run stays inside one minute
  /** @type {import("./social-world.ts").Answer[]} */
  const taps = [];
  while (taps.length < 80) {
    const next = drama.episodes.slice(taps.length, taps.length + 8);
    const sent = next.map((id, n) =>
      w.call(`PUT ${n % 2 === 0 ? twin.url : w.api.url}/api/v1/me/episodes/${id}/like`, me),
    );
    taps.push(...(await Promise.all(sent)));
  }
  await twin.stop();
  assert.equal(taps.filter((r) => r.status === 200).length, 60);
  const refused = taps.find((r) => r.status === 429);
  assert.equal(refused?.headers.get("retry-after"), "60");
  assert.equal((await w.call(`PUT /api/v1/me/dramas/${drama.id}/like`, calm)).status, 200);
  assert.equal((await w.call(`PUT /api/v1/me/dramas/${drama.id}/save`, me)).status, 200);
});

test("a creator learns how many follow, never who", async () => {
  const [me, other, drama] = [await w.person(), await w.person(), await w.drama(creator)];
  await w.call(`PUT /api/v1/me/channels/${drama.channel}/follow`, me);
  await counts.foldCounts(w.work);
  assert.partialDeepStrictEqual(items(await shown(drama.channel)), [{ follows: 1 }]);
  for (const reader of [creator, other]) {
    assert.deepEqual(
      await w.as(reader, "select 1 from app.marks where target_id = $1", [drama.channel]),
      [],
    );
    await assert.rejects(w.as(reader, "select 1 from app.count_deltas"), { code: "42501" });
    const seen = await Promise.all(
      [`public/counts?ids=${drama.channel}`, "me/follows", `me/reactions?ids=${drama.channel}`].map(
        (path) => w.call(`GET /api/v1/${path}`, reader),
      ),
    );
    for (const answer of seen) assert.ok(!answer.text.includes(me.id));
  }
});

test("no session and an ended session are refused, and a second account sees and changes nothing", async () => {
  const [me, other, drama] = [await w.person(), await w.person(), await w.drama(creator)];
  const like = `/api/v1/me/dramas/${drama.id}/like`;
  await w.call(`PUT ${like}`, me);
  assert.equal(at((await w.call(`PUT ${like}`)).body, "code"), "NOT_AUTHENTICATED");
  assert.equal((await w.call(`GET /api/v1/me/reactions?ids=${drama.id}`)).status, 401);
  const theirs = await w.call(`GET /api/v1/me/reactions?ids=${drama.id}`, other);
  assert.partialDeepStrictEqual(items(theirs.body), [{ like: false }]);
  await w.call(`DELETE ${like}`, other);
  assert.equal(await rows(drama.id), 1);
  assert.deepEqual(await w.as(other, "select 1 from app.marks where account_id = $1", [me.id]), []);
  await assert.rejects(
    w.as(other, "insert into app.marks (account_id, target_id, kind) values ($1, $2, 'save')", [
      me.id,
      drama.id,
    ]),
    { code: "42501" },
  );
  await w.admin.query("update app.sessions set revoked_at = now() where id = $1", [me.session]);
  assert.equal(at((await w.call(`PUT ${like}`, me)).body, "code"), "SESSION_EXPIRED");
});

test("only what the caller can see takes a mark, and a mark on a removed drama can still go", async () => {
  const [me, drama] = [await w.person(), await w.drama(creator)];
  const save = `/api/v1/me/dramas/${drama.id}/save`;
  assert.equal((await w.call(`PUT ${save}`, me)).status, 200);
  assert.equal((await w.call(`PUT /api/v1/me/dramas/${randomUUID()}/save`, me)).status, 404);
  assert.equal((await w.call(`PUT /api/v1/me/dramas/not-an-id/save`, me)).status, 404);
  assert.equal((await w.call(`PUT /api/v1/me/dramas/${drama.id}/adore`, me)).status, 404);
  assert.equal((await w.call(`PUT /api/v1/me/channels/${drama.channel}/follow`, me)).status, 200);
  await w.admin.query("update app.dramas set held = true where id = $1", [drama.id]);
  assert.equal((await w.call(`PUT /api/v1/me/dramas/${drama.id}/like`, me)).status, 404);
  assert.equal((await w.call(`DELETE ${save}`, me)).status, 200);
  assert.equal(await rows(drama.id), 0);
});

test("my marks for 50 cards come in one answer, 51 are refused", async () => {
  const [me, drama] = [await w.person(), await w.drama(creator)];
  await w.call(`PUT /api/v1/me/dramas/${drama.id}/follow`, me);
  const ids = [drama.id, ...Array.from({ length: 49 }, () => randomUUID())];
  const mine = await w.call(`GET /api/v1/me/reactions?ids=${ids.join(",")}`, me);
  assert.equal(items(mine.body).length, 50);
  assert.deepEqual(items(mine.body)[0], {
    id: drama.id,
    like: false,
    save: false,
    follow: true,
    alerts: "all",
  });
  assert.equal(
    (await w.call(`GET /api/v1/me/reactions?ids=${[...ids, randomUUID()].join(",")}`, me)).status,
    400,
  );
  assert.equal((await w.call("GET /api/v1/me/reactions?ids=x", me)).status, 400);
});

test("one counts answer covers 50 cards, is the same bytes for everyone and leaves out what is hidden", async () => {
  const [me, drama, hidden] = [await w.person(), await w.drama(creator), await w.drama(creator)];
  const [episode = ""] = drama.episodes;
  await w.call(`PUT /api/v1/me/dramas/${drama.id}/save`, me);
  await w.call(`PUT /api/v1/me/episodes/${episode}/like`, me);
  await w.admin.query("update app.dramas set held = true where id = $1", [hidden.id]);
  const folded = new Date();
  await counts.foldCounts(w.work);
  const ids = [drama.id, episode, hidden.id, hidden.episodes[0], randomUUID()];
  const path = `GET /api/v1/public/counts?ids=${ids.join(",")}`;
  const [guest, signed] = [await w.call(path), await w.call(path, me)];
  assert.equal(guest.status, 200);
  assert.equal(guest.text, signed.text);
  assert.deepEqual(items(guest.body), [
    { id: drama.id, views: 0, likes: 0, saves: 1, follows: 0, shares: 0, comments: 0 },
    { id: episode, views: 0, likes: 1, saves: 0, follows: 0, shares: 0, comments: 0 },
  ]);
  assert.ok(new Date(word(guest.body, "as_of")) >= new Date(folded.getTime() - 1000));
  assert.match(guest.headers.get("cache-control") ?? "", /^public, .*s-maxage=/u);
  const many = Array.from({ length: 51 }, () => randomUUID()).join(",");
  assert.equal((await w.call(`GET /api/v1/public/counts?ids=${many}`)).status, 400);
});
