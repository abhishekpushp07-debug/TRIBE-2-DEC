// VD-122: a forgotten PIN, a new number, a number that changed hands, and a secret that is replaced.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { PEPPER, stage, startApi } from "../dist/test/harness.js";

await ensureTemplate();
const db = await cloneDb("forgot");
const { phone, owner, worker, close } = await stage(db, 1);
after(close);
const [PIN, NEXT] = ["480913", "730264"];
/** @typedef {ReturnType<typeof phone>} Phone */
/** @param {string} number */
async function another(number) {
  const made = phone(number);
  const { body } = await made.enterCode((await made.prove()).challengeId, PIN);
  assert.ok(typeof body.sessionToken === "string");
  return { ...made, session: body.sessionToken, access: body.accessToken };
}
/** One minute between two codes of a number. */
const minute = () =>
  owner("update app.otp_challenges set created_at = created_at - interval '61 seconds'");

test("forgot PIN: number, code and a new PIN on a phone the account never saw", async () => {
  const mine = phone();
  const joined = await mine.join(PIN);
  await minute();
  const second = await another(mine.phone);
  await minute();
  const live = (await mine.start()).body.challengeId;
  await minute();
  const fresh = phone(mine.phone);
  const { challengeId, kind } = await fresh.prove("pin_reset");
  assert.equal(kind, "existing");
  assert.equal((await fresh.enterCode(challengeId, PIN)).status, 410, "a new PIN comes first");
  assert.equal((await fresh.resetPin(challengeId, NEXT)).status, 204);
  assert.equal((await fresh.resetPin(challengeId, NEXT)).status, 204, "the answer was lost");
  const records = await owner(
    "select created_at from app.outbox_events where topic = 'pin.changed' and subject_id = $1",
    [joined.body.accountId],
  );
  assert.equal(records.length, 1, "one change, with its time");
  for (const token of [joined.body.sessionToken, second.session]) {
    const { body } = await mine.post("/api/v1/auth/refresh", {}, token);
    assert.partialDeepStrictEqual(body, { code: "SESSION_EXPIRED", reason: "pin_changed" });
  }
  assert.equal((await mine.verify(live, await mine.codeOf(live))).status, 410, "older code");
  const entered = await fresh.enterCode(challengeId, NEXT);
  assert.equal(entered.body.accountId, joined.body.accountId);
  assert.equal((await fresh.enterCode(challengeId, NEXT)).status, 410, "one sign-in only");
  assert.equal((await mine.enter(PIN)).body.code, "PIN_WRONG");
  assert.equal((await mine.enter(NEXT)).status, 200);
});

test("for 24 hours after a forgotten PIN the number cannot change; then it can, and the old number is told", async () => {
  const mine = phone();
  const { accountId } = (await mine.join(PIN)).body;
  await minute();
  const { challengeId: reset } = await mine.prove("pin_reset");
  assert.equal((await mine.resetPin(reset, NEXT)).status, 204);
  const { accessToken } = (await mine.enter(NEXT)).body;
  const next = phone();
  const { challengeId } = await mine.prove("new_number", next.phone);
  const change = (/** @type {string} */ currentPin) =>
    mine.post("/api/v1/me/number", { currentPin, challengeId }, accessToken);
  const age = (/** @type {string} */ time) =>
    owner("update app.accounts set pin_reset_at = now() - $1::interval where id = $2", [
      time,
      accountId,
    ]);
  await age("23 hours 59 minutes");
  const held = await change(NEXT);
  assert.partialDeepStrictEqual(held, { status: 409, body: { code: "HELD_AFTER_RESET" } });
  const opens = Date.parse(held.body.opensAt) - Date.now();
  assert.ok(opens > 0 && opens <= 60_000, "it names the time it opens");
  await age("24 hours 1 minute");
  assert.equal((await change(PIN)).body.code, "PIN_WRONG");
  assert.equal((await change(NEXT)).status, 204);
  const told = await owner(
    "select payload ? 'sealed' as sealed from app.outbox_events where topic = 'number.changed' and actor_id = $1",
    [accountId],
  );
  assert.deepEqual(told, [{ sealed: true }]);
  assert.equal((await mine.enter(NEXT)).body.code, "CODE_NEEDED", "the old number opens nothing");
  const moved = { kind: "bound", phone: next.phone, device: mine.device, pin: NEXT };
  const entered = await mine.post("/api/v1/auth/sign-in", moved);
  assert.equal(entered.body.accountId, accountId, "the same account under the new number");
  assert.equal((await mine.post("/api/v1/me/number", {})).status, 401);
});

test("a new number that already has an account looks like a wrong code", async () => {
  const taken = phone();
  assert.equal((await taken.join(PIN)).status, 201);
  await minute();
  const mine = phone();
  const { challengeId } = (await mine.start("new_number", taken.phone)).body;
  assert.ok(typeof challengeId === "string");
  const right = await mine.verify(challengeId, await mine.codeOf(challengeId));
  assert.partialDeepStrictEqual(right, { status: 400, body: { code: "CODE_WRONG", triesLeft: 4 } });
});

test("a number nobody used for 90 days opens nothing by its code alone", async () => {
  const mine = phone();
  const { accountId } = (await mine.join(PIN)).body;
  const idle = (/** @type {number} */ days) =>
    owner("update app.accounts set last_used_on = current_date - $1::integer where id = $2", [
      days,
      accountId,
    ]);
  await minute();
  await idle(91);
  const buyer = phone(mine.phone);
  const { challengeId, kind } = await buyer.prove("pin_reset");
  assert.equal(kind, "existing");
  const refused = await buyer.resetPin(challengeId, NEXT);
  assert.partialDeepStrictEqual(refused, { status: 403, body: { code: "PROOF_NEEDED" } });
  assert.equal(JSON.stringify(refused.body).includes(accountId), false);
  const form = { phone: buyer.phone, device: buyer.device, reason: "number_reissued" };
  assert.equal((await buyer.post("/api/v1/recovery-requests", form)).status, 202);
  await idle(90);
  assert.equal((await buyer.resetPin(challengeId, NEXT)).status, 204);
});

test("the secret behind every hash can be replaced without a sign-up or a sign-out", async (t) => {
  const mine = phone();
  const { accountId, sessionToken } = (await mine.join(PIN)).body;
  const fresh = "2:another-synthetic-pepper-for-tests-0001";
  const both = await startApi({
    DATABASE_URL: db.urls.app_user,
    AUTH_PEPPER: fresh + "," + PEPPER,
  });
  t.after(() => both.stop());
  assert.equal((await mine.post("/api/v1/auth/refresh", {}, sessionToken, both.url)).status, 200);
  const entered = await mine.enter(PIN, both.url);
  assert.equal(entered.body.accountId, accountId);
  const alone = await startApi({ DATABASE_URL: db.urls.app_user, AUTH_PEPPER: fresh });
  t.after(() => alone.stop());
  assert.equal((await mine.enter(PIN, alone.url)).body.accountId, accountId);
  const kept = "select phone_key, pin_hash like '%keyid=2%' as pin from app.accounts where id = $1";
  assert.deepEqual(await owner(kept, [accountId]), [{ phone_key: 2, pin: true }]);
});

test("after a number change no code of the old number opens the account, asked or entered before it", async () => {
  for (const entered of [true, false]) {
    const mine = phone();
    const { accessToken, sessionToken } = (await mine.join(PIN)).body;
    await minute();
    const finder = phone(mine.phone);
    const { challengeId } = (await finder.start("pin_reset")).body;
    const code = await finder.codeOf(challengeId);
    if (entered) assert.equal((await finder.verify(challengeId, code)).status, 200);
    const next = phone();
    const proof = await mine.prove("new_number", next.phone);
    const change = { currentPin: PIN, challengeId: proof.challengeId };
    assert.equal((await mine.post("/api/v1/me/number", change, accessToken)).status, 204);
    if (!entered) assert.equal((await finder.verify(challengeId, code)).body.code, "CODE_EXPIRED");
    assert.equal((await finder.resetPin(challengeId, "915372")).body.code, "CODE_EXPIRED");
    assert.equal((await finder.enterCode(challengeId, PIN)).body.code, "CODE_EXPIRED");
    assert.equal((await mine.post("/api/v1/auth/refresh", {}, sessionToken)).status, 200);
  }
});

test("a reset that is sent again says yes only for the PIN that is stored", async () => {
  const mine = phone();
  await mine.join(PIN);
  await minute();
  const { challengeId } = await mine.prove("pin_reset");
  assert.equal((await mine.resetPin(challengeId, NEXT)).status, 204);
  const other = await mine.resetPin(challengeId, "915372");
  assert.partialDeepStrictEqual(other.body, { code: "PIN_WRONG", triesLeft: 4 });
  assert.equal((await mine.resetPin(challengeId, NEXT)).status, 204, "the answer was lost");
  assert.equal((await mine.enterCode(challengeId, NEXT)).status, 200);
});

test("a finished reset that is sent again and again with its PIN never locks its owner out", async () => {
  const mine = phone();
  await mine.join(PIN);
  await minute();
  const { challengeId } = await mine.prove("pin_reset");
  for (let i = 0; i < 7; i++)
    assert.equal((await mine.resetPin(challengeId, NEXT)).status, 204, `time ${String(i + 1)}`);
  const wrong = await mine.resetPin(challengeId, "915372");
  assert.partialDeepStrictEqual(wrong.body, { code: "PIN_WRONG", triesLeft: 4 });
  assert.equal((await mine.enterCode(challengeId, NEXT)).status, 200);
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
