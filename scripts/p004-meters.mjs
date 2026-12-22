// P004 meters Q-1301..Q-1303, measured on a disposable clone. Prints one JSON line per meter. Q-1304 is db/test/inbox-flow.test.mjs.
//   node scripts/p004-meters.mjs
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { randomBytes, randomUUID } from "node:crypto";
import pg from "pg";
import { cloneDb, ensureTemplate } from "../db/testdb.mjs";
import { cpuQuota } from "./cpu-quota.mjs";
const req = createRequire(import.meta.url);
const { command, enqueue } = req("../apps/api/dist/src/commands.js");
const { closeDb, db, resolveContext, withActor } = req("../apps/api/dist/src/db.js");
const { a02Handlers } = req("../apps/worker/dist/src/a02.js");
const { Outbox } = req("../apps/worker/dist/src/outbox.js");
const { probeHandlers } = req("../apps/worker/dist/src/testing/probe-handlers.js");
const { systemClock: clock } = req("@tribe/policy");

await ensureTemplate(); const d = await cloneDb("meters");
const user = db(d.urls.app_user); const wp = new pg.Pool({ connectionString: d.urls.app_worker, max: 10 });
// REQ-1420 (V-35): every meter line carries the CPU quota it was measured under.
const QUOTA = cpuQuota().label;
const out = (o) => console.log(JSON.stringify({ ...o, cpu_quota: QUOTA }));
const ob = (id) => new Outbox(wp, clock, id, { ...a02Handlers(), ...probeHandlers("") }, { leaseMs: 30000, batch: 50, maxAttempts: 5, backoffMs: 500 });
const w = (sql, p = []) => ob("meter").tx("probe.deliver", async (c) => (await c.query(sql, p)).rows);
async function actor() {
  const actorId = (await user.query("select account_id from app.sign_in('https://issuer.test',$1,null,$2,false,3600)", [randomUUID(), randomBytes(32)])).rows[0].account_id;
  const ctx = resolveContext({ actorId, sessionEpoch: 1 });
  await withActor(user, ctx, (c) => c.query("insert into _spine_probe.accounts (id) values ($1)", [actorId]));
  return ctx;
}
const run = (ctx, key, body) => command(ctx, { operation: "probe.note.create", key, body: { body } }, {
  effect: async (c) => { const id = (await c.query("insert into _spine_probe.notes (owner_id, body) values ($1, $2) returning id", [ctx.actorId, body])).rows[0].id; await enqueue(c, { topic: "probe.deliver", opKey: `note:${id}`, actorId: ctx.actorId, subjectId: id }); return { status: 201, ref: { id } }; },
  render: async (_c, ref) => ref,
});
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
} finally { await closeDb(); await wp.end(); await d.drop(); }
