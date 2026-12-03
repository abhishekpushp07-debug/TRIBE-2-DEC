// AItools link rules (Tribe 7 P6, REQ-13, JRN-8/JRN-9). The URL below is synthetic and exists in tests only.
// Run: node --import ./src/flags/__tests__/ts-resolve.mjs --test "src/**/__tests__/*.test.mjs"
import assert from "node:assert/strict";
import { test } from "node:test";

import { rowState, safeUrl } from "../link.ts";

const SYNTHETIC = "https://aitools.example.invalid/start";

test("hidden unless the flag is on and a plain https destination exists", () => {
  assert.deepEqual(rowState(false, { url: SYNTHETIC }), { kind: "hidden" });
  assert.deepEqual(rowState(true, undefined), { kind: "hidden" });
  assert.deepEqual(rowState(true, { url: null }), { kind: "hidden" });
  assert.deepEqual(rowState(true, { url: "" }), { kind: "hidden" }); // JRN-9: the URL removed
  assert.deepEqual(rowState(true, { url: SYNTHETIC }), { kind: "link", url: SYNTHETIC });
});

test("an unreachable link endpoint shows the unavailable state, never a broken link", () => {
  assert.deepEqual(rowState(true, "error"), { kind: "unavailable" });
});

test("only plain https; the app adds no identity to the URL", () => {
  for (const bad of ["http://aitools.example.invalid", "javascript:alert(1)", "https://u:p@aitools.example.invalid",
    "https://u@aitools.example.invalid", "not a url", 42, null, undefined]) {
    assert.equal(safeUrl(bad), null, String(bad));
  }
  assert.equal(safeUrl("https://aitools.example.invalid"), "https://aitools.example.invalid"); // no rewrite
  const out = safeUrl(SYNTHETIC);
  assert.equal(out, SYNTHETIC);
  assert.ok(!/token|account|user|session|file/i.test(new URL(out).search + new URL(out).hash));
});
