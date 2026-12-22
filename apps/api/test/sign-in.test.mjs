// VD-121: a number, a code, a birth date and a PIN, through two API processes on one database.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { stage, startApi } from "../dist/test/harness.js";

await ensureTemplate();
const review = { REVIEW_PHONE: "+919000000001", REVIEW_CODE: "246810" };
const db = await cloneDb("signin");
const { phone, owner, secrets, close, urls } = await stage(db, 2, review);
after(close);
const [one = "", two = ""] = urls;
const [PIN, NEXT] = ["480913", "730264"];
const DAY = 86_400_000;
/** The birth date of somebody who turned 18 this many days ago, on India's calendar. @param {number} days */
function eighteen(days) {
  const today = new Date(Date.now() + 330 * 60_000 - days * DAY).toISOString().slice(0, 10);
  return String(Number(today.slice(0, 4)) - 18) + today.slice(4);
}
/** One minute between two codes of a number. */
const minute = () =>
  owner("update app.otp_challenges set created_at = created_at - interval '61 seconds'");
const accounts = () => owner("select count(*)::int as n from app.accounts");

test("a person joins with number, code, birth date and PIN, and a lost answer makes no second account", async () => {
  const mine = phone();
  const asked = await mine.start();
  assert.equal(asked.status, 202);
  assert.deepEqual(Object.keys(asked.body).sort(), ["challengeId", "resendAfterS"]);
  const { challengeId } = asked.body;
  const code = await mine.codeOf(challengeId);
  assert.deepEqual((await mine.verify(challengeId, code)).body, { kind: "new" });
  const easy = await mine.signUp(challengeId, "123456");
  assert.partialDeepStrictEqual(easy.body, { code: "PIN_TOO_EASY", reason: "common" });
  const born = await mine.signUp(challengeId, "140590");
  assert.partialDeepStrictEqual(born.body, { code: "PIN_TOO_EASY", reason: "birth_date" });
  const joined = await mine.signUp(challengeId, PIN);
  assert.equal(joined.status, 201);
  const me = await fetch(one + "/api/v1/me", {
    headers: { authorization: "Bearer " + joined.body.accessToken },
  });
  assert.partialDeepStrictEqual(await me.json(), { accountId: joined.body.accountId });
  const count = await accounts();
  for (let i = 0; i < 5; i++) {
    const again = await mine.signUp(challengeId, PIN);
    assert.equal(again.body.code, "ACCOUNT_EXISTS", "the app now signs in with the PIN");
  }
  assert.deepEqual(await accounts(), count);
  assert.equal((await mine.enter(PIN)).body.accountId, joined.body.accountId);
  const records = await owner(
    "select 1 from app.outbox_events where topic = 'account.created' and subject_id = $1",
    [joined.body.accountId],
  );
  assert.equal(records.length, 1);
});

test("under 18 makes no account, and another date for that number waits 24 hours", async () => {
  const mine = phone();
  const { challengeId } = await mine.prove();
  const count = await accounts();
  const young = await mine.signUp(challengeId, PIN, { birthDate: eighteen(-1) });
  assert.equal(young.status, 403);
  assert.equal(young.body.code, "NOT_ELIGIBLE");
  assert.match(young.body.title, /free episodes/u);
  const other = await mine.signUp(challengeId, PIN);
  assert.equal(other.body.code, "NOT_ELIGIBLE");
  assert.ok(Number(other.wait) > 86_000 && Number(other.wait) <= 86_400);
  assert.deepEqual(await accounts(), count);
  await owner("update app.otp_challenges set age_refused_at = now() - interval '1 day'");
  assert.equal((await mine.signUp(challengeId, PIN, { birthDate: eighteen(0) })).status, 201);
  for (const birthDate of ["2001-02-30", "1890-01-01", "tomorrow"]) {
    const impossible = await mine.signUp(challengeId, PIN, { birthDate });
    assert.equal(impossible.body.code, "VALIDATION_FAILED", birthDate);
  }
});

test("a code works once, for one phone and one purpose, for five minutes, for five tries", async () => {
  const mine = phone();
  const { body } = await mine.start();
  assert.ok(typeof body.challengeId === "string");
  const code = await mine.codeOf(body.challengeId);
  assert.equal((await phone(mine.phone).verify(body.challengeId, code)).body.code, "CODE_EXPIRED");
  const wrong = await mine.verify(body.challengeId, code === "000000" ? "000001" : "000000");
  assert.partialDeepStrictEqual(wrong, { status: 400, body: { code: "CODE_WRONG", triesLeft: 4 } });
  assert.equal((await mine.verify(body.challengeId, code)).status, 200);
  assert.equal((await mine.verify(body.challengeId, code)).status, 410);
  assert.equal(
    (await mine.resetPin(body.challengeId, PIN)).status,
    410,
    "not a code for a new PIN",
  );

  const forgot = phone();
  const { challengeId: reset } = await forgot.prove("pin_reset");
  assert.equal((await forgot.signUp(reset, PIN)).status, 410, "not a code for joining");

  const late = phone();
  const asked = (await late.start()).body.challengeId;
  await owner(
    `update app.otp_challenges set expires_at = expires_at - interval '5 minutes 1 second' where id = $1`,
    [asked],
  );
  assert.equal((await late.verify(asked, await late.codeOf(asked))).status, 410);

  const guesser = phone();
  const guessed = (await guesser.start()).body.challengeId;
  const right = await guesser.codeOf(guessed);
  const bad = right === "000000" ? "000001" : "000000";
  for (let i = 0; i < 5; i++) assert.equal((await guesser.verify(guessed, bad)).status, 400);
  assert.equal((await guesser.verify(guessed, right)).status, 410);
});

test("two hundred wrong PINs at once on two processes: at most five are checked, then the number waits", async () => {
  const mine = phone();
  assert.equal((await mine.join(PIN)).status, 201);
  const seen = await Promise.all(
    Array.from({ length: 200 }, (_, i) => mine.enter(NEXT, i % 2 === 0 ? one : two)),
  );
  const checked = seen.filter((reply) => reply.body.code === "PIN_WRONG");
  console.log(JSON.stringify({ evidence: "200 wrong PINs, 2 processes", checked: checked.length }));
  assert.ok(checked.length > 0 && checked.length <= 5);
  for (let i = checked.length; i < 5; i++) await mine.enter(NEXT);
  const waits = seen.filter((reply) => reply.status === 429).map((reply) => Number(reply.wait));
  assert.ok(waits.every((wait) => wait >= 1 && wait <= 5));
  for (const url of [one, two]) {
    const locked = await mine.enter(PIN, url);
    assert.partialDeepStrictEqual(locked, { status: 423, body: { code: "PIN_LOCKED" } });
    assert.ok(Number(locked.wait) > 890 && Number(locked.wait) <= 900);
  }
  await owner("update app.pin_tries set locked_until = now() where locked_until is not null");
  assert.equal((await mine.enter(PIN, two)).status, 200);
  assert.equal((await mine.enter(NEXT)).body.triesLeft, 4, "a right PIN clears the count");
});

test("a stranger who has a code and guesses the PIN never locks the owner's own phone", async () => {
  const mine = phone();
  assert.equal((await mine.join(PIN)).status, 201);
  const stranger = phone(mine.phone);
  await minute();
  const { challengeId, kind } = await stranger.prove();
  assert.equal(kind, "existing");
  for (let i = 0; i < 50; i++) await stranger.enterCode(challengeId, NEXT, i % 2 === 0 ? one : two);
  assert.equal((await stranger.enterCode(challengeId, PIN)).status, 423);
  assert.equal((await mine.enter(PIN)).status, 200);
});

test("changing the PIN keeps this phone signed in, ends the others and tells them why", async () => {
  const mine = phone();
  const { body } = await mine.join(PIN);
  const second = phone(mine.phone);
  await minute();
  const other = await second.enterCode((await second.prove()).challengeId, PIN);
  assert.equal(other.status, 200);
  const change = { currentPin: PIN, newPin: NEXT };
  assert.equal((await mine.post("/api/v1/me/pin", change)).status, 401, "no session");
  for (let i = 0; i < 6; i++) {
    const easy = { currentPin: PIN, newPin: "111111" };
    const refused = await mine.post("/api/v1/me/pin", easy, body.accessToken);
    assert.equal(refused.body.code, "PIN_TOO_EASY", "an easy choice is not a wrong PIN");
  }
  const wrong = { currentPin: NEXT, newPin: "271828" };
  assert.equal((await mine.post("/api/v1/me/pin", wrong, body.accessToken)).body.code, "PIN_WRONG");
  assert.equal((await mine.post("/api/v1/me/pin", change, body.accessToken)).status, 200);
  assert.equal((await mine.post("/api/v1/auth/refresh", {}, body.sessionToken)).status, 200);
  const ended = await second.post("/api/v1/auth/refresh", {}, other.body.sessionToken);
  assert.partialDeepStrictEqual(ended.body, { code: "SESSION_EXPIRED", reason: "pin_changed" });
});

test("the review phone enters its fixed code and no SMS is queued", async () => {
  const mine = phone(review.REVIEW_PHONE);
  const { challengeId } = (await mine.start()).body;
  assert.ok(typeof challengeId === "string");
  await assert.rejects(mine.codeOf(challengeId));
  assert.deepEqual((await mine.verify(challengeId, review.REVIEW_CODE)).body, { kind: "new" });
  assert.ok(secrets.length > 0);
});

test("a code of a number that has an account never costs a hash at sign-up", async () => {
  const mine = phone();
  const early = phone(mine.phone);
  const { challengeId: before } = await early.prove();
  await minute();
  assert.equal((await mine.join(PIN)).status, 201);
  await minute();
  const later = phone(mine.phone);
  const { challengeId } = await later.prove();
  // The rule for easy PINs stands before the hash, so its silence shows that the answer came first.
  assert.equal((await later.signUp(challengeId, "111111")).body.code, "ACCOUNT_EXISTS");
  assert.equal((await early.signUp(before, PIN)).body.code, "ACCOUNT_EXISTS");
  assert.equal((await early.signUp(before, "111111")).body.code, "ACCOUNT_EXISTS");
  assert.equal((await early.enterCode(before, PIN)).status, 200, "the code still signs in");
});

test("a public server with the test sender promises a code to the review phone alone", async (t) => {
  const pub = await startApi({
    ...review,
    DATABASE_URL: db.urls.app_user,
    HOST: "0.0.0.0",
    TRUST_PROXY_HOPS: "1",
    ACCESS_TOKEN_KEYS: "synthetic-access-key-for-tests-000",
    SMS_PROVIDER: "test",
  });
  t.after(() => pub.stop());
  const ask = async (/** @type {ReturnType<typeof phone>} */ one) => {
    const form = { phone: one.phone, device: one.device, purpose: "sign_in" };
    return one.post("/api/v1/auth/start", form, undefined, pub.url);
  };
  const refused = await ask(phone());
  assert.partialDeepStrictEqual(refused, { status: 503, body: { code: "SIGN_IN_UNAVAILABLE" } });
  assert.equal((await ask(phone(review.REVIEW_PHONE))).status, 202);
});
