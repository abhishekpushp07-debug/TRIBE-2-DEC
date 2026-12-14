import assert from "node:assert/strict";
import { describe, test } from "node:test";
const CASES = [
  { name: "one", n: 1 },
  { name: "two", n: 2 },
];
for (const c of CASES)
  test(c.name, () => {
    assert.ok(c.n > 0);
  });
const names = ["a", "b"];
for (const name of names)
  test(name, () => {
    assert.equal(name.length, 1);
  });
describe("in place", () => {
  test("timed", { timeout: 1000 }, () => {
    assert.equal(1 + 1, 2);
  });
});
