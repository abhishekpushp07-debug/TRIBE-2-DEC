// VD-122: a forgotten PIN, a new number, a number that changed hands, and a secret that is replaced.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { adminClient, cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { Identity } from "../dist/src/identity/api.js";
import { PEPPER, rowsOf, stage, startApi, untilRefused } from "../dist/test/harness.js";

await ensureTemplate();
const db = await cloneDb("forgot");
const { phone, owner, close, urls } = await stage(db, 1);
/** Sees through row security, to find every row of an account. */
const admin = await adminClient(db.name);
after(async () => {
  await admin.end();
  await close();
});
const [url = ""] = urls;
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
  assert.equal(records.length, 1, "one change");
  assert.ok(Date.now() - Number(records[0]?.created_at) < 60_000, "with its time");
  const old = [joined.body, { sessionToken: second.session, accessToken: second.access }];
  const refused = await Promise.all(old.map((held) => untilRefused(url, held.accessToken)));
  assert.deepEqual(
    refused.map((told) => told.reason),
    ["pin_changed", "pin_changed"],
    "what a phone calls with, within five seconds",
  );
  for (const { sessionToken } of old) {
    const { body } = await mine.post("/api/v1/auth/refresh", {}, sessionToken);
    assert.partialDeepStrictEqual(body, { code: "SESSION_EXPIRED", reason: "pin_changed" });
  }
  assert.equal((await mine.verify(live, await mine.codeOf(live))).status, 410, "older code");
  const entered = await fresh.enterCode(challengeId, NEXT);
  assert.equal(entered.body.accountId, joined.body.accountId);
  assert.equal((await fresh.enterCode(challengeId, NEXT)).status, 410, "one sign-in only");
  assert.equal((await mine.enter(PIN)).body.code, "PIN_WRONG");
  assert.equal((await mine.enter(NEXT)).status, 200);
});

/** Asks for a code on a new number and gives the call that moves the account there. @param {Phone} mine @param {string} accessToken */
async function moving(mine, accessToken) {
  const next = phone();
  const { challengeId } = await mine.prove("new_number", next.phone);
  const change = (/** @type {string} */ currentPin) =>
    mine.post("/api/v1/me/number", { currentPin, challengeId }, accessToken);
  return { next, change };
}

test("for 24 hours after a forgotten PIN the number cannot change; then it can", async () => {
  const mine = phone();
  const { accountId } = (await mine.join(PIN)).body;
  await minute();
  const { challengeId: reset } = await mine.prove("pin_reset");
  assert.equal((await mine.resetPin(reset, NEXT)).status, 204);
  const { change } = await moving(mine, (await mine.enter(NEXT)).body.accessToken);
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
  assert.equal((await mine.post("/api/v1/me/number", {})).status, 401);
});

test("a new number: one message to the old one, which opens nothing any more, and all data kept", async () => {
  const mine = phone();
  const { accountId, accessToken } = (await mine.join(PIN)).body;
  await admin.query("insert into app.draft_probes (account_id, title) values ($1, 'a')", [
    accountId,
  ]);
  await admin.query("insert into app.channels (owner_id, name) values ($1, 'a')", [accountId]);
  const { next, change } = await moving(mine, accessToken);
  const changes = ["phone_key", "phone_hash", "phone_sealed", "otp_challenges", "outbox_events"];
  const before = await rowsOf(admin, accountId, changes);
  assert.equal((await change(PIN)).status, 204);
  assert.deepEqual(await rowsOf(admin, accountId, changes), before, "all data kept");
  const tables = ["accounts", "bound_phones", "channels", "draft_probes", "session_epochs"];
  assert.deepEqual(
    before.map(([name]) => name),
    [...tables, "sessions"],
  );
  const told = await owner(
    "select payload ->> 'sealed' as sealed from app.outbox_events where topic = 'number.changed' and actor_id = $1",
    [accountId],
  );
  const opened = told.map(({ sealed }) => new Identity(PEPPER).phone(String(sealed)));
  assert.deepEqual(opened, [mine.phone], "one message, to the old number");
  assert.equal((await mine.enter(PIN)).body.code, "CODE_NEEDED", "the old number opens nothing");
  const moved = { kind: "bound", phone: next.phone, device: mine.device, pin: PIN };
  const entered = await mine.post("/api/v1/auth/sign-in", moved);
  assert.equal(entered.body.accountId, accountId, "the same account under the new number");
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
  const asked = await buyer.start();
  assert.deepEqual(Object.keys(asked.body).sort(), ["challengeId", "resendAfterS"]);
  const entry = asked.body.challengeId;
  const entered = await buyer.verify(entry, await buyer.codeOf(entry));
  assert.deepEqual(entered.body, { kind: "existing" }, "now the PIN is asked, and nothing is told");
  await minute();
  const { challengeId } = await buyer.prove("pin_reset");
  const refused = await buyer.resetPin(challengeId, NEXT);
  assert.partialDeepStrictEqual(refused, { status: 403, body: { code: "PROOF_NEEDED" } });
  assert.deepEqual(Object.keys(refused.body).sort(), ["code", "status", "title", "type"]);
  for (const { text } of [asked, entered, refused]) assert.equal(text.includes(accountId), false);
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
