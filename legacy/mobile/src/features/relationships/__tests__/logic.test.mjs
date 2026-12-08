// Tribe 18 P1 (CS-022): block logic and copy. Run: node --import ./src/flags/__tests__/ts-resolve.mjs --test "src/**/__tests__/*.test.mjs"
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { requiredHindi, strings } from "../../../i18n/strings.ts";
import { blockMessageKey, cardState, DURATIONS, mergePages, timeLeft } from "../logic.ts";

test("card state: shown, one unavailable state for every 404, else an error", () => {
  assert.equal(cardState({ ok: true, data: { handle: "pf_a", fields: {} } }), "shown");
  assert.equal(cardState({ ok: false, problem: { status: 404 } }), "unavailable");
  assert.equal(cardState({ ok: false, problem: { status: 0 } }), "error");
  assert.equal(cardState({ ok: false, problem: { status: 503 } }), "error");
});

test("block messages: 404 is unavailable, anything else is a retryable failure per action", () => {
  assert.equal(blockMessageKey("block", 404), "relationships.unavailable");
  assert.equal(blockMessageKey("block", 500), "relationships.blockFailed");
  assert.equal(blockMessageKey("unblock", 0), "relationships.unblockFailed");
});

test("blocked list pages merge in order, without duplicates, and an unblocked handle drops out", () => {
  const pages = [[{ handle: "pf_a", blocked_at: "1" }, { handle: "pf_b", blocked_at: "2" }],
    [{ handle: "pf_b", blocked_at: "2" }, { handle: "pf_c", blocked_at: "3" }]];
  assert.deepEqual(mergePages(pages, new Set(["pf_a"])).map((b) => b.handle), ["pf_b", "pf_c"]);
  assert.deepEqual(mergePages([], new Set()), []);
});

test("block copy: English and Hindi for every key, no final punctuation, the confirm says what block does", () => {
  const keys = Object.keys(strings).filter((k) => k.startsWith("relationships."));
  assert.ok(keys.length >= 20);
  for (const k of keys) {
    assert.ok(requiredHindi.includes(k), `${k}: Hindi required`);
    for (const s of [strings[k].en, strings[k].hi]) {
      assert.ok(s && s.trim() === s, `${k}: empty or padded`);
      assert.ok(!/[.।!?]$/.test(s), `${k}: final punctuation`);
    }
  }
  const body = strings["relationships.confirm.body"].en;
  const mbody = strings["relationships.mute.body"].en;
  for (const w of ["won't be told", "nothing changes for them"]) assert.ok(mbody.includes(w), w);
  for (const d of DURATIONS) assert.ok(strings[`relationships.mute.${d}`], d);
  for (const k of ["days", "hours", "minutes"]) for (const l of ["en", "hi"]) assert.ok(strings[`relationships.left.${k}`][l].includes("{n}"));
  for (const w of ["won't see", "won't be told", "report", "unblock"]) assert.ok(body.includes(w), w);
});

test("every block screen element has a testID", () => {
  for (const f of ["card-screen.tsx", "blocked-screen.tsx", "blocked-row.tsx", "muted-screen.tsx"]) {
    const src = readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
    const buttons = src.match(/<(Button|TribePressable)\b[^>]*>/g) ?? [];
    for (const b of buttons) assert.ok(/testID=/.test(b), `${f}: ${b.slice(0, 60)}`);
  }
});

test("T18 P2: time left rounds up to whole days, hours or minutes; null is until you unmute; never 0", () => {
  assert.deepEqual(timeLeft(null), { key: "relationships.left.untilRemoved", n: 0 });
  assert.deepEqual(timeLeft(7 * 86400), { key: "relationships.left.days", n: 7 });
  assert.deepEqual(timeLeft(6 * 86400 + 1), { key: "relationships.left.days", n: 7 });
  assert.deepEqual(timeLeft(8 * 3600 - 30), { key: "relationships.left.hours", n: 8 });
  assert.deepEqual(timeLeft(90), { key: "relationships.left.minutes", n: 2 });
  assert.deepEqual(timeLeft(0), { key: "relationships.left.minutes", n: 1 });
  assert.deepEqual([...DURATIONS], ["8h", "7d", "30d", "until_removed"]);
});
