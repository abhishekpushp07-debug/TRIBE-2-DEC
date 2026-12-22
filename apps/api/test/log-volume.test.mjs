// VD-101.08: what is worth a line. 10,000 fast good calls, 50 errors and 20 slow calls, all mixed, with one good call in 100
// logged. The size of the log is printed, because it is a bill: at full load it is written every day.
import assert from "node:assert/strict";
import { loadavg } from "node:os";
import { after, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { startApi } from "../dist/test/harness.js";

await ensureTemplate();
const db = await cloneDb("volume");
after(() => db.drop());

/** @param {number} n @param {number} atOnce @param {(i: number) => Promise<number>} call */
async function many(n, atOnce, call) {
  /** @type {number[]} */
  const seen = [];
  let next = 0;
  const worker = async () => {
    while (next < n) seen.push(await call(next++));
  };
  await Promise.all(Array.from({ length: atOnce }, worker));
  return seen;
}

test("VD-101.08 every error and every slow call has a line, and one in 100 of the rest", async (t) => {
  const api = await startApi({ DATABASE_URL: db.urls.app_user, LOG_SAMPLE: "100" });
  t.after(() => api.stop());
  /** @param {string} path */
  const call = async (path) => {
    const answer = await fetch(api.url + path);
    await answer.text();
    return answer.status;
  };
  const errors = ["/api/v1/public/none", "/api/v1/me"];
  const [fast, bad, slow] = await Promise.all([
    many(10_000, 20, () => call("/api/health")),
    many(50, 5, (i) => call(errors[i % 2] ?? "")),
    many(20, 20, () => call("/api/_probe/slow?ms=1100")),
  ]);
  assert.deepEqual([new Set(fast), new Set(slow)], [new Set([200]), new Set([200])]);
  assert.deepEqual(new Set(bad), new Set([404, 401]));
  await wait(500);

  const lines = api.logs.filter((line) => line.includes('"msg":"request"'));
  const told = lines.map((text) => {
    /** @type {{ status: number, ms: number }} */
    const { status, ms } = JSON.parse(text);
    return { status, ms, bytes: text.length + 1 };
  });
  const failed = told.filter(({ status }) => status >= 400);
  const waited = told.filter(({ status, ms }) => status < 400 && ms > 1000);
  const rest = told.filter(({ status, ms }) => status < 400 && ms <= 1000);
  const bytes = rest.map((line) => line.bytes).reduce((sum, n) => sum + n, 0);
  const evidence = {
    evidence: "log lines of 10,000 fast calls, 50 errors and 20 slow ones at LOG_SAMPLE 100",
    lines: [failed.length, waited.length, rest.length],
    bytesPerLine: Math.round(bytes / rest.length),
    bytesPerMillionFastCalls: Math.round((bytes / 10_000) * 1_000_000),
    load: loadavg()[0]?.toFixed(1),
  };
  console.log(JSON.stringify(evidence));
  assert.deepEqual([failed.length, waited.length], [50, 20]);
  assert.ok(rest.length >= 60 && rest.length <= 140, String(rest.length));
});
