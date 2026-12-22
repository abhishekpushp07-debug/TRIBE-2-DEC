// P004 C–G, I (API side), N, O, the D-144 epoch function and the D-143 limiter, through the real HTTP API on a clone.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { type Client, Pool } from "pg";
import { SlidingLimiter, TestClock } from "@tribe/policy";
import { signProbe, startApi as api, type Api } from "./harness";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const testdb = require("../../../../db/testdb.mjs");
// TEST-DOUBLE(provider=payments-webhook, paid=yes)
const SECRET = "test-double-signing-secret-not-a-provider-key";
let a: Api; let worker: Pool; let admin: Client; let drop: () => Promise<void>;
before(async () => {
  await testdb.ensureTemplate(); const d = await testdb.cloneDb("cmd"); drop = d.drop;
  process.env.DATABASE_URL = d.urls.app_user; worker = new Pool({ connectionString: d.urls.app_worker, max: 2 });
  admin = await testdb.adminClient(d.name);  // no login may read the event ledger (0014)
  a = await api({ IDEMPOTENCY_TTL_HOURS: "5", PROBE_WEBHOOK_SECRET: SECRET, PROBE_MERCHANT: "m-1" });
});
after(async () => { await a.stop(); await worker.end(); await admin.end(); await drop(); });
async function asWorker<T = Record<string, unknown>>(sql: string, p: unknown[] = [], kind = ""): Promise<T[]> {
  const c = await worker.connect();
  try { await c.query("begin"); await c.query("select set_config('try.worker_id','test-reader',true), set_config('try.job_kind',$1,true)", [kind]); const r = await c.query(sql, p); await c.query("commit"); return r.rows; } finally { c.release(); }
}
async function newActor() { const r = await fetch(`${a.url}/api/_probe/actors`, { method: "POST" }); assert.equal(r.status, 201); return (await r.json() as { actorId: string }).actorId; }
const cmd = (actor: string, key: string, body: unknown, extra: Record<string, string> = {}) => fetch(`${a.url}/api/_probe/commands/notes`, { method: "POST", headers: { "content-type": "application/json", "x-probe-actor": actor, "idempotency-key": key, ...extra }, body: JSON.stringify(body) });
const notesOf = async (actor: string) => Number((await asWorker<{ n: string }>("select count(*) n from _spine_probe.notes where owner_id = $1", [actor], "probe.deliver"))[0]!.n);
const outboxOf = async (actor: string) => Number((await asWorker<{ n: string }>("select count(*) n from app.outbox_events where actor_id = $1 and topic = 'probe.deliver'", [actor]))[0]!.n);

test("C same key + same body: one effect, one outbox row, the stored outcome replayed (signed link re-derived, not stored)", async () => {
  const A = await newActor(); const key = `k-${randomUUID()}`;
  const r1 = await cmd(A, key, { body: "hello" }); const b1 = await r1.json() as { noteId: string; link: string };
  await new Promise((r) => setTimeout(r, 1100));
  const r2 = await cmd(A, key, { body: "hello" }); const b2 = await r2.json() as { noteId: string; link: string };
  assert.equal(r1.status, 201); assert.equal(r2.status, 201); assert.equal(r2.headers.get("idempotent-replayed"), "true");
  assert.equal(b2.noteId, b1.noteId); assert.notEqual(b2.link, b1.link, "short-lived link derived fresh");
  assert.equal(await notesOf(A), 1); assert.equal(await outboxOf(A), 1);
  const stored = await asWorker<{ n: string }>("select count(*) n from app.outbox_events where payload::text like '%sig=%'"); assert.equal(stored[0]!.n, "0");
});

test("D same key + different body: 409 IDEMPOTENCY_CONFLICT, no second effect", async () => {
  const A = await newActor(); const key = `k-${randomUUID()}`;
  assert.equal((await cmd(A, key, { body: "one" })).status, 201);
  const r = await cmd(A, key, { body: "two" }); assert.equal(r.status, 409); assert.equal((await r.json() as { code: string }).code, "IDEMPOTENCY_CONFLICT");
  assert.equal(await notesOf(A), 1);
});

test("E concurrent duplicates overlap (barrier proven by timings and transaction ids) and produce one effect", async () => {
  const A = await newActor(); const key = `k-${randomUUID()}`;
  const [r1, r2] = await Promise.all([cmd(A, key, { body: "race" }, { "x-probe-hold-ms": "800" }), new Promise<Response>((ok) => setTimeout(() => ok(cmd(A, key, { body: "race" }, { "x-probe-hold-ms": "800" })), 150))]);
  const first = r1.headers.get("idempotent-replayed") === "false" ? r1 : r2, second = first === r1 ? r2 : r1;
  const overlap = Number(second.headers.get("x-probe-started")) < Number(first.headers.get("x-probe-committed"));
  console.log(JSON.stringify({ evidence: "E", first: { txid: first.headers.get("x-probe-txid"), started: first.headers.get("x-probe-started"), committed: first.headers.get("x-probe-committed") }, second: { started: second.headers.get("x-probe-started"), replayed: second.headers.get("idempotent-replayed") }, overlap }));
  assert.ok(overlap, "harness: the two requests did not overlap, so this run proves nothing");
  assert.equal(second.headers.get("idempotent-replayed"), "true"); assert.equal(await notesOf(A), 1); assert.equal(await outboxOf(A), 1);
});

test("F keys are scoped by actor: B reusing A's key runs B's own command and never sees A's outcome", async () => {
  const A = await newActor(), B = await newActor(); const key = `k-${randomUUID()}`;
  const ra = await (await cmd(A, key, { body: "same" })).json() as { noteId: string };
  const rb = await cmd(B, key, { body: "same" }); const bb = await rb.json() as { noteId: string };
  assert.equal(rb.status, 201); assert.equal(rb.headers.get("idempotent-replayed"), "false"); assert.notEqual(bb.noteId, ra.noteId);
  assert.equal(await notesOf(A), 1); assert.equal(await notesOf(B), 1);
});

test("I a failure after the effect and the outbox write rolls back both", async () => {
  const A = await newActor();
  assert.equal((await cmd(A, `k-${randomUUID()}`, { body: "x" }, { "x-probe-fail-after-effect": "1" })).status, 500);
  assert.equal(await notesOf(A), 0); assert.equal(await outboxOf(A), 0);
});

test("G response_ref refuses secret-like keys (CHECK), so a stored outcome can never hold a link or token", async () => {
  const A = await newActor(); const c = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 }); const k = await c.connect();
  try {
    await k.query("begin"); await k.query("select set_config('try.actor_id',$1,true), set_config('try.session_epoch','1',true)", [A]);
    await assert.rejects(k.query("insert into app.idempotency_keys (actor_id, operation, key, request_hash, expires_at, response_ref) values ($1, 'x.y', 'abcdefgh1', repeat('a', 64), now(), '{\"signed_url\":\"https://x\"}')", [A]), /check constraint/);
    await k.query("rollback");
  } finally { k.release(); await c.end(); }
});

const hook = (body: unknown, sig?: string, t = Math.floor(Date.now() / 1000)) => { const raw = JSON.stringify(body); return fetch(`${a.url}/api/_probe/webhooks/probe`, { method: "POST", headers: { "content-type": "application/json", "x-probe-signature": sig ?? signProbe(SECRET, t, raw) }, body: raw }); };
test("N/O provider inbox: signature over the raw body; duplicate is a no-op; same id with different bytes goes to review", async () => {
  const id = `evt_${randomUUID()}`; const ev = { event_id: id, merchant: "m-1", amount_paise: 50000 };
  assert.equal(((await (await hook(ev)).json()) as { result: string }).result, "accepted");
  assert.equal(((await (await hook(ev)).json()) as { result: string }).result, "duplicate");
  assert.equal(((await (await hook({ ...ev, amount_paise: 1 })).json()) as { result: string }).result, "review");
  assert.equal((await hook(ev, "t=1,v1=" + "0".repeat(64))).status, 401, "bad signature");
  assert.equal((await hook({ ...ev, event_id: `evt_${randomUUID()}` }, undefined, Math.floor(Date.now() / 1000) - 3600)).status, 401, "stale timestamp");
  assert.equal((await hook({ ...ev, event_id: `evt_${randomUUID()}`, merchant: "someone-else" })).status, 401, "wrong merchant");
  const raw = JSON.stringify(ev).replace(":", ": "); // same JSON meaning, different bytes: the signature is over the bytes
  assert.equal((await fetch(`${a.url}/api/_probe/webhooks/probe`, { method: "POST", headers: { "content-type": "application/json", "x-probe-signature": signProbe(SECRET, Math.floor(Date.now() / 1000), JSON.stringify(ev)) }, body: raw })).status, 401);
  const rows = (await admin.query<{ state: string }>("select state from app.provider_inbox where event_id = $1 order by state", [id])).rows;
  assert.deepEqual(rows.map((r) => r.state), ["applied", "review"]);
  assert.equal((await asWorker<{ n: string }>("select count(*) n from app.outbox_events where op_key = $1", [`inbox:probe:m-1:${id}`]))[0]!.n, "1");
});

test("D-144 log out everywhere: the old epoch is denied at once, another actor's epoch cannot be moved, an audit row is written", async () => {
  const A = await newActor(), B = await newActor();
  assert.equal((await fetch(`${a.url}/api/_probe/logout-everywhere`, { method: "POST", headers: { "content-type": "application/json", "x-probe-actor": A }, body: JSON.stringify({ actorId: B }) })).status, 403);
  const r = await fetch(`${a.url}/api/_probe/logout-everywhere`, { method: "POST", headers: { "content-type": "application/json", "x-probe-actor": A }, body: "{}" });
  assert.equal(r.status, 200); assert.equal((await r.json() as { epoch: number }).epoch, 2);
  assert.equal((await cmd(A, `k-${randomUUID()}`, { body: "after logout" })).status, 401);
  assert.equal((await cmd(A, `k-${randomUUID()}`, { body: "new session" }, { "x-probe-epoch": "2" })).status, 201);
  assert.equal((await cmd(B, `k-${randomUUID()}`, { body: "B unaffected" })).status, 201);
  assert.equal((await asWorker<{ n: string }>("select count(*) n from app.audit_log where action = 'session.logout_everywhere' and actor_ref = $1", [A]))[0]!.n, "1");
});

test("D-143 limiter: a boundary-straddling burst never puts more than the limit in any rolling 60 s window (Q-1305)", () => {
  const clock = new TestClock("2026-12-08T00:00:00Z"); const lim = new SlidingLimiter(300, 60_000, 100, clock); const ok: number[] = [];
  clock.advance(59_000); for (let i = 0; i < 400; i++) if (!lim.hit("a")) ok.push(clock.now().getTime());   // burst just before an edge
  clock.advance(1_500); for (let i = 0; i < 400; i++) if (!lim.hit("a")) ok.push(clock.now().getTime());   // and just after it
  for (let s = 0; s < 240; s++) { clock.advance(500); for (let i = 0; i < 5; i++) if (!lim.hit("a")) ok.push(clock.now().getTime()); }
  let worst = 0; for (const t of ok) worst = Math.max(worst, ok.filter((x) => x > t - 60_000 && x <= t).length);
  console.log(JSON.stringify({ evidence: "Q-1305", accepted: ok.length, max_in_any_rolling_60s: worst }));
  assert.ok(worst <= 300, String(worst));
});

test("W limiter: a request refused by one limit uses no slot of the other; health is not limited", () => {
  const clock = new TestClock("2026-12-08T00:00:00Z"); const ip = new SlidingLimiter(12, 60_000, 10, clock), act = new SlidingLimiter(5, 60_000, 10, clock);
  const send = (who: string) => { const w = ip.peek("ip") || act.peek(who); if (w) return false; ip.hit("ip"); act.hit(who); return true; };
  const a = Array.from({ length: 10 }, () => send("A")).filter(Boolean).length, b = Array.from({ length: 10 }, () => send("B")).filter(Boolean).length;
  assert.deepEqual([a, b], [5, 5]);
});

test("W webhook: a signed event with a bad id is 400 (not retryable); a repeated mismatch adds one review row only", async () => {
  assert.equal((await hook({ event_id: "", merchant: "m-1" })).status, 400);
  assert.equal((await hook({ event_id: "x".repeat(129), merchant: "m-1" })).status, 400);
  const id = `evt_${randomUUID()}`; await hook({ event_id: id, merchant: "m-1", n: 1 });
  for (let i = 0; i < 3; i++) await hook({ event_id: id, merchant: "m-1", n: 2 });
  assert.equal((await admin.query<{ n: string }>("select count(*) n from app.provider_inbox where event_id = $1 and state = 'review'", [id])).rows[0]!.n, "1");
});

test("W command expiry uses one database day on first use and concurrent renewal", async (t) => {
  const { resolveContext, withActor } = await import("../src/db");
  const actorId = await newActor();
  const key = "k-expiry-1";
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  t.after(() => pool.end());
  const ctx = resolveContext({ actorId, sessionEpoch: 1 });
  const lifetime = (key: string) => withActor(pool, ctx, async (c) => {
    const result = await c.query(`select created_at::text as started,
      expires_at = created_at + interval '24 hours' as exact,
      created_at <= now() and expires_at > now() as live
      from app.idempotency_keys where operation = 'probe.note.create' and key = $1`, [key]);
    assert.equal(result.rowCount, 1);
    const row = result.rows[0];
    assert.equal(row.exact, true, "exactly 24 hours from database creation time");
    assert.equal(row.live, true);
    return row.started as string;
  });
  const first = await cmd(actorId, key, { body: "one" });
  assert.equal(first.status, 201);
  const start = await lifetime(key);
  const retry = await cmd(actorId, key, { body: "one" });
  assert.equal(retry.headers.get("idempotent-replayed"), "true");
  assert.equal(await lifetime(key), start, "replay does not extend the key");
  // A receipt never moves its own window (0011), so the expired one is written expired.
  const old = "k-expiry-2";
  await withActor(pool, ctx, (c) => c.query(`insert into app.idempotency_keys (actor_id, operation, key, request_hash, created_at, expires_at)
    values ($1, 'probe.note.create', $2, repeat('a', 64), now() - interval '25 hours', now() - interval '1 hour')`, [actorId, old]));
  const pair = await Promise.all([cmd(actorId, old, { body: "two" }), cmd(actorId, old, { body: "two" })]);
  assert.deepEqual(pair.map((r) => r.status), [201, 201]);
  assert.deepEqual(pair.map((r) => r.headers.get("idempotent-replayed")).sort(), ["false", "true"]);
  const ids = await Promise.all([first, ...pair].map(async (r) => ((await r.json()) as { noteId: string }).noteId));
  assert.notEqual(ids[1], ids[0]);
  assert.equal(ids[1], ids[2]);
  await lifetime(old);
  assert.equal(await notesOf(actorId), 2);
  assert.equal((await cmd(actorId, old, { body: "one" })).status, 409);
});
