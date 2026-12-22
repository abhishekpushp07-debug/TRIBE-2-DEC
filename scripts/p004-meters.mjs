// P004 meters Q-1301..Q-1304, measured in the pod on a disposable clone. Prints one JSON line per meter.
//   node scripts/p004-meters.mjs
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { cloneDb, ensureTemplate } from "../db/testdb.mjs";
import { cpuQuota } from "./cpu-quota.mjs";
const req = createRequire(import.meta.url);
const { runCommand, enqueue, intake } = req("../apps/api/dist/src/commands.js");
const { signProbe, verifyProbe } = req("../apps/api/dist/test/harness.js");
const { resolveContext } = req("../apps/api/dist/src/db.js");
const { Outbox } = req("../apps/worker/dist/src/outbox.js");
const { probeHandlers } = req("../apps/worker/dist/src/testing/probe-handlers.js");
const { systemClock: clock } = req("@tribe/policy");

await ensureTemplate(); const d = await cloneDb("meters");
const user = new pg.Pool({ connectionString: d.urls.app_user, max: 20 }); const wp = new pg.Pool({ connectionString: d.urls.app_worker, max: 10 });
// REQ-1420 (V-35): every meter line carries the CPU quota it was measured under.
const QUOTA = cpuQuota().label;
const out = (o) => console.log(JSON.stringify({ ...o, cpu_quota: QUOTA }));
const ob = (id) => new Outbox(wp, clock, id, probeHandlers(""), { leaseMs: 30000, batch: 50, maxAttempts: 5, backoffMs: 500 });
const w = (sql, p = []) => ob("meter").tx("probe.deliver", async (c) => (await c.query(sql, p)).rows);
async function actor() {
  const id = randomUUID(); const c = await user.connect();
  await c.query("begin"); await c.query("select set_config('try.actor_id',$1,true), set_config('try.session_epoch','1',true)", [id]);
  await c.query("insert into app.session_epochs (actor_id) values ($1)", [id]); await c.query("insert into _spine_probe.accounts (id) values ($1)", [id]); await c.query("commit"); c.release();
  return resolveContext({ actorId: id, sessionEpoch: 1 });
}
const effect = (ctx, body) => async (c) => { const id = (await c.query("insert into _spine_probe.notes (owner_id, body) values ($1, $2) returning id", [ctx.actorId, body])).rows[0].id; await enqueue(c, clock, { topic: "probe.deliver", opKey: `note:${id}`, actorId: ctx.actorId, subjectId: id }); return { status: 201, ref: { noteId: id } }; };
const run = (ctx, key, body) => runCommand(user, clock, ctx, "probe.note.create", key, { body }, 24, effect(ctx, body), (r) => r);
async function drain() { const o = ob("meter-drain"); for (;;) { const js = await o.claim(); if (!js.length) return; for (const j of js) await o.process(j); } }
const count = async (ctx) => Number((await w("select count(*) n from _spine_probe.notes where owner_id = $1", [ctx.actorId]))[0].n);

try {
  // Q-1301: 500 trials each of retry (same key, sequential), concurrent duplicate (same key, parallel pair), double delivery.
  const A = await actor(), B = await actor();
  for (let i = 0; i < 500; i++) { const k = `retry-${i}-${randomUUID()}`; await run(A, k, `r${i}`); await run(A, k, `r${i}`); }
  for (let i = 0; i < 500; i++) { const k = `race-${i}-${randomUUID()}`; await Promise.all([run(B, k, `c${i}`), run(B, k, `c${i}`)]); }
  await drain();
  await w("update app.outbox_events set state = 'queued', leased_by = null, lease_until = null where actor_id = $1", [A.actorId]); await drain();  // deliver every job a second time
  const effects = Number((await w("select count(*) n from _spine_probe.effects"))[0].n); const notesA = await count(A), notesB = await count(B);
  out({ meter: "Q-1301", retry_trials: 500, concurrent_trials: 500, double_delivery_trials: 500, notes_retry: notesA, notes_concurrent: notesB, effects, duplicate_effects: (notesA - 500) + (notesB - 500) + (effects - 1000) });

  // Q-1304: 200 planted events: 100 forged signatures, 100 digest mismatches of accepted ids; then drain the apply jobs.
  const secret = "test-double-secret"; let forgedAccepted = 0;
  for (let i = 0; i < 100; i++) { const raw = Buffer.from(JSON.stringify({ event_id: `f${i}`, merchant: "m" })); if (verifyProbe(secret, signProbe("wrong-secret", Math.floor(Date.now() / 1000), raw), raw, clock.now())) forgedAccepted++; }
  const results = {};
  for (let i = 0; i < 100; i++) { const ok = Buffer.from(JSON.stringify({ event_id: `e${i}`, merchant: "m", n: 1 })); await intake(user, clock, "probe", "m", `e${i}`, ok, {});
    const r = await intake(user, clock, "probe", "m", `e${i}`, Buffer.from(JSON.stringify({ event_id: `e${i}`, merchant: "m", n: 2 })), {}); results[r] = (results[r] ?? 0) + 1; }
  await drain();
  const applied = (await w("select state, count(*)::int n from app.provider_inbox group by 1 order by 1")).reduce((m, r) => ({ ...m, [r.state]: r.n }), {});
  out({ meter: "Q-1304", forged_signatures: 100, forged_accepted: forgedAccepted, digest_mismatches: 100, mismatch_results: results, inbox_states: applied, planted_applied: forgedAccepted + (applied.review_applied ?? 0) });

  // Q-1302: 10,000 probe jobs, two worker processes.
  const C = await actor();
  await (async () => { const c = await user.connect(); await c.query("begin"); await c.query("select set_config('try.actor_id',$1,true), set_config('try.session_epoch','1',true)", [C.actorId]);
    await c.query("with n as (insert into _spine_probe.notes (owner_id, body) select $1, 'bulk ' || g from generate_series(1, 10000) g returning id) insert into app.outbox_events (topic, op_key, actor_id, subject_id) select 'probe.deliver', 'note:' || id, $1, id from n", [C.actorId]);
    await c.query("commit"); c.release(); })();
  const env = { ...process.env, DATABASE_URL: d.urls.app_worker, OUTBOX_PROBE_HANDLERS: "1", OUTBOX_POLL_MS: "20", OUTBOX_BATCH: "50" };
  const t0 = performance.now();
  const workers = [1, 2].map((i) => spawn(process.execPath, ["apps/worker/dist/src/main.js"], { env: { ...env, WORKER_ID: `meter-w${i}` }, stdio: "ignore" }));
  let left = 1, lockWaitMax = 0, samples = 0; while (left) { await new Promise((r) => setTimeout(r, 200)); left = Number((await w("select count(*) n from app.outbox_events where actor_id = $1 and state <> 'done'", [C.actorId]))[0].n);
    lockWaitMax = Math.max(lockWaitMax, Number((await w("select count(*) n from pg_stat_activity where usename = 'app_worker' and wait_event_type = 'Lock'"))[0].n)); samples++; }
  const secs = (performance.now() - t0) / 1000;
  const per = await w("select leased_by is null as x, count(*)::int n from app.outbox_events where actor_id = $1 group by 1", [C.actorId]);
  const eff = Number((await w("select count(*) n from _spine_probe.effects e join app.outbox_events o on o.op_key = e.op_key where o.actor_id = $1", [C.actorId]))[0].n);
  out({ meter: "Q-1302", jobs: 10000, workers: 2, seconds: Math.round(secs * 100) / 100, jobs_per_s: Math.round(10000 / secs), effects: eff, states: per, lock_wait_samples: samples, max_backends_waiting_on_locks: lockWaitMax, cpus: (await import("node:os")).cpus().length });

  // Q-1303: 200 samples, idle queue, the same two workers polling every 20 ms: commit → consumer start (effect insert).
  const D = await actor();
  for (let i = 0; i < 200; i++) { await run(D, `lat-${i}-${randomUUID()}`, `l${i}`); await new Promise((r) => setTimeout(r, 25)); }
  let pend = 1; while (pend) { await new Promise((r) => setTimeout(r, 100)); pend = Number((await w("select count(*) n from app.outbox_events where actor_id = $1 and state <> 'done'", [D.actorId]))[0].n); }
  const lat = (await w("select extract(epoch from (e.created_at - o.created_at)) s from app.outbox_events o join _spine_probe.effects e on e.op_key = o.op_key where o.actor_id = $1 order by 1", [D.actorId])).map((r) => Number(r.s));
  const q = (p) => lat[Math.min(lat.length - 1, Math.ceil(p / 100 * lat.length) - 1)];
  out({ meter: "Q-1303", samples: lat.length, p50_s: Math.round(q(50) * 1000) / 1000, p95_s: Math.round(q(95) * 1000) / 1000, max_s: Math.round(q(100) * 1000) / 1000, note: "commit time = outbox created_at (transaction start); consumer start = effect insert inside the consumer transaction" });
  for (const p of workers) p.kill("SIGTERM");
  await Promise.all(workers.map((p) => new Promise((r) => p.on("exit", r))));
} finally { await user.end(); await wp.end(); await d.drop(); }
