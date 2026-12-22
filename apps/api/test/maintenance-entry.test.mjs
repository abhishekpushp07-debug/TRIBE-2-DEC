import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { mock, test } from "node:test";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { MAIN, freePort } from "../dist/test/harness.js";

// Preload only in the child. The real listener, health route and drain use one instrumented pool.
function instrument() {
  const swept = new WeakSet();
  mock.method(
    pg.Pool.prototype,
    "query",
    /** @this {pg.Pool} */ function (/** @type {string} */ sql) {
      if (sql === "select 1 as one") {
        console.log(swept.has(this) ? "health_shared" : "health_other");
        return Promise.resolve({ rows: [{ one: 1 }] });
      }
      if (sql !== "select app.sweep_expired_commands() as removed")
        return Promise.reject(new Error("Unexpected query"));
      swept.add(this);
      console.log("sweep_started");
      if (!process.argv.includes("--held")) return Promise.resolve({ rows: [{ removed: 0 }] });
      return new Promise((resolve) => {
        process.once("SIGTERM", () => {
          setTimeout(() => {
            console.log("batch_done");
            resolve({ rows: [{ removed: 500 }] });
          }, 550);
        });
      });
    },
  );
  mock.method(pg.Pool.prototype, "end", () => {
    console.log("pool_closed");
    return Promise.resolve();
  });
}

const entry =
  process.env.TRIBE_ENTRY_BUILD === "preview"
    ? fileURLToPath(new URL("../dist-prod/src/main.js", import.meta.url))
    : MAIN;
const fixture = fileURLToPath(new URL("../dist/src/testing/probe.module.js", import.meta.url));

/** @param {string} target @param {boolean} [held] */
async function exercise(target, held = false) {
  const port = String(await freePort());
  const args = ["--import", import.meta.url, target];
  if (held) args.push("--held");
  const child = spawn(process.execPath, args, {
    env: {
      DATABASE_URL: "postgresql://app_user:x@127.0.0.1:1/none",
      PORT: port,
      HOST: "127.0.0.1",
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const done = once(child, "exit");
  const limit = setTimeout(() => {
    child.kill("SIGKILL");
  }, 10_000);
  /** @type {string[]} */
  const trace = [];
  try {
    for await (const line of createInterface({ input: child.stdout })) {
      trace.push(line);
      if (!line.includes('"msg":"listening"')) continue;
      const response = await fetch("http://127.0.0.1:" + port + "/api/health");
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { ok: true, db: true });
      child.kill(held ? "SIGTERM" : "SIGINT");
    }
    assert.deepEqual(await done, [0, null]);
    return trace;
  } finally {
    clearTimeout(limit);
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
  }
}

/** @param {string[]} trace @param {string[]} markers */
function ordered(trace, markers) {
  let previous = -1;
  for (const marker of markers) {
    const index = trace.findIndex((line) => line.includes(marker));
    assert.ok(index > previous, marker);
    previous = index;
  }
}

if (process.execArgv.includes(import.meta.url)) instrument();
else {
  test("L public listen starts cleanup after readiness on the existing pool", async () => {
    const trace = await exercise(entry);
    ordered(trace, [
      '"msg":"listening"',
      "sweep_started",
      "health_shared",
      '"msg":"draining"',
      "pool_closed",
      '"msg":"stopped"',
    ]);
    assert.equal(trace.filter((line) => line === "sweep_started").length, 1);
  });
  test("L the separate fixture entry starts no maintenance", async () => {
    const trace = await exercise(fixture);
    assert.equal(trace.includes("sweep_started"), false);
    ordered(trace, ['"msg":"listening"', "health_other", "pool_closed"]);
  });
  test("L shutdown waits for its active batch then closes the shared pool", async () => {
    const trace = await exercise(entry, true);
    ordered(trace, [
      "sweep_started",
      "health_shared",
      '"msg":"draining"',
      "batch_done",
      '"removed":500',
      "pool_closed",
      '"msg":"stopped"',
    ]);
    assert.equal(trace.filter((line) => line === "sweep_started").length, 1);
  });
}
