// P002 L (REQ-1114): the worker starts, heartbeats, and on SIGTERM finishes or releases its claimed job.
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { type ChildProcess, spawn } from "node:child_process";
import { join } from "node:path";
import { Pool } from "pg";
// P003 U: a disposable clone per test file; the worker and this file connect as app_worker.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const testdb = require("../../../../db/testdb.mjs");
let pool: Pool; let dropDb: () => Promise<void> = async () => {};
const MAIN = join(__dirname, "..", "src", "main.js");
before(async () => {
  await testdb.ensureTemplate(); const d = await testdb.cloneDb("worker"); dropDb = d.drop;
  process.env.DATABASE_URL = d.urls.app_worker; pool = new Pool({ connectionString: d.urls.app_worker, max: 2 });
});
const started: ChildProcess[] = [];  // a failed test leaves its worker running, and the file would not end
after(async () => { for (const p of started) p.kill("SIGKILL"); await pool.end(); await dropDb(); });
function startWorker(id: string, env: Record<string, string> = {}) {
  const p = spawn(process.execPath, [MAIN], { env: { ...process.env, WORKER_ID: id, WORKER_POLL_MS: "50", WORKER_HEARTBEAT_MS: "100", ...env }, stdio: ["ignore", "pipe", "pipe"] });
  started.push(p);
  const logs: string[] = []; p.stdout.on("data", (b) => logs.push(b.toString())); p.stderr.on("data", (b) => logs.push(b.toString()));
  return { p, logs, exited: new Promise<number | null>((ok) => p.on("exit", (c) => ok(c))) };
}
const job = async (id: number) => (await pool.query("select state, leased_by, attempts from platform.jobs where id=$1", [id])).rows[0];
async function until(f: () => Promise<boolean>, ms = 5000) { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((r) => setTimeout(r, 25)); } return false; }

test("L worker: heartbeats while running", async () => {
  const w = startWorker("w-hb");
  assert.ok(await until(async () => (await pool.query("select 1 from platform.worker_heartbeats where worker_id='w-hb' and state='running'")).rowCount === 1));
  const a = (await pool.query("select seen_at from platform.worker_heartbeats where worker_id='w-hb'")).rows[0].seen_at.getTime();
  await new Promise((r) => setTimeout(r, 400));
  const b = (await pool.query("select seen_at from platform.worker_heartbeats where worker_id='w-hb'")).rows[0].seen_at.getTime();
  assert.ok(b > a, "heartbeat advanced");
  w.p.kill("SIGTERM"); assert.equal(await w.exited, 0);
  assert.equal((await pool.query("select state from platform.worker_heartbeats where worker_id='w-hb'")).rows[0].state, "stopped");
});

test("L worker: SIGTERM during a short job lets it finish (done, exit 0)", async () => {
  const id = (await pool.query("insert into platform.jobs(kind,payload) values ('sleep','{\"ms\":400}') returning id")).rows[0].id;
  const w = startWorker("w-finish", { WORKER_GRACE_MS: "3000" });
  assert.ok(await until(async () => (await job(id)).state === "leased"));
  w.p.kill("SIGTERM");
  assert.equal(await w.exited, 0);
  assert.equal((await job(id)).state, "done");
});

test("L worker: SIGTERM during a job longer than the grace releases it (queued again, no lease, exit 0)", async () => {
  const id = (await pool.query("insert into platform.jobs(kind,payload) values ('sleep','{\"ms\":8000}') returning id")).rows[0].id;
  const w = startWorker("w-release", { WORKER_GRACE_MS: "300" });
  assert.ok(await until(async () => (await job(id)).state === "leased"));
  w.p.kill("SIGTERM");
  assert.equal(await w.exited, 0);
  const j = await job(id);
  assert.equal(j.state, "queued"); assert.equal(j.leased_by, null); assert.equal(j.attempts, 1);
  await pool.query("delete from platform.jobs where id=$1", [id]);
});

test("X worker: PostgreSQL dropping its connections does not crash it", async () => {
  const w = startWorker("w-pgdrop");
  assert.ok(await until(async () => (await pool.query("select 1 from platform.worker_heartbeats where worker_id='w-pgdrop' and state='running'")).rowCount === 1));
  await pool.query("select pg_terminate_backend(pid) from pg_stat_activity where application_name='tribe-worker' and datname=current_database()");
  await new Promise((r) => setTimeout(r, 600));
  assert.equal(w.p.exitCode, null, "worker still running");
  const t0 = Date.now();
  assert.ok(await until(async () => (await pool.query("select seen_at from platform.worker_heartbeats where worker_id='w-pgdrop'")).rows[0].seen_at.getTime() > t0, 5000), "heartbeat resumed");
  w.p.kill("SIGTERM"); assert.equal(await w.exited, 0);
});

test("D-181 ops CLI has no key sweep: the API's own loop removes expired keys", async () => {
  const r = spawn(process.execPath, [join(__dirname, "..", "src", "ops.js"), "sweep-keys"], { stdio: ["ignore", "ignore", "pipe"] });
  let out = ""; r.stderr.on("data", (b) => (out += b));
  assert.equal(await new Promise<number | null>((ok) => r.on("exit", ok)), 2);
  assert.match(out, /^usage: ops\.js metrics \| replay <job id> --by <operator> --reason <why>$/m);
});
