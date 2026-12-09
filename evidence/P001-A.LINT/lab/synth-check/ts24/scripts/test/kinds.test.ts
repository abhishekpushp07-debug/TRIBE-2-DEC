import { test } from "node:test";
import assert from "node:assert/strict";
import { show, type Result } from "../kinds.ts";
test("show ok", () => { const r: Result = { kind: "ok", value: 1 }; assert.equal(show(r), "ok 1"); });
