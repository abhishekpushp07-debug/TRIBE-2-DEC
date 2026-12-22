import assert from "node:assert/strict";
import { test } from "node:test";
import { loadConfig } from "@tribe/policy";
import * as harness from "../dist/test/harness.js";

const helpers = ["signProbe", "verifyProbe"];

test("P002-A.K public API config omits the test webhook settings", () => {
  const cfg = loadConfig("api", { DATABASE_URL: "unused" });
  for (const key of ["PROBE_MERCHANT", "PROBE_WEBHOOK_SECRET"]) {
    assert.equal(Object.hasOwn(cfg, key), false, key);
  }
});

test("P002-A.K public commands expose intake without the test helpers", async () => {
  const build = process.env.TRIBE_ENTRY_BUILD === "preview" ? "dist-prod" : "dist";
  const intake = new URL("../" + build + "/src/receipts/intake.js", import.meta.url);
  /** @type {unknown} */
  const exports = await import(intake.href);
  assert.ok(typeof exports === "object" && exports !== null);
  assert.ok(Object.hasOwn(exports, "receive"));
  for (const key of helpers) assert.equal(Object.hasOwn(exports, key), false, key);
});

test("P002-A.K both test helpers are available from the excluded harness", () => {
  for (const key of helpers) assert.ok(Object.hasOwn(harness, key), key);
});
