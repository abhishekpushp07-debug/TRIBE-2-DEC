// P004 H–M, P, Q/R, S, T and the D-144 backfill: the outbox engine on a clone, as app_worker, with a TestClock.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { fixtureAccount } from "./fixture/account";
import { TestClock, formatIST, fromIST } from "@tribe/policy";
import { Outbox, runBackfill, type Job } from "../src/outbox";
import { probeHandlers } from "../src/testing/probe-handlers";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const testdb = require("../../../../db/testdb.mjs");
let user: Pool, wpool: Pool, urls: { app_worker: string }, drop: () => Promise<void>;
const clock = new TestClock("2026-12-08T04:30:00Z");
const opts = { leaseMs: 30_000, batch: 30, maxAttempts: 3, backoffMs: 1000, random: () => 0 };
const ob = (id: string, at = clock) => new Outbox(wpool, at, id, probeHandlers(""), opts);
before(async () => { await testdb.ensureTemplate(); const d = await testdb.cloneDb("obx"); drop = d.drop; urls = d.urls; user = new Pool({ connectionString: d.urls.app_user, max: 2 }); wpool = new Pool({ connectionString: d.urls.app_worker, max: 6 }); });
after(async () => { await user.end(); await wpool.end(); await drop(); });
async function asActor(actor: string, fn: (q: (s: string, p?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>) => Promise<void>) {
  const c = await user.connect(); try { await c.query("begin"); await c.query("select set_config('try.actor_id',$1,true), set_config('try.session_epoch','1',true)", [actor]); await fn((s, p) => c.query(s, p)); await c.query("commit"); } finally { c.release(); }
}
/** n notes of a new actor, each with a probe.deliver (or `topic`) outbox row written in the same transaction. */
async function seed(n: number, topic = "probe.deliver", runAfter = clock.now()): Promise<{ actor: string; notes: string[] }> {
  const actor = await fixtureAccount(user, wpool); const notes: string[] = [];
  await asActor(actor, async (q) => {
    await q("insert into _spine_probe.accounts (id) values ($1)", [actor]);
    for (let i = 0; i < n; i++) { const id = String((await q("insert into _spine_probe.notes (owner_id, body) values ($1, $2) returning id", [actor, `note ${i}`])).rows[0]!.id); notes.push(id);
      await q("insert into app.outbox_events (topic, op_key, actor_id, subject_id, run_after) values ($1, $2, $3, $4, $5)", [topic, `note:${id}`, actor, id, runAfter]); }
  });
  return { actor, notes };
}
const w = (sql: string, p: unknown[] = []) => ob("reader").tx("probe.deliver", async (c) => (await c.query(sql, p)).rows);
async function drainAll(o: Outbox) { for (;;) { const js = await o.claim(); if (!js.length) return; for (const j of js) await o.process(j); } }

test("J two workers claim at the same moment (barrier, distinct transaction ids) and never share a job", async () => {
  await w("update app.outbox_events set state = 'done', leased_by = null, lease_until = null where state in ('queued', 'leased')");
  await assert.doesNotReject(seed(50));
  let arrived = 0; let release!: () => void; const gate = new Promise<void>((r) => { release = r; });
  const barrier = async () => { if (++arrived === 2) release(); await gate; };
  const [a, b] = await Promise.all([ob("w-a").claim(30, barrier), ob("w-b").claim(30, barrier)]);
  const txids = [(a[0] as Job & { txid: string }).txid, (b[0] as Job & { txid: string }).txid];
  const ids = [...a, ...b].map((j) => j.id);
  console.log(JSON.stringify({ evidence: "J", claimed: [a.length, b.length], txids, both_open_at_barrier: arrived === 2 }));
  assert.equal(arrived, 2, "harness: both claim transactions must be open together"); assert.notEqual(txids[0], txids[1]);
  assert.equal(new Set(ids).size, ids.length, "no job claimed twice"); assert.equal(ids.length, 50);  await w("update app.outbox_events set state = 'done', leased_by = null, lease_until = null where id = any($1)", [ids]);
});

test("H a job runs once; delivering the same job again adds no second effect", async () => {
  const { notes } = await seed(1); const o = ob("w-h"); await drainAll(o);
  await w("update app.outbox_events set state = 'queued' where op_key = $1", [`note:${notes[0]}`]); await drainAll(o);
  assert.equal((await w("select count(*)::int n from _spine_probe.effects where op_key = $1", [`note:${notes[0]}`]))[0]!.n, 1);
});

test("K a withdrawn subject is re-read and skipped: no effect", async () => {
  const { actor, notes } = await seed(1);
  await asActor(actor, (q) => q("update _spine_probe.notes set state = 'closed' where id = $1", [notes[0]]).then(() => {}));
  await drainAll(ob("w-k"));
  assert.equal((await w("select state from app.outbox_events where op_key = $1", [`note:${notes[0]}`]))[0]!.state, "skipped_stale");
  assert.equal((await w("select count(*)::int n from _spine_probe.effects where op_key = $1", [`note:${notes[0]}`]))[0]!.n, 0);
});

test("L/M retries back off exponentially with jitter, end in dead with the reason, and replay is audited", async () => {
  const { notes } = await seed(1, "probe.fail"); const o = ob("w-l"); const key = `note:${notes[0]}`; const gaps: number[] = [];
  for (let i = 0; i < 3; i++) { const [j] = await o.claim(); assert.ok(j, `attempt ${i + 1}`); const t0 = clock.now().getTime(); await o.process(j!);
    const r = (await w("select state, run_after, last_error from app.outbox_events where op_key = $1", [key]))[0]!; gaps.push(new Date(r.run_after as string).getTime() - t0); clock.advance(10_000); }
  const last = (await w("select id, state, last_error from app.outbox_events where op_key = $1", [key]))[0]!;
  assert.deepEqual(gaps.slice(0, 2), [500, 1000], "0.5 × 1000 ms, then 0.5 × 2000 ms (jitter pinned)"); assert.equal(last.state, "dead"); assert.match(String(last.last_error), /planned/);
  assert.equal(await o.replay(String(last.id), "ops:priya", "provider fixed"), true); assert.equal(await o.replay(String(last.id), "ops:priya", "again"), false);
  const audit = await w("select actor_kind, actor_ref, detail from app.audit_log where action = 'outbox.replay' and subject = $1", [last.id]);
  assert.deepEqual(audit.map((x) => [x.actor_kind, x.actor_ref, (x.detail as { reason: string }).reason]), [["operator", "ops:priya", "provider fixed"]]);
  assert.equal((await w("select state from app.outbox_events where id = $1", [last.id]))[0]!.state, "queued");
  await w("update app.outbox_events set state = 'done' where id = $1", [last.id]);  // keep the queue clean for later tests
});

test("R the clock decides: a job due later is not claimed until the clock reaches it; an expired lease is reclaimed", async () => {
  await drainAll(ob("w-clean"));
  const { notes } = await seed(1, "probe.deliver", new Date(clock.now().getTime() + 3_600_000));
  assert.equal((await ob("w-r").claim()).length, 0); clock.advance(3_600_000);
  const [j] = await ob("w-r").claim(); assert.equal(j?.subject_id, notes[0]);
  clock.advance(31_000); const [again] = await ob("w-r2").claim(); assert.equal(again?.id, j!.id); assert.equal(again!.attempts, 2);
  assert.equal(await ob("w-r").process(j!), "lost", "the first worker's lease is gone"); assert.equal(await ob("w-r2").process(again!), "done");
});

test("Q display in IST only; storage in UTC", () => {
  assert.equal(fromIST("2026-12-08 18:00").toISOString(), "2026-12-08T12:30:00.000Z"); assert.equal(formatIST(new Date("2026-12-08T12:30:00Z")), "2026-12-08 18:00 IST");
  const bad: string[] = [];
  const walk = (d: string): void => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) { if (f !== "testing") walk(p); } else if (/\.ts$/.test(f) && f !== "clock.ts" && /Date\.now\(\)|new Date\(\)/.test(readFileSync(p, "utf8"))) bad.push(p); } };
  for (const d of ["apps/api/src", "apps/worker/src", "packages/policy/src"]) walk(join(__dirname, "../../../..", d));
  assert.deepEqual(bad, [], "time is read only through the Clock port");
});

test("S metrics: depth, oldest age, retries and dead letters", async () => {
  await drainAll(ob("w-s")); await seed(2, "probe.deliver"); clock.advance(5_000);
  const m = await ob("w-s").metrics(); assert.equal(m.queued, 2); assert.ok(m.oldest_queued_age_s >= 5); assert.ok(m.retries >= 2); assert.ok(m.dead >= 0);
  await drainAll(ob("w-s"));
});

test("D-144 backfill: small batches as a worker job, rows re-read under lock, one audit row per batch", async () => {
  const { notes } = await seed(0); const actor = randomUUID();
  await asActor(actor, async (q) => { await q("insert into _spine_probe.accounts (id) values ($1)", [actor]); for (let i = 0; i < 250; i++) await q("insert into _spine_probe.notes (owner_id, body) values ($1, repeat('x', $2))", [actor, i % 7]); });
  void notes; await ob("w-bf").tx("backfill.notes_body_chars", (c) => c.query("update _spine_probe.notes set body_chars = 0 where owner_id <> $1 and body_chars is null", [actor]));
  const r = await runBackfill(ob("w-bf"), "backfill.notes_body_chars", 100);
  assert.deepEqual(r, { batches: 3, rows: 250 });
  assert.equal((await w("select count(*)::int n from app.audit_log where action = 'backfill.batch'"))[0]!.n, 3);
  assert.deepEqual(await runBackfill(ob("w-bf"), "backfill.notes_body_chars", 100), { batches: 0, rows: 0 });
});

// ---- process-level: crash between the remote call and the commit (P), and SIGTERM drain (T) ----
function provider(delayMs = 0) {
  const calls = new Map<string, number>(); let posts = 0;
  const s = createServer((req, res) => { let b = ""; req.on("data", (d) => (b += d)).on("end", () => setTimeout(() => {
    if (req.method === "POST") { posts++; const k = JSON.parse(b).op_key; calls.set(k, (calls.get(k) ?? 0) + 1); res.end(JSON.stringify({ ok: true })); return; }
    const k = decodeURIComponent(String(req.url).split("/status/")[1] ?? ""); if (calls.has(k)) res.end(JSON.stringify({ ok: true, reconciled: true })); else { res.statusCode = 404; res.end("{}"); } }, req.method === "POST" ? delayMs : 0)); });
  return new Promise<{ url: string; posts: () => number; close: () => void }>((ok) => s.listen(0, "127.0.0.1", () => ok({ url: `http://127.0.0.1:${(s.address() as { port: number }).port}`, posts: () => posts, close: () => s.close() })));
}
function worker(env: Record<string, string>) {
  const p = spawn(process.execPath, [join(__dirname, "../src/main.js")], { env: { ...process.env, DATABASE_URL: urls.app_worker, OUTBOX_PROBE_HANDLERS: "1", OUTBOX_POLL_MS: "50", WORKER_POLL_MS: "200", ...env }, stdio: ["ignore", "pipe", "pipe"] });
  let out = ""; p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (out += d));
  return { p, exited: new Promise<number>((ok) => p.on("exit", (c) => ok(c ?? -1))), out: () => out };
}
const until = async (f: () => Promise<boolean>, ms = 10_000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await f()) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };

test("P crash after the remote call: on restart the worker reconciles with the provider and the effect happens once", async () => {
  await drainAll(ob("w-clean")); const prov = await provider();
  const real = new TestClock(new Date()); clock.set(real.now());  // the worker processes use the system clock
  const { notes } = await seed(1); const key = `note:${notes[0]}`;
  const w1 = worker({ PROBE_PROVIDER_URL: prov.url, WORKER_CRASH_AFTER_REMOTE: "1", OUTBOX_LEASE_MS: "800" });
  assert.equal(await w1.exited, 86, "crashed at the planned point"); assert.equal(prov.posts(), 1);
  const w2 = worker({ PROBE_PROVIDER_URL: prov.url, OUTBOX_LEASE_MS: "800" });
  assert.ok(await until(async () => (await w("select state from app.outbox_events where op_key = $1", [key]))[0]!.state === "done"));
  w2.p.kill("SIGTERM"); await w2.exited; prov.close();
  const job = (await w("select attempts from app.outbox_events where op_key = $1", [key]))[0]!;
  assert.equal(prov.posts(), 1, "no second remote call"); assert.equal(job.attempts, 2);
  assert.equal((await w("select count(*)::int n from _spine_probe.effects where op_key = $1", [key]))[0]!.n, 1);
});

test("T SIGTERM drain: the job in hand finishes, the rest of the claimed batch is handed back, exit 0", async () => {
  await drainAll(ob("w-clean")); const prov = await provider(1500);
  const { notes } = await seed(5);
  const wk = worker({ PROBE_PROVIDER_URL: prov.url, OUTBOX_BATCH: "5" });
  assert.ok(await until(async () => (await w("select count(*)::int n from app.outbox_events where state = 'leased' and op_key = any($1)", [notes.map((n) => `note:${n}`)]))[0]!.n === 5));
  await new Promise((r) => setTimeout(r, 300)); wk.p.kill("SIGTERM");
  assert.equal(await wk.exited, 0); prov.close();
  const states = await w("select state, count(*)::int n from app.outbox_events where op_key = any($1) group by 1 order by 1", [notes.map((n) => `note:${n}`)]);
  assert.deepEqual(states, [{ state: "done", n: 1 }, { state: "queued", n: 4 }]);
  assert.match(wk.out(), /outbox_released/);
});

test("D-146 expired idempotency keys are swept in audited batches; unexpired keys are untouchable by the worker", async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const sweep = (require("../src/outbox") as Record<string, unknown>).sweepExpiredKeys as ((o: Outbox, batch: number) => Promise<{ batches: number; rows: number }>) | undefined;
  assert.equal(typeof sweep, "function", "sweepExpiredKeys is exported");
  const actor = await fixtureAccount(user, wpool); const h = "a".repeat(64);
  await asActor(actor, async (q) => {
    for (let i = 0; i < 3; i++) await q("insert into app.idempotency_keys (actor_id, operation, key, request_hash, expires_at) values ($1, 'probe.note', $2, $3, now() - interval '1 day')", [actor, `old-key-${i}xx`, h]);
    await q("insert into app.idempotency_keys (actor_id, operation, key, request_hash, expires_at) values ($1, 'probe.note', 'fresh-key-1', $2, now() + interval '1 day')", [actor, h]);
  });
  const fresh = await w("delete from app.idempotency_keys where key = 'fresh-key-1' returning id"); assert.equal(fresh.length, 0, "the worker cannot delete a live key");
  // The SQL fixtures expire by database time. This case must run independently.
  const stamp = await user.query<{ at: Date }>("select now() as at");
  const r = await sweep!(ob("sweeper", new TestClock(stamp.rows[0]!.at)), 2); assert.ok(r.rows >= 3 && r.batches >= 2, JSON.stringify(r));
  const left = await w("select count(*)::int n from app.idempotency_keys where actor_id = $1", [actor]); assert.equal(left[0]!.n, 0, "the worker sees no expired keys of this actor any more");
  await asActor(actor, async (q) => { assert.equal((await q("select key from app.idempotency_keys")).rows.map((x) => x.key).join(), "fresh-key-1"); });
  const audit = await w("select count(*)::int n from app.audit_log where action = 'idempotency.sweep'"); assert.ok(Number(audit[0]!.n) >= 2, "one audit row per batch");
});

// ---- P005 E (REQ-1404): fault injection with the shared fixtures ----
// eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-explicit-any
const faults = ((): any => { try { return require("@tribe/fixtures"); } catch { return {}; } })();

test("E provider timeout: a hanging provider fails the attempt within the remote timeout, no effect; the next attempt after recovery completes once", async () => {
  assert.equal(typeof faults.hangingServer, "function", "hangingServer is exported from @tribe/fixtures"); assert.equal(typeof faults.providerDouble, "function", "providerDouble is exported");
  await drainAll(ob("w-clean-e1")); const hang = await faults.hangingServer();
  const { notes } = await seed(1); const key = `note:${notes[0]}`;
  const o = new Outbox(wpool, clock, "w-timeout", probeHandlers(hang.url), { ...opts, remoteTimeoutMs: 300 } as typeof opts);
  const [j] = await o.claim(); const t0 = performance.now(); const r = await o.process(j!); const took = performance.now() - t0;
  assert.equal(r, "retry"); assert.ok(took < 2000, `gave up after ${Math.round(took)} ms, not the lease`); assert.equal(hang.hits(), 1);
  const row = (await w("select state, last_error from app.outbox_events where op_key = $1", [key]))[0]!; assert.equal(row.state, "queued"); assert.match(String(row.last_error), /timeout/);
  assert.equal((await w("select count(*)::int n from _spine_probe.effects where op_key = $1", [key]))[0]!.n, 0);
  await hang.close(); const prov = await faults.providerDouble(); clock.advance(60_000);
  const o2 = new Outbox(wpool, clock, "w-timeout-2", probeHandlers(prov.url), { ...opts, remoteTimeoutMs: 300 } as typeof opts);
  await drainAll(o2); await prov.close();
  assert.equal((await w("select state from app.outbox_events where op_key = $1", [key]))[0]!.state, "done");
  assert.equal((await w("select count(*)::int n from _spine_probe.effects where op_key = $1", [key]))[0]!.n, 1);
});

test("E worker killed mid-job (SIGKILL during the remote call): the next worker reconciles after the lease; one remote effect, one consumer effect", async () => {
  assert.equal(typeof faults.providerDouble, "function", "providerDouble is exported");
  await drainAll(ob("w-clean-e2")); clock.set(new Date());
  const prov = await faults.providerDouble({ delayMs: 1500 }); const { notes } = await seed(1); const key = `note:${notes[0]}`;
  const w1 = worker({ PROBE_PROVIDER_URL: prov.url, OUTBOX_LEASE_MS: "800" });
  assert.ok(await until(async () => prov.started() === 1, 10_000), "the remote call started"); w1.p.kill("SIGKILL"); assert.equal(await w1.exited, -1);
  assert.ok(await until(async () => prov.posts() === 1, 5000), "the provider finished its side anyway");
  const w2 = worker({ PROBE_PROVIDER_URL: prov.url, OUTBOX_LEASE_MS: "800" });
  assert.ok(await until(async () => (await w("select state from app.outbox_events where op_key = $1", [key]))[0]!.state === "done"));
  w2.p.kill("SIGTERM"); await w2.exited; await prov.close();
  assert.equal(prov.started(), 1, "no second remote call: reconciled"); assert.equal((await w("select count(*)::int n from _spine_probe.effects where op_key = $1", [key]))[0]!.n, 1);
});
