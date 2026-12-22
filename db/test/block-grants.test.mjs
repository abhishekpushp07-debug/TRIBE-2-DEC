// VD-303.12: a grant for a block of episodes, in the database's own words: what it opens, who may write it, and what it can never be.
import assert from "node:assert/strict";
import { test } from "node:test";
import { asActor, asWorker, failure, newAccount, newDrama, rowOf, rowsOf } from "./drama-lab.ts";

const creator = await newAccount();
/** @typedef {import("@tribe/fixtures").SeededAccount} Person */

const ADD = `insert into app.grants (account_id, drama_id, episode_id, numbers, source, source_key)
  values ($1, $2, $3, $4::int4range, 'purchase', gen_random_uuid()::text) returning id`;
/** @param {Person} who @param {any} drama @param {string} numbers */
const block = async (who, drama, numbers) => {
  const first = Number(/\d+/u.exec(numbers)?.[0] ?? 6);
  const [row] = await asWorker(ADD, [who.id, drama.id, drama.episodes[first - 1]?.id, numbers]);
  return row?.id;
};
/** The numbers that the one access rule calls granted. @param {Person} who @param {any} drama */
const granted = async (who, drama) => {
  const rule = "select number from app.drama_access($1) where access = 'granted' order by number";
  return (await asActor(who.id, rule, [drama.id])).map((row) => row.number);
};
/** @type {(from: number, to: number) => number[]} */
const run = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

test("VD-303.12 the one access rule: ten of ten in the block, none of the next, one that joins later, and none once it is taken back", async () => {
  const drama = await newDrama(creator.id, { released: 24, drafts: 1 });
  const [first, last] = [await newAccount(), await newAccount()];
  const bought = await block(first, drama, "[6,15]");
  await block(last, drama, "[16,25]");
  assert.deepEqual(await granted(first, drama), run(6, 15));
  assert.deepEqual(await granted(last, drama), run(16, 24));
  /** @param {number} n */
  const word = async (n) =>
    (
      await asActor(first.id, "select app.episode_access($1) as word", [drama.episodes[n - 1].id])
    ).map((row) => row.word);
  assert.deepEqual(
    [await word(5), await word(6), await word(16)],
    [["free"], ["granted"], ["locked"]],
  );
  await rowOf(
    "update app.episodes set state = 'published', published_at = now() where drama_id = $1 and number = 25 returning id",
    [drama.id],
  );
  assert.deepEqual(await granted(last, drama), run(16, 25));
  const { text } = await rowOf("select app.export_text('grants', $1) as text", [first.id]);
  const [{ coalesce: file }] = await rowsOf(text);
  assert.deepEqual([file[0].from_number, file[0].to_number], [6, 15], "in the person's data file");
  await asWorker(ADD, [first.id, drama.id, drama.episodes[19].id, null]);
  await asWorker("update app.grants set revoked_at = now() where id = $1", [bought]);
  assert.deepEqual(await granted(first, drama), [20], "all ten closed, the other grant stays");
  assert.deepEqual(await granted(last, drama), run(16, 25));
});

test("VD-303.12 no block reaches a free episode, has no end or no first episode, and no viewer writes one", async () => {
  const drama = await newDrama(creator.id, { released: 12 });
  const who = await newAccount();
  const six = drama.episodes[5].id;
  for (const numbers of ["[5,15]", "[1,10]", "(,)", "[6,)", "(,15]", "[6,501]", "empty"]) {
    const bad = await failure(asWorker(ADD, [who.id, drama.id, six, numbers]));
    assert.equal(bad?.code, "23514", numbers);
  }
  const whole = await failure(asWorker(ADD, [who.id, drama.id, null, "[6,15]"]));
  assert.equal(whole?.code, "23514", "without its first episode it would read as the whole drama");
  const own = await failure(asActor(who.id, ADD, [who.id, drama.id, six, "[6,15]"]));
  assert.equal(own?.code, "42501");
  assert.deepEqual(await granted(who, drama), []);
});
