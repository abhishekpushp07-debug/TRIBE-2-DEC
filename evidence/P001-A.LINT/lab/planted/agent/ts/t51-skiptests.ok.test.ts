import { test } from "node:test";
import assert from "node:assert/strict";
test("adds", () => {
  const fixture = 'test("x", { skip: true }, () => {});';
  assert.ok(fixture.includes("skip"));
});
