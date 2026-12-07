// The Tribe worker (P002 L, REQ-1114). It claims one job at a time with FOR UPDATE SKIP LOCKED, re-reads it under a
// row lock before acting (D-134), heartbeats, and on SIGTERM stops claiming: the current job finishes within
// WORKER_GRACE_MS, or it is released (queued again, lease cleared) so another worker can take it.
import { hostname } from "node:os";
import { Pool } from "pg";
import { loadConfig } from "@tribe/policy";
const cfg = loadConfig("worker");
const me = cfg.WORKER_ID || `${hostname()}-${process.pid}`;
const pool = new Pool({ connectionString: cfg.DATABASE_URL, application_name: "tribe-worker", max: 3 });
// An idle client whose server connection drops emits "error"; unhandled, that would crash the worker.
pool.on("error", (e: Error & { code?: string }) => log("db_idle_error", { code: e.code ?? "error" }));
const log = (msg: string, f: Record<string, unknown> = {}) => process.stdout.write(JSON.stringify({ t: new Date().toISOString(), msg, worker: me, ...f }) + "\n");
let stopping = false;
let current: { id: number; done: Promise<void>; abort: AbortController } | null = null;

const HANDLERS: Record<string, (payload: Record<string, unknown>, signal: AbortSignal) => Promise<void>> = {
  sleep: (p, signal) => new Promise((ok, no) => { const t = setTimeout(ok, Number(p.ms) || 0); signal.addEventListener("abort", () => { clearTimeout(t); no(new Error("aborted")); }); }),
};
async function beat(state: "running" | "draining" | "stopped") {
  await pool.query("insert into platform.worker_heartbeats(worker_id, seen_at, state) values ($1, clock_timestamp(), $2) on conflict (worker_id) do update set seen_at=clock_timestamp(), state=excluded.state", [me, state]);
}
async function claim(): Promise<number | null> {
  const r = await pool.query(
    `update platform.jobs set state='leased', leased_by=$1, lease_until=now() + make_interval(secs => $2), attempts=attempts+1
      where id = (select id from platform.jobs where (state='queued' and run_after <= now()) or (state='leased' and lease_until < now())
                  order by id for update skip locked limit 1) returning id`, [me, Number(cfg.WORKER_LEASE_S)]);
  return r.rows[0]?.id ?? null;
}
async function run(id: number, signal: AbortSignal): Promise<void> {
  const c = await pool.connect();
  try {
    const j = (await c.query("select kind, payload, state, leased_by from platform.jobs where id=$1", [id])).rows[0];
    if (!j || j.state !== "leased" || j.leased_by !== me) { log("skip_stale", { job: id }); return; }
    const h = HANDLERS[j.kind];
    if (!h) { await c.query("update platform.jobs set state='failed', leased_by=null, lease_until=null where id=$1 and leased_by=$2", [id, me]); return; }
    await h(j.payload, signal);
    await c.query("begin");
    const again = (await c.query("select state, leased_by from platform.jobs where id=$1 for update", [id])).rows[0]; // the re-read
    if (again?.state !== "leased" || again.leased_by !== me) { await c.query("rollback"); { log("skip_stale", { job: id }); return; } }
    await c.query("update platform.jobs set state='done', done_at=now(), leased_by=null, lease_until=null where id=$1", [id]);
    await c.query("commit");
    log("job_done", { job: id });
  } catch (e) {
    await c.query("rollback").catch(() => {});
    if (signal.aborted) {
      await pool.query("update platform.jobs set state='queued', leased_by=null, lease_until=null where id=$1 and leased_by=$2 and state='leased'", [id, me]);
      log("job_released", { job: id });
    } else log("job_error", { job: id, error: e instanceof Error ? e.message : "error" });
  } finally { c.release(); }
}
async function loop() {
  await beat("running"); log("started");
  const hb = setInterval(() => void beat(stopping ? "draining" : "running").catch(() => {}), Number(cfg.WORKER_HEARTBEAT_MS));
  while (!stopping) {
    const id = await claim().catch((e) => { log("claim_error", { code: (e as { code?: string }).code ?? "error" }); return null; });
    if (id === null) { await new Promise((r) => setTimeout(r, Number(cfg.WORKER_POLL_MS))); continue; }
    const abort = new AbortController();
    current = { id, abort, done: run(id, abort.signal) };
    await current.done; current = null;
  }
  clearInterval(hb);
}
async function shutdown() {
  if (stopping) return; stopping = true; log("draining", { job: current?.id ?? null });
  if (current) {
    const t = setTimeout(() => current?.abort.abort(), Number(cfg.WORKER_GRACE_MS));
    await current.done; clearTimeout(t);
  }
  await done; await beat("stopped").catch(() => {}); await pool.end(); log("stopped"); process.exit(0);
}
process.on("SIGTERM", () => void shutdown()); process.on("SIGINT", () => void shutdown());
const done = loop().catch((e) => { log("fatal", { error: e instanceof Error ? e.message : "error" }); process.exit(1); });
