import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { loadConfig } from "@tribe/policy";
import { freePort, MAIN } from "../dist/test/harness.js";

const synthetic = "postgresql://app_user:x@127.0.0.1:1/none";
const tuning = { RATE_LIMIT_IP_PER_MIN: "1", RATE_LIMIT_PER_MIN: "1", RATE_LIMIT_MAX_KEYS: "1" };
const retired = { DATABASE_URL: synthetic, API_ENABLE_TEST_PROBE: "1", ...tuning };
const target =
  process.env.TRIBE_ENTRY_BUILD === "preview"
    ? fileURLToPath(new URL("../dist-prod/src/main.js", import.meta.url))
    : MAIN;

test("P002-A.K ordinary config omits the legacy probe setting", () => {
  assert.equal(Object.hasOwn(loadConfig("api", retired), "API_ENABLE_TEST_PROBE"), false);
});

test("P002-A.K rate tuning is absent from both environment scopes", () => {
  for (const scope of /** @type {const} */ (["api", "worker"])) {
    const cfg = loadConfig(scope, retired);
    for (const key of Object.keys(tuning)) assert.equal(Object.hasOwn(cfg, key), false, key);
  }
});

test("P002-A.K public entry stays public even with the retired setting", async (t) => {
  const port = await freePort();
  const child = spawn(process.execPath, [target], {
    env: { ...retired, PORT: String(port), HOST: "127.0.0.1" },
    stdio: ["ignore", "pipe", "ignore"],
  });
  const done = once(child, "exit");
  const timeout = setTimeout(() => {
    child.kill("SIGKILL");
  }, 12_000);
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
    await done;
    clearTimeout(timeout);
  });
  const logs = createInterface({ input: child.stdout });
  let ready = false;
  for await (const line of logs) {
    if (line.includes('"msg":"listening"')) {
      ready = true;
      break;
    }
  }
  assert.ok(ready, "the public process must start");
  const url = "http://127.0.0.1:" + String(port) + "/api/";
  const result = await fetch(url + "_probe/stats");
  assert.equal(result.status, 404);
  assert.partialDeepStrictEqual(await result.json(), { code: "NOT_FOUND" });
  const next = await fetch(url + "_probe/stats");
  assert.equal(next.status, 404, "the retired one-request limit has no effect");
  await next.body?.cancel();
  const denial = await fetch(url + "health", { headers: { "x-probe-actor": "fixture" } });
  assert.equal(denial.status, 400);
  assert.partialDeepStrictEqual(await denial.json(), { code: "VALIDATION_FAILED" });
});
