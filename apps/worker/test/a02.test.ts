// P007 P–Q: the A02 outbox consumers re-read current rows before acting, carry the deterministic op key, and a double
// delivery has one effect. Recovery state changes append who, why and the previous state.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { Pool } from "pg";
import { TestClock } from "@tribe/policy";
import { Outbox, type Job } from "../src/outbox";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const testdb = require("../../../../db/testdb.mjs");
type Handlers = Record<string, import("../src/outbox").Handler>;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const a02Handlers: () => Handlers = (() => { try { return require(["..", "src", "a02"].join("/")).a02Handlers; } catch { return () => ({}); } })();
let user: Pool, wpool: Pool, drop: () => Promise<void>;
const clock = new TestClock("2026-12-08T04:30:00Z");
const opts = { leaseMs: 30_000, batch: 30, maxAttempts: 3, backoffMs: 1000, random: () => 0 };
before(async () => { await testdb.ensureTemplate(); const d = await testdb.cloneDb("a02w"); drop = d.drop;
  user = new Pool({ connectionString: d.urls.app_user, max: 2 }); wpool = new Pool({ connectionString: d.urls.app_worker, max: 4 }); });
after(async () => { await user.end(); await wpool.end(); await drop(); });
const ob = (id: string) => new Outbox(wpool, clock, id, a02Handlers(), opts);
const signIn = async (sub: string) => (await user.query("select * from app.sign_in('https://issuer.test',$1,null,$2,false,3600)", [sub, createHash("sha256").update(randomBytes(16)).digest()])).rows[0];
async function audits(action: string, subject: string) {
  return ob("reader").tx(action, async (c) => (await c.query("select actor_kind, detail from app.audit_log where action = $1 and subject = $2", [action, subject])).rows);
}
async function drain(o: Outbox) { for (let i = 0; i < 10; i++) { const jobs = await o.claim(); if (!jobs.length) return; for (const j of jobs) await o.process(j); } }

test("P account.created: the consumer writes one audit effect, and a second delivery of the same job adds nothing", async () => {
  const a = await signIn(`sub-${randomBytes(4).toString("hex")}`); const o = ob("w-a02");
  const jobs = await o.claim(); const job = jobs.find((j) => j.topic === "account.created" && j.subject_id === a.account_id) as Job;
  assert.ok(job, "account.created was queued with the account"); assert.equal(job.op_key, `account.created:${a.account_id}`);
  assert.equal(await o.process(job), "done");
  await o.tx("account.created", async (c) => { await a02Handlers()["account.created"]!.apply(c, job, null); });  // the double delivery
  const rows = await audits("account.created", a.account_id); assert.equal(rows.length, 1); assert.equal(rows[0]!.actor_kind, "worker");
  assert.equal((rows[0]!.detail as { op_key: string }).op_key, job.op_key);
  await drain(o);
});

test("P recovery.opened: re-read first; a request no longer awaiting proof is skipped_stale with no effect", async () => {
  const a = await signIn(`sub-${randomBytes(4).toString("hex")}`); await drain(ob("w-pre"));
  const c = await user.connect();
  try { await c.query("begin"); await c.query("select set_config('try.actor_id',$1,true), set_config('try.session_epoch','1',true)", [a.account_id]);
    await c.query("insert into app.recovery_requests (account_id, email, state, reason_code) values ($1, 'old@campus.test', 'proof_needed', 'PROOF_NEEDED')", [a.account_id]); await c.query("commit"); } finally { c.release(); }
  const id = String((await ob("reader").tx("recovery.opened", async (k) => (await k.query("select id from app.recovery_requests where account_id = $1", [a.account_id])).rows[0]!.id)));
  await ob("w-staff").tx("recovery.decide", async (k) => { await k.query("select app.recovery_transition($1, 'expired', 'worker:w-staff', 'EXPIRED_UNUSED')", [id]); });
  const o = ob("w-rec"); const job = (await o.claim()).find((j) => j.topic === "recovery.opened" && j.subject_id === id) as Job;
  assert.equal(await o.process(job), "skipped_stale");
  assert.equal((await audits("recovery.opened", id)).length, 0);
  const hist = await ob("reader").tx("recovery.decide", async (k) => (await k.query("select from_state, to_state, by_ref, why from app.recovery_request_history where request_id = $1", [id])).rows);
  assert.deepEqual(hist, [{ from_state: "proof_needed", to_state: "expired", by_ref: "worker:w-staff", why: "EXPIRED_UNUSED" }]);
});

test("Q history is append-only and a transition from a final state is refused", async () => {
  const a = await signIn(`sub-${randomBytes(4).toString("hex")}`);
  const c = await user.connect();
  try { await c.query("begin"); await c.query("select set_config('try.actor_id',$1,true), set_config('try.session_epoch','1',true)", [a.account_id]);
    await c.query("insert into app.recovery_requests (account_id, email, state) values ($1, 'x@campus.test', 'proof_needed')", [a.account_id]); await c.query("commit"); } finally { c.release(); }
  const id = String((await ob("reader").tx("recovery.decide", async (k) => (await k.query("select id from app.recovery_requests where account_id = $1", [a.account_id])).rows[0]!.id)));
  await ob("w").tx("recovery.decide", (k) => k.query("select app.recovery_transition($1, 'rejected', 'worker:w', 'PROOF_NOT_MATCHED')", [id]));
  await assert.rejects(ob("w").tx("recovery.decide", (k) => k.query("select app.recovery_transition($1, 'approved', 'worker:w', 'X')", [id])), /final|not allowed/);
  await assert.rejects(ob("w").tx("recovery.decide", (k) => k.query("delete from app.recovery_request_history where request_id = $1", [id])), /permission denied/);
});
