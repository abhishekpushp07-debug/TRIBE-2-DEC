// VD-110.07 (plan 07): seven plain questions give the rating and its reasons. The 50 cases stand in one file for the server
// and the phone, which works the rating out without a call.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { before, test } from "node:test";
import { DESCRIPTORS, RATINGS } from "@tribe/validators";

const FILE = join(import.meta.dirname, "../dist/rating.js");
/** @type {typeof import("../dist/rating.js")} */
let form;
before(async () => {
  assert.equal(existsSync(FILE), true, "the seven questions have their file");
  form = await import("../dist/rating.js");
});
/** @typedef {{ en: string, hi: string, answers: number[], rating: string | null, reasons: string[] }} Case */
/** @type {Case[]} */
const CASES = JSON.parse(readFileSync(join(import.meta.dirname, "rating.json"), "utf8"));

test("VD-110.07 50 written cases in Hindi and English: 50 of 50 get the rating and the reasons written beside them", () => {
  assert.equal(CASES.length, 50);
  assert.equal(new Set(CASES.map(({ en }) => en)).size, 50);
  let same = 0;
  for (const { en, hi, answers, rating, reasons } of CASES) {
    assert.match(en, /^[A-Z][A-Za-z ,.'-]+\.$/u);
    assert.match(hi, /^[\p{Script=Devanagari} ,।-]+।$/u, en);
    const told = form.ratingOf(answers);
    // A null in the file: this cannot be shown here.
    const expected =
      rating === null ? { kind: "refused", reasons } : { kind: "rated", rating, reasons };
    assert.deepEqual(told, expected, en);
    same += 1;
  }
  assert.equal(same, 50);
  assert.deepEqual(
    new Set(CASES.map(({ rating }) => rating)),
    new Set([...RATINGS, null]),
    "every result is among them",
  );
});

test("VD-110.07 each question alone gives each rating, its own reason, and at the end that it cannot be shown", () => {
  const { QUESTIONS, NOT_HERE, ratingOf } = form;
  assert.deepEqual(QUESTIONS.map(({ reason }) => reason).toSorted(), DESCRIPTORS.toSorted());
  for (const [i, { reason, answers, ...asked }] of QUESTIONS.entries()) {
    assert.equal(answers.length, RATINGS.length + 1, reason);
    for (const { en, hi } of [asked, ...answers]) {
      assert.match(en, /^[A-Z]/u);
      assert.match(hi, /^\p{Script=Devanagari}/u);
      assert.doesNotMatch(hi, /[A-Za-z]/u);
    }
    for (const [level, rating] of RATINGS.entries()) {
      const given = QUESTIONS.map((_, at) => (at === i ? level : 0));
      const reasons = level === 0 ? [] : [reason];
      assert.deepEqual(ratingOf(given), { kind: "rated", rating, reasons });
    }
    const last = QUESTIONS.map((_, at) => (at === i ? RATINGS.length : 1));
    assert.deepEqual(ratingOf(last), { kind: "refused", reasons: [reason] });
  }
  assert.match(NOT_HERE.en, /cannot be shown here/u);
  assert.match(NOT_HERE.hi, /यहाँ नहीं दिखाया जा सकता/u);
});

test("VD-110.07 an answer more, less or beyond the last one is no form at all", () => {
  for (const wrong of [
    [],
    [0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 5, 0, 0, 0, 0],
    [0, 0, -1, 0, 0, 0, 0],
    [0, 0.5, 0, 0, 0, 0, 0],
  ])
    assert.throws(() => form.ratingOf(wrong), RangeError, wrong.join());
});
