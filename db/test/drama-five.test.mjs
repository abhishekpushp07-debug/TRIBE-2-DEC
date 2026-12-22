// VD-116, rulings 54 and 55 (plan 07): the first five are really public before a later episode is, and stay so while one is.
// By SQL as the API's login, where no endpoint asks first.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { only, outcome } from "./drama.ts";
import { Studio } from "./drama-studio.ts";

/** @type {Studio} */
let studio;
before(async () => {
  studio = await Studio.open("five");
});
after(() => studio.s.close());
const [OUT, HIDE] = ["state = 'published'", "state = 'hidden'"];
const FIRST = { code: "TR003" };
/** The episodes a guest sees. @param {string} id */
const seen = async (id) => {
  const read = "select number from app.episodes where drama_id = $1 order by number";
  return (await studio.s.as(null, read, [id])).map((e) => e.number);
};
/** @param {string} id @param {string} change @param {number} number */
const platform = (id, change, number) =>
  studio.s.asWorker(`update app.episodes set ${change} where drama_id = $1 and number = $2`, [
    id,
    number,
  ]);

test("VD-116.01 what a draft released inside itself opens nothing, in any order", async () => {
  const [hidden, late, empty, held] = [
    await studio.slots(8),
    await studio.slots(6),
    await studio.slots(6),
    await studio.slots(6),
  ];
  await platform(held, "held = true", 3);
  for (const id of [hidden, late, empty, held]) await studio.episodes(id, [1, 5], OUT);
  await studio.episodes(late, [6, 6], OUT);
  for (const id of [hidden, late, empty]) await studio.episodes(id, [1, 5], HIDE);
  await studio.set(empty, OUT);
  await assert.rejects(studio.episodes(hidden, [6, 8], OUT), FIRST);
  await assert.rejects(studio.set(late, OUT), FIRST, "the drama itself waits for them");
  await assert.rejects(studio.episodes(empty, [6, 6], OUT), FIRST);
  await assert.rejects(studio.episodes(held, [6, 6], OUT), FIRST, "3 was never seen");
  await studio.episodes(late, [1, 5], OUT);
  await studio.set(late, OUT);
  assert.deepEqual(await seen(late), [1, 2, 3, 4, 5, 6]);
});

test("ruling 55: none of the first five leaves while a later one is up; the later ones or the drama go first", async () => {
  const id = await studio.released(8);
  await assert.rejects(studio.episodes(id, [3, 3], HIDE), FIRST);
  assert.equal((await seen(id)).length, 8);
  await studio.episodes(id, [6, 8], HIDE);
  await studio.episodes(id, [3, 3], HIDE);
  await assert.rejects(studio.episodes(id, [7, 7], OUT), FIRST, "nor does a later one come back");
  await studio.episodes(id, [3, 3], OUT);
  await studio.episodes(id, [6, 8], OUT);
  await studio.set(id, HIDE);
  await studio.episodes(id, [2, 2], HIDE);
  await assert.rejects(studio.set(id, OUT), FIRST);
  await studio.episodes(id, [2, 2], OUT);
  await studio.set(id, OUT);
  assert.deepEqual(await seen(id), [1, 2, 3, 4, 5, 6, 7, 8]);
  await studio.s.asWorker("update app.dramas set held = true where id = $1", [id]);
  await assert.rejects(studio.episodes(id, [1, 1], HIDE), FIRST, "a held drama may come back");
});

test("ruling 55: what the platform takes away or holds never moves the wall, and it may give back", async () => {
  const id = await studio.released(7);
  await platform(id, "state = 'removed'", 3);
  await platform(id, "held = true", 2);
  assert.deepEqual(await seen(id), [1, 4, 5, 6, 7]);
  await studio.episodes(id, [7, 7], HIDE);
  await studio.episodes(id, [7, 7], OUT);
  await studio.set(id, HIDE);
  await studio.set(id, OUT);
  assert.deepEqual(await seen(id), [1, 4, 5, 6, 7]);
  await assert.rejects(studio.episodes(id, [4, 4], HIDE), FIRST);
  for (const number of [6, 7]) await platform(id, "state = 'removed'", number);
  await studio.episodes(id, [4, 4], HIDE);
  await platform(id, OUT, 7);
  assert.deepEqual(await seen(id), [1, 5, 7]);
});

test("ruling 55: hiding 3 and releasing 6 at the same moment never leaves 6 without 3", async () => {
  const id = await studio.slots(6);
  await studio.episodes(id, [1, 5], OUT);
  await studio.set(id, OUT);
  const ends = new Set();
  for (let round = 0; round < 40; round += 1) {
    await Promise.all([
      outcome(studio.episodes(id, [3, 3], HIDE)),
      outcome(studio.episodes(id, [6, 6], OUT)),
    ]);
    const now = await seen(id);
    assert.equal(now.includes(6) && !now.includes(3), false, `round ${round}`);
    ends.add(now.join(" "));
    await outcome(studio.episodes(id, [6, 6], HIDE));
    await outcome(studio.episodes(id, [3, 3], OUT));
  }
  assert.ok(ends.size > 0);
});

test("only its owner and the worker learn which of the first five a drama lacks", async () => {
  const id = await studio.slots(5);
  await studio.episodes(id, [1, 3], OUT);
  const other = await studio.s.account();
  const read = "select app.five_missing($1)::text as word";
  assert.equal(only(await studio.s.as(studio.creator, read, [id])).word, "{4,5}");
  assert.equal(only(await studio.s.asWorker(read, [id])).word, "{4,5}");
  for (const who of [other, null])
    assert.equal(only(await studio.s.as(who, read, [id])).word, "{1,2,3,4,5}");
});

test("the first release date and the revision are the database's; the platform may write the date", async () => {
  const id = await studio.slots(6);
  await studio.episodes(id, [1, 5], "published_at = now()");
  await assert.rejects(studio.episodes(id, [6, 6], OUT), FIRST);
  await studio.set(id, "state = 'published', published_at = '2099-01-01'");
  assert.equal(await studio.value(id, "published_at < now() + interval '1 minute'"), "true");
  const before = await studio.value(id, "revision");
  await studio.set(id, "revision = 1");
  assert.equal(await studio.value(id, "revision"), before);
  await studio.set(id, "revision = 1, title = 'New'");
  assert.equal(await studio.value(id, "revision"), String(Number(before) + 1));
  const moved = await studio.drama();
  const date = "update app.dramas set published_at = '2020-01-01' where id = $1";
  await studio.s.asWorker(date, [moved]);
  assert.equal(await studio.value(moved, "extract(year from published_at)"), "2020");
});

test("VD-110.05 no drama is rated below an episode that is out in it, before its release too", async () => {
  const id = await studio.slots(1);
  await studio.episodes(id, [1, 1], "rating = 'UA16', descriptors = '{sex}'");
  await studio.episodes(id, [1, 1], OUT);
  const detail = '{"code": "final", "path": "rating"}';
  for (const lower of ["rating = 'U', descriptors = '{}'", "rating = 'UA13'", "rating = null"])
    await assert.rejects(studio.set(id, lower), { code: "TR006", detail }, lower);
  await studio.episodes(id, [1, 1], HIDE);
  await studio.set(id, "rating = 'U', descriptors = '{}'");
  await studio.episodes(id, [1, 1], OUT);
  await studio.set(id, OUT);
  assert.equal(await studio.value(id, "array[rating] || descriptors"), "{UA16,sex}");
});

test("a creator cannot delete what the platform removed, nor the draft around it", async () => {
  const { s, creator } = studio;
  const [around, removed, plain] = [
    await studio.slots(2),
    await studio.slots(1),
    await studio.slots(2),
  ];
  await platform(around, "state = 'removed', by_law = true", 1);
  await s.asWorker("update app.dramas set state = 'removed' where id = $1", [removed]);
  /** @param {string} what @param {string} id */
  const end = (what, id) =>
    outcome(s.as(creator, `delete from app.${what} = $1 returning id`, [id]));
  assert.equal(await end("dramas where id", around), "TR002");
  assert.equal(await end("dramas where id", removed), "TR002");
  assert.equal(await end("episodes where number = 1 and drama_id", around), "TR002");
  const slot = "insert into app.episodes (drama_id, owner_id, number) values ($1, $2, 3)";
  await s.as(creator, slot, [around, creator.id]);
  assert.equal(await end("episodes where number = 3 and drama_id", around), 1, "an empty slot");
  assert.equal(await end("dramas where id", plain), 1);
});
