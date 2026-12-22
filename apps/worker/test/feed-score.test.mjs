// VD-420 (plan 07): the one formula, by what must hold for any numbers.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { before, test } from "node:test";
import { times } from "../../../db/test/feed-world.ts";

/** @type {typeof import("../dist/src/feed/score.js")} */
let formula;
before(async () => {
  const file = join(import.meta.dirname, "../dist/src/feed/score.js");
  assert.equal(existsSync(file), true, "the formula exists");
  formula = await import("../dist/src/feed/score.js");
});

/** @typedef {import("../dist/src/feed/score.js").Inputs} Inputs */
/** @param {Partial<Inputs>} [more] @returns {Inputs} */
const made = (more) => ({
  episodes: 20,
  viewers_7: 1000,
  viewers_28: 3000,
  went_on_28: 1800,
  shares_28: 20_000,
  hearts_28: 200,
  hides_28: 10,
  day_viewers: 150,
  usual_viewers: 140,
  ...more,
});
/** Numbers that look random and are the same in every run. @param {number} seed */
function dice(seed) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}
/** @param {() => number} roll @returns {Inputs} */
function any(roll) {
  const viewers = Math.floor(roll() ** 4 * 100_000);
  return made({
    episodes: 1 + Math.floor(roll() * 200),
    viewers_7: viewers * roll(),
    viewers_28: viewers,
    went_on_28: viewers * roll(),
    shares_28: viewers * roll() * 100,
    hearts_28: viewers * roll(),
    hides_28: viewers * roll() * 0.2,
    day_viewers: viewers * roll() * 0.2,
    usual_viewers: roll() < 0.2 ? null : viewers * roll() * 0.2,
  });
}

test("VD-420.02 the same inputs give the same order whatever way they come, and the file asks no clock and no dice", async () => {
  const roll = dice(7);
  const all = times(1000, (i) => ({ id: String(i).padStart(4, "0"), inputs: any(roll) }));
  /** @param {typeof all} rows */
  const order = (rows) =>
    rows
      .map(({ id, inputs }) => ({ id, score: formula.score(inputs) }))
      .toSorted((a, b) => (b.score === a.score ? a.id.localeCompare(b.id) : b.score - a.score))
      .map(({ id }) => id)
      .join(" ");
  const first = order(all);
  for (let turn = 0; turn < 100; turn += 1)
    assert.equal(
      order(
        all
          .map((row) => ({ row, key: roll() }))
          .toSorted((a, b) => a.key - b.key)
          .map(({ row }) => row),
      ),
      first,
    );
  const text = await readFile(join(import.meta.dirname, "../src/feed/score.ts"), "utf8");
  assert.doesNotMatch(text, /Date|random|Clock/u);
});

test("VD-420.03 small numbers do not win", () => {
  assert.ok(formula.safe(3, 3) < formula.safe(600, 1000));
  assert.ok(formula.safe(0, 0) === 0 && formula.safe(5, 3) <= 1);
  const proven = made({ viewers_7: 1000, viewers_28: 1000, went_on_28: 600, shares_28: 10_000 });
  const small = times(100, (i) =>
    made({
      viewers_7: 1 + (i % 5),
      viewers_28: 1 + (i % 5),
      went_on_28: 1 + (i % 5),
      shares_28: 20 * (1 + (i % 5)),
      hearts_28: 1 + (i % 5),
      hides_28: 0,
    }),
  );
  assert.equal(small.filter((s) => formula.score(s) >= formula.score(proven)).length, 0);
});

test("VD-420.04 a better number never lowers a drama, more hides never lift it: 100,000 changes", () => {
  const roll = dice(11);
  const good = /** @type {const} */ ([
    "went_on_28",
    "shares_28",
    "hearts_28",
    "viewers_7",
    "day_viewers",
  ]);
  let wrong = 0;
  for (let i = 0; i < 100_000; i += 1) {
    const inputs = any(roll);
    const name = good[i % 6];
    const key = name ?? "hides_28";
    const changed = { ...inputs, [key]: inputs[key] + roll() * 1000 };
    for (const measure of [formula.score, formula.trend]) {
      const step = measure(changed) - measure(inputs);
      if (name === undefined ? step > 1e-12 : step < -1e-12) wrong += 1;
    }
  }
  assert.equal(wrong, 0);
});

test("VD-420.05 a short drama and a long one with equal shares watched stand within 1%", () => {
  const short = formula.score(made({ episodes: 20, shares_28: 3000 * 20 * 0.4 }));
  const long = formula.score(made({ episodes: 120, shares_28: 3000 * 120 * 0.4 }));
  assert.ok(Math.abs(short - long) / long < 0.01);
});
