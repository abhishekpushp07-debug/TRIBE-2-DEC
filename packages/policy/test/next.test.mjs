// VD-409.01, VD-409.02 (plan 07): what comes after an episode, for the server and the phone from one set of examples.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { before, test } from "node:test";
import { isDeepStrictEqual } from "node:util";

const FILE = join(import.meta.dirname, "../dist/next.js");
/** @type {typeof import("../dist/next.js")} */
let policy;
before(async () => {
  assert.equal(existsSync(FILE), true, "the next episode has its function");
  policy = await import("../dist/next.js");
});

/** A repeatable stream of whole numbers below `n`. @param {number} seed */
function dice(seed) {
  let state = seed + 1;
  return (/** @type {number} */ n) => {
    state = (state * 48_271) % 2_147_483_647;
    return state % n;
  };
}
/** The numbers that are out, as runs. @param {readonly string[]} states */
function runs(states) {
  /** @type {[number, number][]} */
  const found = [];
  for (const [i, state] of states.entries()) {
    if (state !== "out") continue;
    const last = found.at(-1);
    if (last?.[1] === i) last[1] = i + 1;
    else found.push([i + 1, i + 1]);
  }
  return found;
}
/** The plain way: walk on episode by episode. @param {{ states: readonly string[], free: number, opened: readonly number[], after: number }} place */
function walk({ states, free, opened, after }) {
  const away = [];
  for (let number = after + 1; number <= states.length; number += 1) {
    if (states[number - 1] !== "out") {
      away.push(number);
      continue;
    }
    const kind = number <= free || opened.includes(number) ? "play" : "locked";
    return { kind, number, away };
  }
  return states.includes("scheduled")
    ? { kind: "soon", at: "2026-12-24T12:30:00.000Z" }
    : { kind: "end" };
}

test("VD-409.01 1,000 random dramas with mixed states give what a plain walk gives", () => {
  const seen = new Set();
  for (let i = 0; i < 1000; i += 1) {
    const roll = dice(i * 7717);
    const out = 1 + roll(40);
    const later = ["scheduled", "draft"][roll(3)];
    const states = [
      ...Array.from({ length: out }, () => (roll(6) === 0 ? "held" : "out")),
      ...(later === undefined ? [] : [later]),
    ];
    const free = 5 + roll(10);
    const opened = Array.from({ length: roll(6) }, () => 1 + roll(40));
    const at = states.includes("scheduled") ? "2026-12-24T12:30:00.000Z" : null;
    const order = { free, released: runs(states), next_at: at };
    for (let after = 0; after <= out; after += 1) {
      const next = policy.nextEpisode(order, after, opened);
      assert.deepEqual(next, walk({ states, free, opened, after }), `drama ${i} after ${after}`);
      seen.add(next.kind);
    }
  }
  assert.deepEqual([...seen].toSorted(), ["end", "locked", "play", "soon"]);
});

/** @typedef {{ order: import("../dist/next.js").EpisodeOrder, after: number, opened: number[], next: object }} Example */
/** @type {Example[]} */
const shared = JSON.parse(readFileSync(join(import.meta.dirname, "next.json"), "utf8"));
/** The places of the examples that do not hold. @param {readonly Example[]} examples */
const wrong = (examples) =>
  examples.flatMap(({ order, after, opened, next }, i) =>
    isDeepStrictEqual(policy.nextEpisode(order, after, opened), next) ? [] : [i],
  );

test("VD-409.02 the 300 shared examples hold here; the phone's test reads the same file", () => {
  assert.equal(shared.length, 300);
  assert.deepEqual(wrong(shared), []);
});

test("VD-409.02 one changed example is found here, as in the phone's test", () => {
  assert.deepEqual(wrong(shared.map((one, i) => (i === 7 ? { ...one, after: 99 } : one))), [7]);
});

test("VD-409.04 a gap is named: after 2 with 3 held comes 4, and the wall stays at 6", () => {
  /** @type {import("../dist/next.js").EpisodeOrder} */
  const order = {
    free: 5,
    released: [
      [1, 2],
      [4, 8],
    ],
    next_at: null,
  };
  assert.deepEqual(policy.nextEpisode(order, 2, []), { kind: "play", number: 4, away: [3] });
  assert.deepEqual(policy.nextEpisode(order, 5, []), { kind: "locked", number: 6, away: [] });
});
