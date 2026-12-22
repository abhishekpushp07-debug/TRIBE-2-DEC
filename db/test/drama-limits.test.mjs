// VD-106, VD-110, VD-112, VD-115, VD-116 (plan 07): limits no creator can pass, by SQL as the API's login.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { only, outcome } from "./drama.ts";
import { Studio } from "./drama-studio.ts";

/** @type {Studio} */
let studio;
before(async () => {
  studio = await Studio.open("limits");
});
after(() => studio.s.close());
const OUT = "state = 'published'";

test("VD-116.02 with ten free, episode 6 still waits for the first five", async () => {
  const id = await studio.slots(10, { free_episodes: 10 });
  for (const n of [6, 7, 8, 9, 10])
    await assert.rejects(studio.episodes(id, [n, n], OUT), { code: "TR003" }, String(n));
  await studio.episodes(id, [1, 4], OUT);
  await assert.rejects(studio.episodes(id, [6, 6], OUT), { code: "TR003" });
  await studio.episodes(id, [5, 5], OUT);
  assert.equal((await studio.episodes(id, [6, 10], OUT)).length, 5);
});

test("VD-112.04 an episode that was free once is never locked again", async () => {
  const id = await studio.released(9, { free_episodes: 12 });
  await assert.rejects(studio.set(id, "free_episodes = 5"), {
    code: "TR007",
    detail: '{"code": "minimum", "path": "free_episodes", "minimum": 9}',
  });
  assert.equal(await studio.value(id, "free_episodes"), "12");
  assert.equal((await studio.set(id, "free_episodes = 9")).length, 1);
  await studio.episodes(id, [9, 9], "state = 'hidden'");
  await assert.rejects(studio.set(id, "free_episodes = 8"), { code: "TR007" });
  const locked = await studio.released(8);
  await studio.set(locked, "free_episodes = 7");
  await assert.rejects(studio.set(locked, "free_episodes = 6"), { code: "TR007" });
});

test("VD-110.03 every mix of rating and reasons: no unrated, no A and no unexplained rating goes out", async () => {
  const reasons = ["violence", "nudity", "sex"];
  for (const rating of [null, "A", "U", "UA7", "UA13", "UA16"])
    for (const count of [0, 1, 2, 3]) {
      const details = { rating, descriptors: reasons.slice(0, count) };
      const out = async () => studio.set(await studio.drama(details), OUT);
      const fine = rating === "U" || (rating?.startsWith("UA") === true && count > 0);
      const note = `${String(rating)} with ${count}`;
      if (fine) assert.equal((await out()).length, 1, note);
      else await assert.rejects(out(), { code: "23514" }, note);
    }
});

test("VD-110.02 the seven reasons, and no eighth", async () => {
  const seven = ["themes", "violence", "nudity", "sex", "language", "substance", "horror"];
  assert.equal(typeof (await studio.drama({ descriptors: seven })), "string");
  await assert.rejects(studio.drama({ descriptors: ["fear"] }), { code: "23514" });
});

test("VD-110.05 a higher episode lifts the drama's rating in the same moment it goes out", async () => {
  const id = await studio.released(5);
  const { s, creator } = studio;
  await s.as(creator, "insert into app.episodes (drama_id, owner_id, number) values ($1, $2, 6)", [
    id,
    creator.id,
  ]);
  await s.ready(id);
  await assert.rejects(studio.episodes(id, [6, 6], "rating = 'UA16'"), { code: "23514" });
  await studio.episodes(id, [6, 6], "rating = 'UA16', descriptors = '{violence}'");
  assert.equal(await studio.value(id, "rating"), "U", "a private episode changes nothing yet");
  const look = `select d.rating as word, count(e.id)::int as n from app.dramas d
    left join app.episodes e on e.drama_id = d.id and e.number = 6 where d.id = $1 group by d.id`;
  const readers = Array.from({ length: 1000 }, () => s.as(null, look, [id]));
  const release = studio.episodes(id, [6, 6], OUT);
  const seen = (await Promise.all(readers))
    .map((rows) => only(rows))
    .map((row) => `${String(row.word)} ${row.n}`);
  await release;
  assert.deepEqual(new Set([...seen, "U 0", "UA16 1"]), new Set(["U 0", "UA16 1"]));
  assert.equal(await studio.value(id, "array[rating] || descriptors"), "{UA16,violence}");
});

test("VD-110.06, VD-110.11 after release a rating only rises and a yes to AI stays", async () => {
  const id = await studio.released(5, { rating: "UA7", descriptors: ["themes"], ai_made: false });
  await studio.set(id, "rating = 'UA13', ai_made = true");
  for (const { change, path } of [
    { change: "rating = 'UA7'", path: "rating" },
    { change: "ai_made = false", path: "ai_made" },
    { change: "ai_made = null, state = 'hidden'", path: "ai_made" },
  ]) {
    const detail = `{"code": "final", "path": "${path}"}`;
    await assert.rejects(studio.set(id, change), { code: "TR006", detail });
  }
  await studio.set(id, "state = 'hidden'");
  await assert.rejects(studio.set(id, "rating = null"), { code: "TR006" });
  const draft = await studio.drama({ rating: "UA13", descriptors: ["themes"], ai_made: true });
  await studio.set(draft, "rating = 'U', ai_made = false");
});

test("VD-110.06 the platform's floor lifts a rating and its creator cannot go below it", async () => {
  const id = await studio.released(5);
  const floor =
    "update app.dramas set rating_floor = 'UA13', descriptors = '{themes}' where id = $1";
  await studio.s.asWorker(floor, [id]);
  assert.equal(await studio.value(id, "rating"), "UA13");
  await assert.rejects(studio.set(id, "rating = 'U'"), { code: "TR006" });
  await assert.rejects(studio.set(id, "rating_floor = null"), { code: "42501" });
});

test("VD-115.02 the platform's hold stays through every move of its creator", async () => {
  const id = await studio.released(5);
  const { s } = studio;
  await s.asWorker("update app.dramas set held = true where id = $1", [id]);
  await s.asWorker("update app.episodes set held = true where drama_id = $1 and number = 2", [id]);
  for (const change of ["state = 'hidden'", OUT, "state = 'hidden'", OUT]) {
    await studio.set(id, change);
    await studio.episodes(id, [2, 2], change);
    assert.equal((await s.as(null, "select from app.dramas where id = $1", [id])).length, 0);
  }
  await studio.set(id, "title = 'New'");
  await s.asWorker("update app.dramas set held = false where id = $1", [id]);
  const open = await s.as(null, "select number from app.episodes where drama_id = $1", [id]);
  assert.deepEqual(open.map((e) => e.number).toSorted(), [1, 3, 4, 5]);
});

test("VD-106.06 a suspended creator changes no row by SQL, and reads everything", async () => {
  const other = await Studio.of(studio.s);
  const id = await other.slots(2);
  const { s, creator, channel } = other;
  await s.as(creator, "insert into app.handles (handle, channel_id) values ('stilled', $1)", [
    channel,
  ]);
  await s.asWorker("update app.channels set state = 'suspended' where id = $1", [channel]);
  const changes = [
    other.set(id, "title = 'X'"),
    other.episodes(id, [1, 2], "title = 'X'"),
    s.as(creator, "delete from app.episodes where drama_id = $1 returning id", [id]),
    s.as(creator, "delete from app.dramas where id = $1 returning id", [id]),
    s.as(creator, "update app.channels set name = 'X' where id = $1 returning id", [channel]),
    s.as(creator, "update app.handles set current = false where channel_id = $1 returning handle", [
      channel,
    ]),
    s.as(creator, "insert into app.handles (handle, channel_id) values ('freed', $1)", [channel]),
    s.as(creator, "insert into app.episodes (drama_id, owner_id, number) values ($1, $2, 3)", [
      id,
      creator.id,
    ]),
    s.as(
      creator,
      "insert into app.dramas (channel_id, owner_id, title, language) values ($1, $2, 'X', 'hi')",
      [channel, creator.id],
    ),
  ];
  const results = await Promise.all(changes.map(outcome));
  assert.deepEqual(results, ["42501", 0, 0, 0, 0, 0, "42501", "42501", "42501"]);
  assert.equal(
    (await s.as(creator, "select from app.episodes where drama_id = $1", [id])).length,
    2,
  );
});

test("a pointer to the next drama stays in the same hands and goes with its target", async () => {
  const [id, next] = [await studio.drama(), await studio.drama()];
  const foreign = await (await Studio.of(studio.s)).drama();
  await assert.rejects(studio.set(id, `next_drama_id = '${foreign}'`), { code: "23503" });
  await assert.rejects(studio.set(id, `next_drama_id = '${id}'`), { code: "23514" });
  await studio.set(id, "planned_episodes = 40, listed = false");
  // 0252 refuses a draft as the next drama, so the pointer is planted.
  await studio.s.seed("update app.dramas set next_drama_id = $2 where id = $1", [id, next]);
  await studio.s.as(studio.creator, "delete from app.dramas where id = $1", [next]);
  const kept = "(next_drama_id, planned_episodes, listed)";
  assert.equal(await studio.value(id, kept), "(,40,f)");
});

test("each season has one trailer, of its own drama, and only its creator sets it", async () => {
  const [id, other] = [await studio.slots(1), await studio.slots(1)];
  const { s, creator } = studio;
  const file = async (/** @type {string} */ drama) => {
    const add = `insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key)
      values ($1, $2, 'trailer', 1, '{x}', gen_random_uuid()::text) returning id`;
    return (await s.seed(add, [creator.id, drama]))[0]?.id;
  };
  const add = "insert into app.season_trailers (drama_id, season, media_id) values ($1, 2, $2)";
  await s.as(creator, add, [id, await file(id)]);
  await assert.rejects(s.as(creator, add, [id, await file(id)]), { code: "23505" });
  await assert.rejects(s.as(creator, add, [other, await file(id)]), { code: "23503" });
  await assert.rejects(s.as(await s.account(), add, [other, await file(other)]), { code: "42501" });
  assert.equal((await s.as(null, "select from app.season_trailers", [])).length, 0);
});
