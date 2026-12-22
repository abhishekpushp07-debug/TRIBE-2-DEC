// VD-122.08: help for somebody whose number is lost: a receipt, where the case stands, and nothing about any account.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { stage } from "../dist/test/harness.js";

await ensureTemplate();
const { phone, owner, worker, close } = await stage(await cloneDb("help"), 1);
after(close);

test("five cases: a receipt and a state each, the same for a number without an account, one open case per phone", async () => {
  /** @type {[string, string][]} */
  const cases = [];
  for (const reason of ["lost_number", "forgot_pin", "number_reissued"]) {
    const known = phone();
    assert.equal((await known.join("480913")).status, 201);
    cases.push([known.phone, reason]);
  }
  for (const reason of ["lost_number", "forgot_pin"]) cases.push([phone().phone, reason]);
  const said = new Set();
  const receipts = new Set();
  for (const [number, reason] of cases) {
    const { device, post } = phone();
    const ask = (to = number) => post("/api/v1/recovery-requests", { phone: to, device, reason });
    const opened = await ask();
    const { requestId, ...rest } = opened.body;
    assert.match(requestId, /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u);
    said.add(JSON.stringify([opened.status, rest]));
    receipts.add(requestId);
    assert.deepEqual((await ask()).body, opened.body, "asked again it says where the case stands");
    assert.deepEqual((await ask(phone().phone)).body, opened.body, "also for another number");
  }
  assert.deepEqual(
    [...said],
    ['[202,{"state":"proof_needed"}]'],
    "nothing else is told, to nobody",
  );
  assert.equal(receipts.size, 5);
  const kept =
    "select count(*)::int as n, count(distinct device_hash)::int as phones from app.recovery_requests";
  assert.deepEqual(await owner(kept), [{ n: 5, phones: 5 }]);
});

test("asking for help again from the same phone shows where the case stands, also after the decision", async () => {
  const mine = phone();
  const form = { phone: mine.phone, device: mine.device, reason: "lost_number" };
  const ask = async () => (await mine.post("/api/v1/recovery-requests", form)).body;
  const opened = await ask();
  assert.equal(opened.state, "proof_needed");
  assert.deepEqual(await ask(), opened);
  const c = await worker.connect();
  await c.query("begin");
  await c.query(
    "select set_config('try.worker_id','test-staff',true), set_config('try.job_kind','recovery.decide',true)",
  );
  await c.query("select app.recovery_transition($1,'rejected','test-staff','NOT_PROVEN')", [
    opened.requestId,
  ]);
  await c.query("commit");
  c.release();
  assert.deepEqual(await ask(), { ...opened, state: "rejected" });
  const stranger = phone(mine.phone);
  const theirs = { ...form, device: stranger.device };
  const { body } = await stranger.post("/api/v1/recovery-requests", theirs);
  assert.equal(body.state, "proof_needed", "a decision is told to the phone that asked");
  assert.notEqual(body.requestId, opened.requestId);
  await owner("update app.recovery_requests set expires_at = now() where id = $1", [
    opened.requestId,
  ]);
  assert.notEqual((await ask()).requestId, opened.requestId, "after its days a new case can start");
});
