import { describe, test } from "node:test";
import assert from "node:assert/strict";
describe("group", () => {
  test("many asserts", () => {
    const n = 1;
    assert.equal(n + 0, 0 + n);
    assert.equal(n + 1, 1 + n);
    assert.equal(n + 2, 2 + n);
    assert.equal(n + 3, 3 + n);
    assert.equal(n + 4, 4 + n);
    assert.equal(n + 5, 5 + n);
    assert.equal(n + 6, 6 + n);
    assert.equal(n + 7, 7 + n);
    assert.equal(n + 8, 8 + n);
    assert.equal(n + 9, 9 + n);
    assert.equal(n + 10, 10 + n);
    assert.equal(n + 11, 11 + n);
    assert.equal(n + 12, 12 + n);
    assert.equal(n + 13, 13 + n);
    assert.equal(n + 14, 14 + n);
    [1].forEach(() => {
      [2].forEach(() => {
        assert.ok(n);
      });
    });
  });
});
