// The outbox changes its indexes beside a working worker: neither the migration nor the job in hand fails.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { copyFileSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { adminClient, emptyDb } from "../testdb.mjs";
import { until } from "./outbox-kit.ts";

const ALL = join(import.meta.dirname, "../migrations");
/** Runs the migrations up to number `last`, or takes one back. @param {string} url @param {string} last @param {string} way */
async function migrate(url, last, way) {
  const chain = mkdtempSync(join(tmpdir(), "outbox-chain-"));
  for (const file of readdirSync(ALL))
    if (file.slice(0, 4) <= last) copyFileSync(join(ALL, file), join(chain, file));
  const child = spawn(process.execPath, [join(import.meta.dirname, "../migrate.mjs"), way], {
    env: { ...process.env, DATABASE_URL: url, MIGRATE_DIRS: chain },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let said = "";
  child.stderr.on("data", (part) => (said += String(part)));
  const code = await new Promise((ok) => child.on("exit", ok));
  rmSync(chain, { recursive: true });
  return { code, said };
}

test("the outbox migrations wait for a job in hand and it does not wait for them", async (t) => {
  const db = await emptyDb("outmig");
  const [seen, worker] = [await adminClient(db.name), await adminClient(db.name)];
  t.after(async () => {
    await Promise.all([seen.end(), worker.end()]);
    await db.drop();
  });
  assert.deepEqual(await migrate(db.urls.migrator, "0027", "up"), { code: 0, said: "" });
  await seen.query(
    "insert into app.outbox_events (topic, op_key) values ('job.hand', 'job-in-hand:1')",
  );
  const waits = async () =>
    (
      await seen.query(
        "select 1 from pg_locks where relation = 'app.outbox_events'::regclass and not granted",
      )
    ).rowCount !== 0;
  for (const [last, way] of [
    ["0028", "up"],
    ["0029", "up"],
    ["0029", "down"],
    ["0028", "down"],
  ]) {
    await worker.query("begin");
    await worker.query("select 1 from app.outbox_events for update");
    const ran = migrate(db.urls.migrator, String(last), String(way));
    assert.equal(await until(waits), true, `${String(last)} ${String(way)} waits for the job`);
    await assert.doesNotReject(
      worker.query("update app.outbox_events set attempts = attempts + 1"),
    );
    await worker.query("commit");
    assert.deepEqual(await ran, { code: 0, said: "" }, `${String(last)} ${String(way)}`);
  }
});
