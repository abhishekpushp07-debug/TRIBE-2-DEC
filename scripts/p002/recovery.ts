// P002-A.S. Build apps/api, then node scripts/p002/recovery.ts as a non-root user.
import assert from "node:assert/strict";
import { freePort, startApi } from "../../apps/api/dist/test/harness.js";
import { temporaryDatabase } from "./cluster.ts";

interface Actions {
  probe: () => Promise<Response>;
  disconnect: () => void;
  restore: () => void;
}

async function ready(reply: Response) {
  assert.equal(reply.status, 200);
  assert.equal(reply.headers.has("retry-after"), false);
  assert.deepEqual(await reply.json(), { ok: true, db: true });
}

async function down(reply: Response) {
  const correlationId = reply.headers.get("x-correlation-id");
  assert.ok(correlationId !== null && correlationId !== "");
  assert.equal(reply.status, 503);
  assert.equal(reply.headers.get("retry-after"), "5");
  assert.match(reply.headers.get("content-type") ?? "", /^application\/problem\+json\b/);
  assert.deepEqual(await reply.json(), {
    type: "https://tribe.invalid/problems/db-unavailable",
    title: "The database is unavailable",
    status: 503,
    code: "DB_UNAVAILABLE",
    correlationId,
  });
}

export async function cycle({
  probe,
  disconnect,
  restore,
}: Actions): Promise<{ statuses: number[]; recoveryMs: number }> {
  const before = await probe();
  await ready(before);
  disconnect();
  let outage: Response;
  let start: number;
  try {
    outage = await probe();
    await down(outage);
  } finally {
    start = performance.now();
    restore();
  }
  const after = await probe();
  await ready(after);
  return {
    statuses: [before.status, outage.status, after.status],
    recoveryMs: Math.ceil(performance.now() - start),
  };
}

async function rehearse() {
  const cluster = temporaryDatabase(await freePort());
  try {
    const clean = Object.fromEntries(Object.keys(process.env).map((key) => [key, undefined]));
    // Drop ambient settings, but leave the harness's unique loopback binding intact.
    delete clean.PORT;
    delete clean.HOST;
    const api = await startApi({ ...clean, API_ENABLE_TEST_PROBE: "0", DATABASE_URL: cluster.url });
    try {
      const probe = async () => {
        assert.equal(api.proc.exitCode, null);
        assert.equal(api.proc.signalCode, null);
        return fetch(`${api.url}/api/health`, {
          redirect: "error",
          signal: AbortSignal.timeout(3000),
        });
      };
      const trials = [];
      for (let trial = 0; trial < 3; trial++)
        trials.push(
          await cycle({ probe, disconnect: cluster.disconnect, restore: cluster.restore }),
        );
      return trials;
    } finally {
      const maximumWait = setTimeout(() => {
        api.proc.kill("SIGKILL");
      }, 12_000);
      try {
        await api.stop();
        assert.equal(await api.exited, 0);
      } finally {
        clearTimeout(maximumWait);
      }
    }
  } finally {
    cluster.close();
  }
}

if (import.meta.main) {
  try {
    const trials = await rehearse();
    console.log(JSON.stringify({ ok: true, trials }));
  } catch {
    console.error("Database rehearsal failed. Check the API build and local PostgreSQL 18 tools.");
    process.exitCode = 1;
  }
}
