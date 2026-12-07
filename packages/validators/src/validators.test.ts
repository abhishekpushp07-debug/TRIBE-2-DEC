import { test } from "node:test";
import assert from "node:assert/strict";
import { ProbeInput, validate } from "./index";

test("validators: a good probe body passes", () => {
  assert.deepEqual(validate(ProbeInput, { handle: "asha_1", age: 21, email: "a@b.in" }), { ok: true, value: { handle: "asha_1", age: 21, email: "a@b.in" } });
});
test("validators: a bad body lists field paths and codes, never the values", () => {
  const r = validate(ProbeInput, { handle: "X!", age: 12, email: "secret-planted@example.com-not", extra: 1 });
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.deepEqual([...new Set(r.issues.map((i) => i.path))].sort(), ["(root)", "age", "email", "handle"]);
  assert.ok(!JSON.stringify(r).includes("secret-planted"), "values are not echoed");
});
