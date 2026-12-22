// VD-110.12 (plan 07): every code a creator chooses has a name in Hindi and in English, and a language also in its own script.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { before, test } from "node:test";
import { DESCRIPTORS, GENRES, LANGUAGES, RATINGS } from "@tribe/validators";

const FILE = join(import.meta.dirname, "../dist/names.js");
/** @type {typeof import("../dist/names.js")} */
let names;
before(async () => {
  assert.equal(existsSync(FILE), true, "the codes have names");
  names = await import("../dist/names.js");
});
/** The letters each language is written in. @type {Record<string, RegExp>} */
const SCRIPTS = {
  hi: /^[\p{Script=Devanagari}]+$/u,
  en: /^[A-Za-z]+$/u,
  bn: /^[\p{Script=Bengali}]+$/u,
  te: /^[\p{Script=Telugu}]+$/u,
  mr: /^[\p{Script=Devanagari}]+$/u,
  ta: /^[\p{Script=Tamil}]+$/u,
  ur: /^[\p{Script=Arabic}]+$/u,
  gu: /^[\p{Script=Gujarati}]+$/u,
  kn: /^[\p{Script=Kannada}]+$/u,
  or: /^[\p{Script=Oriya}]+$/u,
  ml: /^[\p{Script=Malayalam}]+$/u,
  pa: /^[\p{Script=Gurmukhi}]+$/u,
  as: /^[\p{Script=Bengali}]+$/u,
  bho: /^[\p{Script=Devanagari}]+$/u,
};

test("VD-110.12 14 languages, 14 genres, 4 ratings and 7 reasons: no name is missing, none is too many", () => {
  const { LANGUAGE_NAMES, GENRE_NAMES, RATING_NAMES, DESCRIPTOR_NAMES } = names;
  const lists = [
    { codes: LANGUAGES, named: LANGUAGE_NAMES, count: 14 },
    { codes: GENRES, named: GENRE_NAMES, count: 14 },
    { codes: RATINGS, named: RATING_NAMES, count: 4 },
    { codes: DESCRIPTORS, named: DESCRIPTOR_NAMES, count: 7 },
  ];
  for (const { codes, named, count } of lists) {
    assert.equal(codes.length, count);
    assert.deepEqual(Object.keys(named).toSorted(), codes.toSorted());
    const all = Object.entries(named);
    for (const [code, { en, hi }] of all) {
      assert.match(en, /^[A-Za-z0-9 ,]+$/u, code);
      assert.match(hi, /\p{Script=Devanagari}/u, code);
      assert.doesNotMatch(hi, /[A-Za-z]/u, code);
    }
    for (const language of /** @type {const} */ (["en", "hi"]))
      assert.equal(new Set(all.map(([, name]) => name[language])).size, count, "no two alike");
  }
  for (const [code, { own }] of Object.entries(LANGUAGE_NAMES))
    assert.match(own, SCRIPTS[code] ?? /^$/u, code);
});
