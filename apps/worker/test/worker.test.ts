// P002 L (REQ-1114): the worker starts, heartbeats, and on SIGTERM finishes or releases its claimed job.
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { Pool } from "pg";
import { fixtureAccount } from "./fixture/account";
// P003 U: a disposable clone per test file; the worker and this file connect as app_worker.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const testdb = require("../../../../db/testdb.mjs");
let pool: Pool; let userUrl = ""; let dropDb: () => Promise<void> = async () => {};
const MAIN = join(__dirname, "..", "src", "main.js");
before(async () => {
  await testdb.ensureTemplate(); const d = await testdb.cloneDb("worker"); dropDb = d.drop;
  userUrl = d.urls.app_user; process.env.DATABASE_URL = d.urls.app_worker; pool = new Pool({ connectionString: d.urls.app_worker, max: 2 });
});
after(async () => { await pool.end(); await dropDb(); });
function startWorker(id: string, env: Record<string, string> = {}) {
  const p = spawn(process.execPath, [MAIN], { env: { ...process.env, WORKER_ID: id, WORKER_POLL_MS: "50", WORKER_HEARTBEAT_MS: "100", ...env }, stdio: ["ignore", "pipe", "pipe"] });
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

// ---- P005 / D-146: the expired-key sweep runs on the worker's schedule and from the ops CLI ----
async function expiredKeys(n: number, live = 1): Promise<string> {
  const u = new Pool({ connectionString: userUrl, max: 1 });
  try {
    const actor = await fixtureAccount(u, pool);
    const c = await u.connect();
    try {
      await c.query("begin");
      await c.query("select set_config('try.actor_id',$1,true), set_config('try.session_epoch','1',true)", [actor]);
      for (let i = 0; i < n; i++) await c.query("insert into app.idempotency_keys (actor_id, operation, key, request_hash, expires_at) values ($1, 'probe.note', $2, $3, now() - interval '1 hour')", [actor, `exp-${i}-xxxxxx`, "b".repeat(64)]);
      for (let i = 0; i < live; i++) await c.query("insert into app.idempotency_keys (actor_id, operation, key, request_hash, expires_at) values ($1, 'probe.note', $2, $3, now() + interval '1 hour')", [actor, `live-${i}-xxxxx`, "b".repeat(64)]);
      await c.query("commit");
      return actor;
    } finally { c.release(); }
  } finally { await u.end(); }
}
const visibleExpired = async () => Number((await pool.query("select count(*) n from app.idempotency_keys")).rows[0].n);  // app_worker sees expired keys only

test("D-146 the running worker sweeps expired keys on its schedule (audited), never a live one", async () => {
  await assert.doesNotReject(expiredKeys(5));
  const w = startWorker("w-sweep", { OUTBOX_SWEEP_EVERY_MS: "200", OUTBOX_SWEEP_BATCH: "2" });
  let gone = false; try { gone = await until(async () => (await visibleExpired()) === 0, 8000); } finally { w.p.kill("SIGTERM"); }
  assert.ok(gone, "expired keys are gone"); assert.equal(await w.exited, 0);
  const c = await pool.connect(); let audits = 0;
  try { await c.query("begin"); await c.query("select set_config('try.worker_id','test-reader',true)");  // audit rows are visible to a bound worker only
    audits = Number((await c.query("select count(*) n from app.audit_log where action = 'idempotency.sweep' and actor_ref = 'w-sweep'")).rows[0].n); await c.query("commit"); } finally { c.release(); }
  assert.ok(audits >= 3, `batches of 2: at least 3 audit rows (saw ${audits})`);
});

test("D-146 ops CLI: sweep-keys removes expired keys now and reports batches and rows", async () => {
  await expiredKeys(3);
  const r = spawn(process.execPath, [join(__dirname, "..", "src", "ops.js"), "sweep-keys", "--batch", "2"], { env: { ...process.env }, stdio: ["ignore", "pipe", "pipe"] });
  let out = ""; r.stdout.on("data", (b) => (out += b)); r.stderr.on("data", (b) => (out += b)); const code = await new Promise<number | null>((ok) => r.on("exit", ok));
  assert.equal(code, 0, out); const j = JSON.parse(out.trim()); assert.equal(j.rows, 3); assert.equal(j.batches, 2); assert.equal(await visibleExpired(), 0);
});

test("D-146 ops CLI refuses a batch size that is not a whole number from 1 to 10000", async () => {
  for (const bad of ["-1", "0", "abc", "2.5", "10001", null]) {
    const r = spawn(process.execPath, [join(__dirname, "..", "src", "ops.js"), "sweep-keys", "--batch", ...(bad === null ? [] : [bad])], { env: { ...process.env }, stdio: ["ignore", "pipe", "pipe"] });
    let out = ""; r.stdout.on("data", (b) => (out += b)); r.stderr.on("data", (b) => (out += b));
    assert.equal(await new Promise<number | null>((ok) => r.on("exit", ok)), 2, `--batch ${bad}: ${JSON.stringify(out.slice(0, 200))}`);
  }
});
