// The Tribe worker (P002 L, REQ-1114). It claims one job at a time with FOR UPDATE SKIP LOCKED, re-reads it under a
// row lock before acting (D-134), heartbeats, and on SIGTERM stops claiming: the current job finishes within
// WORKER_GRACE_MS, or it is released (queued again, lease cleared) so another worker can take it.
import { hostname } from "node:os";
import { Pool } from "pg";
import { loadConfig, systemClock } from "@tribe/policy";
import { type Handler, type Job, Outbox } from "./outbox";
import { a02Handlers } from "./a02";
import { dramaHandlers } from "./drama-events";
import { releaseDue } from "./release";
import { buildFeed } from "./feed/build";
import { refreshInputs } from "./feed/inputs";
import { refreshLinks } from "./feed/related";
import { indiaDay } from "./feed/tx";
const cfg = loadConfig("worker");
const clock = systemClock;
const me = cfg.WORKER_ID || `${hostname()}-${process.pid}`;
const actor = me.toLowerCase().replace(/[^a-z0-9._-]/g, "-").slice(0, 80);  // the form app.worker_id() accepts
const pool = new Pool({ connectionString: cfg.DATABASE_URL, application_name: "tribe-worker", max: 3 });
// An idle client whose server connection drops emits "error"; unhandled, that would crash the worker.
pool.on("error", (e: Error & { code?: string }) => log("db_idle_error", { code: e.code ?? "error" }));
// The same for a client in use: its statement already rejects, and the loops log that.
pool.on("connect", (c) => c.on("error", () => undefined));
const log = (msg: string, f: Record<string, unknown> = {}) => process.stdout.write(JSON.stringify({ t: clock.now().toISOString(), msg, worker: me, ...f }) + "\n");
let stopping = false;
let current: { id: number; done: Promise<void>; abort: AbortController } | null = null;

const HANDLERS: Record<string, (payload: Record<string, unknown>, signal: AbortSignal) => Promise<void>> = {
  sleep: (p, signal) => new Promise((ok, no) => { const t = setTimeout(ok, Number(p.ms) || 0); signal.addEventListener("abort", () => { clearTimeout(t); no(new Error("aborted")); }); }),
};
async function beat(state: "running" | "draining" | "stopped") {
  await pool.query("insert into platform.worker_heartbeats(worker_id, seen_at, state) values ($1, $3, $2) on conflict (worker_id) do update set seen_at=$3, state=excluded.state", [me, state, clock.now()]);
}
async function claim(): Promise<number | null> {
  const r = await pool.query(
    `update platform.jobs set state='leased', leased_by=$1, lease_until=$3::timestamptz + make_interval(secs => $2), attempts=attempts+1
      where id = (select id from platform.jobs where (state='queued' and run_after <= $3) or (state='leased' and lease_until < $3)
                  order by id for update skip locked limit 1) returning id`, [me, Number(cfg.WORKER_LEASE_S), clock.now()]);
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
    await c.query("update platform.jobs set state='done', done_at=$2, leased_by=null, lease_until=null where id=$1", [id, clock.now()]);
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
// ---- P004 outbox loop (runs beside the platform.jobs loop) ----
let outbox: Outbox | null = null; let pendingBatch: Job[] = [];
async function outboxLoop() {
  const handlers: Record<string, Handler> = { ...a02Handlers(), ...dramaHandlers };  // P007: account.created, session.revoked, recovery.opened
  if (process.env.OUTBOX_PROBE_HANDLERS === "1") {
    const path = ["./testing", "probe-handlers"].join("/");
    Object.assign(handlers, (await import(path)).probeHandlers(cfg.PROBE_PROVIDER_URL));
  }
  outbox = new Outbox(pool, clock, actor, handlers, { leaseMs: Number(cfg.OUTBOX_LEASE_MS), batch: Number(cfg.OUTBOX_BATCH),
    maxAttempts: Number(cfg.OUTBOX_MAX_ATTEMPTS), backoffMs: Number(cfg.OUTBOX_BACKOFF_MS), crashAfterRemote: cfg.WORKER_CRASH_AFTER_REMOTE === "1",
    remoteTimeoutMs: Number(cfg.OUTBOX_REMOTE_TIMEOUT_MS) });
  while (!stopping) {
    pendingBatch = await outbox.claim().catch((e) => { log("outbox_claim_error", { code: (e as { code?: string }).code ?? "error" }); return []; });
    if (!pendingBatch.length) { await new Promise((r) => setTimeout(r, Number(cfg.OUTBOX_POLL_MS))); continue; }
    while (pendingBatch.length && !stopping) { const j = pendingBatch.shift()!; const r = await outbox.process(j); if (r !== "done") log("outbox_job", { job: j.id, topic: j.topic, result: r }); }
    if (pendingBatch.length) { await outbox.release(pendingBatch); log("outbox_released", { jobs: pendingBatch.length }); pendingBatch = []; }
  }
}
const outboxDone = outboxLoop().catch((e) => { log("fatal", { error: e instanceof Error ? e.message : "error" }); process.exit(1); });
// ---- VD-115: scheduled dramas and episodes ----
async function releaseLoop() {
  while (!stopping) {
    const out = await releaseDue(pool, actor).catch((e) => { log("release_error", { code: (e as { code?: string }).code ?? "error" }); return 0; });
    if (out) log("released", { rows: out }); else await new Promise((r) => setTimeout(r, Number(cfg.WORKER_POLL_MS)));
  }
}
const releaseDone = releaseLoop();
// ---- VD-401, VD-420: the shared feed lists once a minute, what they rank by every five, what people watched next once a day ----
async function feedLoop() {
  const desk = { pool, worker: actor };
  const failed = (msg: string) => (e: unknown) => { log(msg, { code: (e as { code?: string }).code ?? "error" }); return 0; };
  for (let due = 0, turn = 0, linked = ""; !stopping; await new Promise((r) => setTimeout(r, Number(cfg.WORKER_POLL_MS)))) {
    if (clock.now().getTime() < due) continue;
    due = clock.now().getTime() + 60_000;
    if (turn++ % 5 === 0) await refreshInputs(desk, clock.now()).catch(failed("feed_inputs_error"));
    const made = await buildFeed(desk, clock.now()).catch(failed("feed_error"));
    if (linked !== indiaDay(clock.now())) await refreshLinks(desk, clock.now()).catch(failed("feed_links_error"));
    linked = indiaDay(clock.now());
    if (made) log("feed_built", { versions: made });
  }
}
const feedDone = feedLoop();
async function shutdown() {
  if (stopping) return; stopping = true; log("draining", { job: current?.id ?? null });
  if (current) {
    const t = setTimeout(() => current?.abort.abort(), Number(cfg.WORKER_GRACE_MS));
    await current.done; clearTimeout(t);
  }
  await done; await outboxDone; await releaseDone; await feedDone; await beat("stopped").catch(() => {}); await pool.end(); log("stopped"); process.exit(0);
}
process.on("SIGTERM", () => void shutdown()); process.on("SIGINT", () => void shutdown());
const done = loop().catch((e) => { log("fatal", { error: e instanceof Error ? e.message : "error" }); process.exit(1); });
