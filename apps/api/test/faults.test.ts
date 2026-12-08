// P005 E (REQ-1404): network faults between the client and the API, with the shared fault fixtures.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { startApi as api, type Api } from "./harness";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const testdb = require("../../../../db/testdb.mjs");
// eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-explicit-any
const faults = ((): any => { try { return require("@tribe/fixtures"); } catch { return {}; } })();
let a: Api; let worker: Pool; let drop: () => Promise<void>;
before(async () => {
  await testdb.ensureTemplate(); const d = await testdb.cloneDb("faults"); drop = d.drop;
  process.env.DATABASE_URL = d.urls.app_user; worker = new Pool({ connectionString: d.urls.app_worker, max: 2 }); a = await api();
});
after(async () => { await a.stop(); await worker.end(); await drop(); });
async function notesOf(actor: string): Promise<number> {
  const c = await worker.connect();
  try { await c.query("begin"); await c.query("select set_config('try.worker_id','test-reader',true), set_config('try.job_kind','probe.deliver',true)");
    const r = await c.query("select count(*)::int n from _spine_probe.notes where owner_id = $1", [actor]); await c.query("commit"); return r.rows[0].n; } finally { c.release(); }
}
async function newActor(base: string) { const id = randomUUID(); const r = await fetch(`${base}/api/_probe/actors`, { method: "POST", headers: { "x-probe-actor": id } }); assert.equal(r.status, 201); return id; }
const cmd = (base: string, actor: string, key: string, signal?: AbortSignal) => fetch(`${base}/api/_probe/commands/notes`, { method: "POST", signal,
  headers: { "content-type": "application/json", "x-probe-actor": actor, "idempotency-key": key }, body: JSON.stringify({ body: "fault test" }) });

test("E response dropped after the server acted: the client sees a network error; its retry with the same key replays; one effect", async () => {
  assert.equal(typeof faults.faultProxy, "function", "faultProxy is exported from @tribe/fixtures");
  const A = await newActor(a.url); const key = `k-${randomUUID()}`; const p = await faults.faultProxy(a.url, { kind: "drop-after-act" });
  await assert.rejects(cmd(p.url, A, key), "the response never arrived"); assert.equal(p.acted(), 1, "the server answered before the drop");
  const r = await cmd(a.url, A, key); assert.equal(r.status, 201); assert.equal(r.headers.get("idempotent-replayed"), "true");
  assert.equal(await notesOf(A), 1); await p.close();
});

test("E slow network: 400 ms each way still completes once; a client that gives up and retries gets the replay, not a second effect", async () => {
  assert.equal(typeof faults.faultProxy, "function", "faultProxy is exported from @tribe/fixtures");
  const A = await newActor(a.url); const p = await faults.faultProxy(a.url, { kind: "slow", delayMs: 400 });
  const t0 = performance.now(); const r1 = await cmd(p.url, A, `k-${randomUUID()}`); const took = performance.now() - t0;
  assert.equal(r1.status, 201); assert.ok(took >= 800, `took ${Math.round(took)} ms`);
  const key = `k-${randomUUID()}`; await assert.rejects(cmd(p.url, A, key, AbortSignal.timeout(300)), "the client gave up");
  await new Promise((r) => setTimeout(r, 900));  // the slow request still reaches the server and acts
  const r2 = await cmd(a.url, A, key); assert.equal(r2.status, 201); assert.equal(r2.headers.get("idempotent-replayed"), "true");
  assert.equal(await notesOf(A), 2); await p.close();
});

test("F a session used after it was revoked (log out everywhere) is refused, through the shared expiry helper", async () => {
  assert.equal(typeof faults.useAfterExpiry, "function", "useAfterExpiry is exported"); assert.equal(typeof faults.sessionViaEpoch, "function", "sessionViaEpoch is exported");
  const A = await newActor(a.url);
  const r = await faults.useAfterExpiry(faults.sessionViaEpoch(a.url, A), () => cmd(a.url, A, `k-${randomUUID()}`));
  assert.equal(r.status, 401); assert.equal((await r.json()).code, "NOT_AUTHENTICATED");
});
