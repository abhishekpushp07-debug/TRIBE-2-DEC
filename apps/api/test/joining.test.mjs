// VD-121.01, .02, .03 and .14: ten people are ten accounts, one number is one person however it is typed, a refused birth date
// leaves nothing but its wait, and a login that is used now and then stays.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { stage } from "../dist/test/harness.js";

await ensureTemplate();
const { phone, owner, close } = await stage(await cloneDb("joining"), 1);
after(close);
const PIN = "480913";
const DAY = 86_400_000;
/** The birth date of somebody who turned 18 this many days ago, on India's calendar. @param {number} days */
function eighteen(days) {
  const today = new Date(Date.now() + 330 * 60_000 - days * DAY).toISOString().slice(0, 10);
  return String(Number(today.slice(0, 4)) - 18) + today.slice(4);
}
/** One minute between two codes of a number. */
const minute = () =>
  owner("update app.otp_challenges set created_at = created_at - interval '61 seconds'");
/** Every account with its join records. */
const accounts = () =>
  owner(`select a.id, count(e.id)::int as records from app.accounts a
    left join app.outbox_events e on e.subject_id = a.id and e.topic = 'account.created'
    group by a.id order by a.id`);
/** How many rows each table of sign-in holds, and the codes that wait to be sent. */
const rows = () =>
  owner(`select (select count(*)::int from app.accounts) as accounts, (select count(*)::int from app.sessions) as sessions,
    (select count(*)::int from app.session_epochs) as epochs, (select count(*)::int from app.bound_phones) as phones,
    (select count(*)::int from app.otp_challenges) as challenges, (select count(*)::int from app.outbox_events) as events`);

test("ten people join: ten accounts, each with one join record", async () => {
  const ids = [];
  for (let i = 0; i < 10; i++) {
    const joined = await phone().join(PIN);
    assert.equal(joined.status, 201);
    ids.push(joined.body.accountId);
  }
  assert.deepEqual(
    await accounts(),
    ids.toSorted().map((id) => ({ id, records: 1 })),
  );
});

test("one number typed in four forms is one account, at the code and at the PIN", async () => {
  const digits = phone().phone.slice(3);
  const hindi = digits.replace(/\d/gu, (digit) => String.fromCodePoint(0x966 + Number(digit)));
  const forms = [`${digits.slice(0, 5)} ${digits.slice(5)}`, `0${digits}`, `+91 ${digits}`, hindi];
  const before = await accounts();
  const [first = "", ...others] = forms;
  const mine = phone(first);
  const { accountId } = (await mine.join(PIN)).body;
  for (const form of others) {
    await minute();
    const other = phone(form);
    const { challengeId, kind } = await other.prove();
    assert.equal(kind, "existing", form);
    assert.equal((await other.signUp(challengeId, PIN)).body.code, "ACCOUNT_EXISTS", form);
    assert.equal((await other.enterCode(challengeId, PIN)).body.accountId, accountId, form);
  }
  for (const form of forms) {
    const known = { kind: "bound", phone: form, device: mine.device, pin: PIN };
    const { body } = await mine.post("/api/v1/auth/sign-in", known);
    assert.equal(body.accountId, accountId, form);
  }
  assert.equal((await accounts()).length, before.length + 1);
});

test("five digits, a landline and another country are refused by the name of the field, and no code is made", async () => {
  const before = await rows();
  for (const typed of ["98765", "022 2345 6789", "+1 415 555 0123"]) {
    const { status, body } = await phone(typed).start();
    assert.equal(status, 400, typed);
    assert.partialDeepStrictEqual(body, { code: "VALIDATION_FAILED", issues: [{ path: "phone" }] });
  }
  assert.deepEqual(await rows(), before);
});

test("under 18 makes no account, and another date for that number waits 24 hours", async () => {
  const mine = phone();
  const { challengeId } = await mine.prove();
  const before = await rows();
  const young = await mine.signUp(challengeId, PIN, { birthDate: eighteen(-1) });
  assert.equal(young.status, 403);
  assert.equal(young.body.code, "NOT_ELIGIBLE");
  assert.match(young.body.title, /free episodes/u);
  const other = await mine.signUp(challengeId, PIN);
  assert.equal(other.body.code, "NOT_ELIGIBLE");
  assert.ok(Number(other.wait) > 86_000 && Number(other.wait) <= 86_400);
  assert.deepEqual(await rows(), before, "no row but the wait of that number");
  const waits = "select id from app.otp_challenges where age_refused_at is not null";
  assert.deepEqual(await owner(waits), [{ id: challengeId }]);
  await owner("update app.otp_challenges set age_refused_at = now() - interval '1 day'");
  assert.equal((await mine.signUp(challengeId, PIN, { birthDate: eighteen(0) })).status, 201);
  for (const birthDate of ["2001-02-30", "1890-01-01", "tomorrow"]) {
    const impossible = await mine.signUp(challengeId, PIN, { birthDate });
    assert.equal(impossible.body.code, "VALIDATION_FAILED", birthDate);
  }
});

/** Lets a login grow older: its last use was this many days ago. @param {string} account @param {number} days @param {string} time */
const age = (account, days, time) =>
  owner(
    `update app.sessions set last_seen_on = current_date - $2::integer, expires_at = expires_at - $3::interval
       where account_id = $1 returning expires_at`,
    [account, days, time],
  );
/** When the login ends. @param {string} account */
const end = (account) =>
  owner("select expires_at from app.sessions where account_id = $1", [account]);

test("a login unused for 30 and for 179 days goes on for 180 more; after 181 days it is over", async () => {
  const mine = phone();
  const { accountId, sessionToken } = (await mine.join(PIN)).body;
  const refresh = () => mine.post("/api/v1/auth/refresh", {}, sessionToken);
  for (const days of [30, 179]) {
    await age(accountId, days, `${String(days)} days`);
    assert.equal((await refresh()).status, 200, `${String(days)} days`);
    const [row] = await end(accountId);
    assert.equal(Math.round((Number(row?.expires_at) - Date.now()) / DAY), 180);
  }
  await age(accountId, 181, "181 days");
  assert.partialDeepStrictEqual(await refresh(), {
    status: 401,
    body: { code: "SESSION_EXPIRED" },
  });
});

test("a login on a shared phone is over twelve hours after it began, however it is used", async () => {
  const shop = phone();
  const { body } = await shop.join(PIN, { shared: true });
  const refresh = () => shop.post("/api/v1/auth/refresh", {}, body.sessionToken);
  assert.equal(Math.round((Date.parse(body.expiresAt) - Date.now()) / 60_000), 720);
  const before = await age(body.accountId, 1, "11 hours 59 minutes");
  assert.equal((await refresh()).status, 200, "the next day, in its last minute");
  assert.deepEqual(await end(body.accountId), before, "a use does not move its end");
  await age(body.accountId, 1, "2 minutes");
  assert.equal((await refresh()).body.code, "SESSION_EXPIRED");
  assert.equal((await shop.enter(PIN)).body.code, "CODE_NEEDED", "a shared phone is never known");
});
