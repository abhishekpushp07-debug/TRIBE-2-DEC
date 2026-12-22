// VD-101.06: a PostgreSQL of its own is stopped and started again under a running API.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { bootstrapped } from "../../../db/test/clusters.ts";
import { startApi } from "../dist/test/harness.js";

test("VD-101.06 a stopped database is told after three checks of three seconds, and taken back when it returns", async (t) => {
  const cluster = await bootstrapped(t);
  const migrate = join(import.meta.dirname, "../../../db/migrate.mjs");
  const env = { ...process.env, DATABASE_URL: cluster.url("owner_migrator") };
  execFileSync(process.execPath, [migrate, "up"], { env });
  const api = await startApi({ DATABASE_URL: cluster.url("app_user") });
  t.after(() => api.stop());
  /** @param {string} path */
  const status = async (path) => (await fetch(api.url + path)).status;
  /** Milliseconds until health answers so. @param {number} wanted */
  const until = async (wanted) => {
    const started = performance.now();
    while ((await status("/api/health")) !== wanted) {
      assert.ok(performance.now() - started < 15_000, `health never said ${String(wanted)}`);
      await wait(50);
    }
    return Math.round(performance.now() - started);
  };
  assert.equal(await status("/api/health"), 200);
  await cluster.stop();
  const down = await until(503);
  // The machine itself is well, and a public address still gets its answer: 404 here, for no page is made yet.
  assert.equal(await status("/api/health/machine"), 200);
  assert.equal(await status("/api/v1/public/none"), 404);
  await cluster.start();
  const up = await until(200);
  console.log(JSON.stringify({ evidence: "the database stops and returns (ms)", down, up }));
  // Three checks, three seconds apart: the first of them comes at most three seconds after the stop.
  assert.ok(down > 5_000 && down < 10_500, `${String(down)} ms`);
});
