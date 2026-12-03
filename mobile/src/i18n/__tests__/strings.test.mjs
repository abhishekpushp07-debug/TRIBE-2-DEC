// String table test (REQ-7, REQ-8). Run: node --test "src/**/__tests__/*.test.mjs"
import assert from "node:assert/strict";
import { test } from "node:test";

import { lookup, pick, pickLanguage, requiredHindi, strings } from "../strings.ts";

test("every key has a non-empty English value", () => {
  for (const [k, v] of Object.entries(strings)) assert.ok(v.en && v.en.trim(), k);
});

test("tabs and core actions have Hindi values", () => {
  const missing = requiredHindi.filter((k) => !strings[k].hi);
  assert.deepEqual(missing, []);
});

test("a key without Hindi falls back to English, never blank", () => {
  assert.equal(pick({ en: "Only English" }, "hi"), "Only English");
  assert.equal(pick({ en: "Only English", hi: "" }, "hi"), "Only English");
  for (const k of Object.keys(strings)) assert.ok(lookup(k, "hi").length > 0, k);
});

test("language preference", () => {
  assert.equal(pickLanguage(["hi-IN", "en-US"]), "hi");
  assert.equal(pickLanguage(["en-GB", "hi"]), "en");
  assert.equal(pickLanguage(["fr-FR"]), "en");
  assert.equal(pickLanguage([]), "en");
});

test("copy rules: no exclamation marks, no trailing periods, no three-dot ellipsis", () => {
  for (const [k, v] of Object.entries(strings)) {
    for (const s of [v.en, v.hi].filter(Boolean)) {
      assert.ok(!s.includes("!"), `${k}: exclamation`);
      assert.ok(!/[.।]$/.test(s), `${k}: trailing period`);
      assert.ok(!s.includes("..."), `${k}: use … not ...`);
    }
  }
});
