// The Tribe worker (P002 L, REQ-1114). It claims one job at a time with FOR UPDATE SKIP LOCKED, re-reads it under a
// row lock before acting (D-134), heartbeats, and on SIGTERM stops claiming: the current job finishes within
// WORKER_GRACE_MS, or it is released (queued again, lease cleared) so another worker can take it.
import { hostname } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";
import { Pool } from "pg";
import { isLoopback, loadConfig, systemClock } from "@tribe/policy";
import { openStore } from "@tribe/store";
import { type Handler, Outbox, codeOf } from "./outbox";
import { a02Handlers } from "./a02";
import { dramaHandlers } from "./drama-events";
import { goneHandlers } from "./drama-gone";
import { releaseDue } from "./release";
import { tellQuiet } from "./quiet";
import { buildFeed } from "./feed/build";
import { refreshInputs } from "./feed/inputs";
import { refreshLinks } from "./feed/related";
import { startSearch } from "./feed/search-loop";
import { indiaDay } from "./feed/tx";
import { startSocial } from "./social/loop";
import { captionHandlers } from "./media/captions";
import { clearOrphans } from "./media/orphans";
import { startSafety } from "./safety";
import { rereader } from "./safety/reread";
import { smsSender } from "./sms/api";
import { openPurge } from "./watch/edge";
import { edgeHandlers } from "./watch/edge-purge";
import { liveLoops } from "./watch/live";
import { watchLoops } from "./watch/loop";
const cfg = loadConfig("worker");
const MEDIA = cfg.WORKER_ROLE === "media", store = openStore(cfg);  // one store for everything this process does
const wrong = !MEDIA && cfg.WORKER_ROLE !== "quick" ? "WORKER_ROLE" : MEDIA && !store && !cfg.MEDIA_STORE_DIR ? "STORE_ENDPOINT or MEDIA_STORE_DIR" : null;
if (wrong) { console.error(JSON.stringify({ msg: "config_invalid", key: wrong })); process.exit(78); }
const clock = systemClock;
const me = cfg.WORKER_ID || `${hostname()}-${process.pid}`;
const workerId = me.toLowerCase().replace(/[^a-z0-9._-]/g, "-").slice(0, 80);  // the form app.worker_id() accepts
/** A database on another machine is reached only over TLS that its own authority signed, as in the API. */
function database() {
  const url = new URL(cfg.DATABASE_URL);
  if (isLoopback(url.hostname)) return { connectionString: cfg.DATABASE_URL };
  if (!cfg.CA_CERT) throw new Error("Invalid CA_CERT");
  url.search = "";  // pg lets sslmode in the address replace the options below
  return { connectionString: url.href, ssl: { ca: cfg.CA_CERT, rejectUnauthorized: true } };
}
// A lost machine never answers: its connections stay open and silent. The server ends every statement of this login after 30 s,
// so no answer after 35 s means no server.
function connections(max: number): Pool {
  const pool = new Pool({ ...database(), application_name: "tribe-worker", max, connectionTimeoutMillis: 10_000, query_timeout: 35_000 });
  // An idle client whose server connection drops emits "error"; unhandled, that would crash the worker.
  // The same for a client in use: its statement already rejects, and the loops log that.
  pool.on("connect", (c) => c.on("error", () => undefined));
  pool.on("error", (e: Error & { code?: string }) => log("db_idle_error", { code: e.code ?? "error" }));
  return pool;
}
/** Takedowns. Three other topics that are slow in the database can hold every connection of `pool`, so these have an engine and
 *  connections of their own. One worker process holds at most 10 + 3 connections. */
const URGENT = ["edge.purge", "edge.block"];
const pool = connections(MEDIA ? 4 : 10), urgentPool = connections(3);
const log = (msg: string, f: Record<string, unknown> = {}) => process.stdout.write(JSON.stringify({ t: clock.now().toISOString(), msg, worker: me, ...f }) + "\n");
let stopping = false; const stop = new AbortController();
const pause = (ms: number) => sleep(ms, undefined, { signal: stop.signal }).catch(() => undefined);  // SIGTERM ends it early
/** A loop beside the outbox: `step` says whether more is waiting (then it runs again at once), an error is logged and never fatal. */
const loops: Promise<void>[] = [];
function every(name: string, ms: number, step: () => Promise<boolean>): void {
  loops.push((async () => { while (!stopping) if (!(await step().catch((e) => { log(`${name}_error`, { code: codeOf(e) }); return false; }))) await pause(ms); })());
}
let current: { id: number; done: Promise<void>; abort: AbortController } | null = null;

const HANDLERS: Record<string, (payload: Record<string, unknown>, signal: AbortSignal) => Promise<void>> = {
  sleep: (p, signal) => new Promise((ok, no) => { const t = setTimeout(ok, Number(p.ms) || 0); signal.addEventListener("abort", () => { clearTimeout(t); no(new Error("aborted")); }); }),
};
async function beat(state: "running" | "draining" | "stopped") {
  await pool.query("insert into platform.worker_heartbeats(worker_id, seen_at, state) values ($1, $3, $2) on conflict (worker_id) do update set seen_at=$3, state=excluded.state", [me, state, clock.now()]);
}
async function claim(): Promise<number | null> {
  if (MEDIA) return null; // VD-207: the two roles never take each other's work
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
  await beat("running").catch((e) => log("beat_error", { code: codeOf(e) })); log("started");  // the next beat tries again
  const hb = setInterval(() => void beat(stopping ? "draining" : "running").catch(() => {}), Number(cfg.WORKER_HEARTBEAT_MS));
  while (!stopping) {
    const id = await claim().catch((e) => { log("claim_error", { code: (e as { code?: string }).code ?? "error" }); return null; });
    if (id === null) { await new Promise((r) => setTimeout(r, Number(cfg.WORKER_POLL_MS))); continue; }
    const abort = new AbortController();
    current = { id, abort, done: run(id, abort.signal).catch((e) => { log("job_error", { job: id, error: codeOf(e) }); }) };  // its lease ends, then it is taken again
    await current.done; current = null;
  }
  clearInterval(hb);
}
// ---- P004 outbox loop (runs beside the platform.jobs loop) ----
const SWEEP = 50;  // rows of one deletion
const DAY_MS = 86_400_000;
const engine = (on: Pool, handlers: Record<string, Handler>) => new Outbox(on, clock, workerId, handlers, {
  leaseMs: Number(cfg.OUTBOX_LEASE_MS), batch: Number(cfg.OUTBOX_BATCH), maxAttempts: Number(cfg.OUTBOX_MAX_ATTEMPTS), backoffMs: Number(cfg.OUTBOX_BACKOFF_MS),
  crashAfterRemote: cfg.WORKER_CRASH_AFTER_REMOTE === "1", remoteTimeoutMs: Number(cfg.OUTBOX_REMOTE_TIMEOUT_MS) });
async function outboxLoop() {
  if (MEDIA) {  // before the handlers: this process has no message sender and no edge, and takes no event
    const { mediaLoops, folderStore } = await import("./media/role.js"), box = engine(pool, {});
    return mediaLoops({ tx: (work) => box.tx(null, work), me: workerId, log, settings: cfg, store: store ?? folderStore(cfg.MEDIA_STORE_DIR) }, stop.signal);
  }
  const handlers: Record<string, Handler> = {};
  const only = (mine: (topic: string) => boolean) => Object.fromEntries(Object.entries(handlers).filter(([topic]) => mine(topic)));
  const sms = smsSender(cfg, { loopback: isLoopback(new URL(cfg.DATABASE_URL).hostname), clock, log });
  if (process.env.OUTBOX_PROBE_HANDLERS === "1") {
    const path = ["./testing", "probe-handlers"].join("/");
    Object.assign(handlers, (await import(path)).probeHandlers(cfg.PROBE_PROVIDER_URL));
  }
  Object.assign(handlers, a02Handlers(sms, cfg.AUTH_PEPPER), dramaHandlers);  // P007, VD-122, VD-104
  const edge = { purge: openPurge(cfg), store, pool: urgentPool };
  Object.assign(handlers, edgeHandlers(edge));  // VD-307
  Object.assign(handlers, captionHandlers(store, pool));  // VD-217
  if (store) Object.assign(handlers, goneHandlers(store));  // VD-109.05
  const outbox = engine(pool, only((topic) => !URGENT.includes(topic))), urgent = engine(urgentPool, only((topic) => URGENT.includes(topic)));
  every("sweep", 10_000, async () => { const n = await outbox.sweep(SWEEP); if (n === SWEEP) await pause(100); return n === SWEEP; });  // small batches with a breath between
  if (store) every("orphans", DAY_MS, async () => { log("orphans", await clearOrphans(pool, store, clock.now())); return false; });  // removed 0 while found is not: a person must look
  const desk = { pool, worker: workerId };
  every("release", Number(cfg.WORKER_POLL_MS), async () => { const rows = await releaseDue(pool, workerId); if (rows) log("released", { rows }); return rows > 0; });  // VD-115: scheduled dramas and episodes
  every("quiet", 3_600_000, async () => { const rows = await tellQuiet(pool, workerId); if (rows) log("quiet_told", { rows }); return rows > 0; });  // VD-118.07: a drama that goes on pause in three days
  // VD-401, VD-420: the shared feed lists once a minute, what they rank by every five, what people watched next once a day
  const failed = (msg: string) => (e: unknown) => { log(msg, { code: codeOf(e) }); return 0; };
  let turn = 0; let linked = "";
  every("feed", 60_000, async () => {
    if (turn++ % 5 === 0) await refreshInputs(desk, clock.now()).catch(failed("feed_inputs_error"));
    const versions = await buildFeed(desk, clock.now()).catch(failed("feed_error"));
    if (linked !== indiaDay(clock.now())) await refreshLinks(desk, clock.now()).catch(failed("feed_links_error"));
    linked = indiaDay(clock.now());
    if (versions) log("feed_built", { versions });
    return false;
  });
  const reread = rereader(outbox, log);
  every("reread", 60_000, async () => { const more = await reread(); if (more) await pause(100); return more; });  // VD-223.12: after a change of the word lists
  watchLoops(every, { pool, worker: workerId, log, clock, edge });  // VD-307, VD-502, VD-503
  liveLoops(every, { pool, worker: workerId, log }, cfg);  // VD-913: the figures of the live page
  const stopSocial = startSocial((fn) => outbox.tx("social", fn), log);  // counts, alerts and pushes (plan 07, phase 5)
  const stopSearch = startSearch(desk, log);  // search rows, their numbers and words (VD-413 to VD-419)
  // Without a store nothing of a person or a removed file is erased and no line leaves for the list outside: both wait.
  const stopSafety = startSafety(outbox, clock, { log, ...(store && { shelf: store, remove: (prefix: string) => store.remove(prefix) }) });
  await Promise.all([outbox, urgent].map((one) => one.run(stop.signal, Number(cfg.OUTBOX_POLL_MS), log)));
  await Promise.all([stopSocial(), stopSearch(), stopSafety()]);
}
const outboxDone = outboxLoop().catch((e) => { log("fatal", { error: e instanceof Error ? e.message : "error" }); process.exit(1); });
async function shutdown() {
  if (stopping) return; stopping = true; stop.abort(); log("draining", { job: current?.id ?? null });
  if (current) {
    const t = setTimeout(() => current?.abort.abort(), Number(cfg.WORKER_GRACE_MS));
    await current.done; clearTimeout(t);
  }
  await done; await outboxDone; await Promise.all(loops); await beat("stopped").catch(() => {}); await Promise.all([pool.end(), urgentPool.end()]); log("stopped"); process.exit(0);
}
process.on("SIGTERM", () => void shutdown()); process.on("SIGINT", () => void shutdown());
const done = loop().catch((e) => { log("fatal", { error: e instanceof Error ? e.message : "error" }); process.exit(1); });
