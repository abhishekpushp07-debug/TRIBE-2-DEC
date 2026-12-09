import { test } from "node:test";
import assert from "node:assert/strict";
test("fails but is expected", { expectFailure: true }, () => { assert.equal(1, 2); });
