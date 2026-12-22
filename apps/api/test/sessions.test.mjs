// VD-123 (books S25, G14): the list of phones, ending one and ending all others, on three API processes.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import pg from "pg";
import { adminClient, cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { member, readAnswer, rowsOf, startApi, untilRefused } from "../dist/test/harness.js";

await ensureTemplate();
const db = await cloneDb("phones");
const user = new pg.Pool({ connectionString: db.urls.app_user, max: 2 });
// One set of keys, as in a real deploy: a token from one process is read by the others.
const env = {
  DATABASE_URL: db.urls.app_user,
  ACCESS_TOKEN_KEYS: "synthetic-access-key-for-tests-000",
  RATE_LIMIT_PER_MIN: "2000",
};
const [api, second, third] = await Promise.all([startApi(env), startApi(env), startApi(env)]);
/** Sees through row security, to compare every row of an account. */
const admin = await adminClient(db.name);
after(async () => {
  await Promise.all([api.stop(), second.stop(), third.stop()]);
  await Promise.all([user.end(), admin.end()]);
  await db.drop();
});
const LIST = "/api/v1/me/sessions";
/** @param {string} path On the first process, or a whole address. @param {string} [token] @param {string} [method] */
async function call(path, token, method = "GET") {
  const auth = token === undefined ? {} : { authorization: "Bearer " + token };
  const headers = { ...auth, "idempotency-key": randomUUID() };
  return readAnswer(await fetch(new URL(path, api.url), { method, headers }));
}
/** This many phones of one new account, each known to it. @param {number} count */
async function phonesOf(count) {
  const name = randomUUID();
  const phones = [];
  for (let i = 0; i < count; i++) phones.push(await member(user, name));
  await admin.query(
    "insert into app.bound_phones (account_id, device_hash) select account_id, device_hash from app.sessions where account_id = $1",
    [phones[0]?.accountId],
  );
  return phones;
}

test("the list names each phone, marks this one and holds no token or hash", async () => {
  const owner = randomUUID();
  const [mine, other] = [await member(user, owner), await member(user, owner)];
  await member(user);
  const { status, body, text } = await call(LIST, mine.token);
  assert.equal(status, 200);
  assert.deepEqual(
    body.items.map((one) => [one.id, one.current]).sort(),
    [
      [mine.sessionId, true],
      [other.sessionId, false],
    ].sort(),
  );
  const told = ["appVersion", "device", "place", "createdAt", "lastSeenOn", "newer", "shared"];
  const fields = [...told, "current", "id"].sort();
  for (const one of body.items) {
    assert.deepEqual(Object.keys(one).sort(), fields);
    assert.equal(one.lastSeenOn, new Date().toISOString().slice(0, 10));
  }
  assert.equal(text.includes(mine.token), false);
  assert.equal((await call(LIST)).status, 401);
});

test("an ended phone is refused on its next call, and ending it again changes nothing", async () => {
  const owner = randomUUID();
  const [mine, other] = [await member(user, owner), await member(user, owner)];
  const { body } = await call("/api/v1/auth/refresh", other.token, "POST");
  assert.equal((await call(LIST + "/" + other.sessionId, mine.token, "DELETE")).status, 204);
  assert.equal((await call(LIST + "/" + other.sessionId, mine.token, "DELETE")).status, 204);
  const told = (await call(LIST, other.token)).body;
  assert.partialDeepStrictEqual(told, { code: "SESSION_EXPIRED", reason: "ended" });
  const ending = await call(LIST + "/" + mine.sessionId, body.accessToken, "DELETE");
  assert.equal(ending.body.code, "SESSION_EXPIRED", "its access token cannot end another phone");
  const left = await call(LIST, mine.token);
  assert.deepEqual(
    left.body.items.map((one) => one.id),
    [mine.sessionId],
  );
});

test("another account's session and an unknown one give the same 404", async () => {
  const [mine, stranger] = [await member(user), await member(user)];
  const end = async (/** @type {string} */ id) => {
    const { status, body } = await call(LIST + "/" + id, mine.token, "DELETE");
    return { status, body };
  };
  const theirs = await end(stranger.sessionId);
  assert.equal(theirs.status, 404);
  assert.deepEqual(theirs, await end(randomUUID()));
  assert.deepEqual(theirs, await end("not-an-id"));
  assert.equal((await call(LIST, stranger.token)).status, 200, "the stranger is still signed in");
  assert.equal((await call(LIST + "/" + mine.sessionId, undefined, "DELETE")).status, 401);
});

test("ending all others keeps this phone, whatever the request says", async () => {
  const owner = randomUUID();
  const [mine, one, two] = [
    await member(user, owner),
    await member(user, owner),
    await member(user, owner),
  ];
  const ended = await call(LIST + "/revoke?keep=" + one.sessionId, mine.token, "POST");
  assert.partialDeepStrictEqual(ended, { status: 200, body: { revoked: 2 } });
  for (const { token } of [one, two]) assert.equal((await call(LIST, token)).status, 401);
  assert.equal((await call(LIST, ended.body.accessToken)).body.items.length, 1);
});

test("five phones: one is ended and four go on, then all others are and this one goes on; the same call says the same", async () => {
  const phones = await phonesOf(5);
  const [mine, gone, other] = phones;
  assert.ok(mine && gone && other);
  const open = async () => {
    const seen = [];
    for (const { token } of phones) seen.push((await call("/api/v1/me", token)).status);
    return seen;
  };
  assert.equal((await call(LIST + "/" + gone.sessionId, mine.token, "DELETE")).status, 204);
  assert.deepEqual(await open(), [200, 401, 200, 200, 200]);
  const headers = { authorization: "Bearer " + mine.token, "idempotency-key": randomUUID() };
  // It names another phone as the one to keep: the server knows which one asks.
  const revoke = new URL(LIST + "/revoke?keep=" + other.sessionId, api.url);
  const end = async () => readAnswer(await fetch(revoke, { method: "POST", headers }));
  const { status, body } = await end();
  assert.partialDeepStrictEqual({ status, body }, { status: 200, body: { revoked: 3 } });
  assert.deepEqual(await open(), [200, 401, 401, 401, 401]);
  const again = await end();
  assert.deepEqual(
    [again.status, again.body.revoked, again.body.generation],
    [200, 3, body.generation],
  );
  assert.equal((await call(LIST, again.body.accessToken)).body.items.length, 1);
});

test("a phone that is ended is refused by every process within five seconds, with its access token too", async () => {
  const owner = randomUUID();
  const [mine, other] = [await member(user, owner), await member(user, owner)];
  const { accessToken } = (await call("/api/v1/auth/refresh", other.token, "POST")).body;
  const all = [api.url, second.url, third.url];
  for (const url of all) assert.equal((await call(url + LIST, accessToken)).status, 200);
  assert.equal((await call(LIST + "/" + other.sessionId, mine.token, "DELETE")).status, 204);
  const waits = await Promise.all(all.map((url) => untilRefused(url, accessToken)));
  const ms = waits.map((wait) => Math.round(wait.ms));
  console.log(JSON.stringify({ evidence: "ms until each process refuses an ended phone", ms }));
  assert.deepEqual(new Set(waits.map((wait) => wait.reason)), new Set(["ended"]));
  for (const url of all) {
    const made = await call(url + "/api/v1/me/draft-probes", accessToken, "POST");
    assert.partialDeepStrictEqual(made, { status: 401, body: { reason: "ended" } }, "a command");
  }
  const drafts = "select from app.draft_probes where account_id = $1";
  assert.equal((await admin.query(drafts, [mine.accountId])).rowCount, 0);
});

test("another account's five phones and a thousand made-up ids: the same 404, and nothing ends", async () => {
  const [mine, theirs] = [await member(user), await phonesOf(5)];
  const account = theirs[0]?.accountId ?? "";
  const before = await rowsOf(admin, account);
  const { accessToken } = (await call("/api/v1/auth/refresh", mine.token, "POST")).body;
  const ids = [...theirs.map((one) => one.sessionId), ...Array.from({ length: 1000 }, randomUUID)];
  const answers = new Set();
  for (const id of ids) {
    const { status, body } = await call(LIST + "/" + id, accessToken, "DELETE");
    answers.add(JSON.stringify({ status, body }));
  }
  assert.equal(answers.size, 1);
  assert.match(String([...answers][0]), /"status":404/u);
  assert.deepEqual(await rowsOf(admin, account), before, "0 rows changed");
  assert.equal((await call(LIST, theirs[0]?.token)).body.items.length, 5);
});

test("two accounts on one phone: ending the login of one leaves the other's rows alone", async () => {
  const [[mine], [other]] = [await phonesOf(1), await phonesOf(1)];
  assert.ok(mine && other);
  const same = `set device_hash = (select device_hash from app.sessions where id = $1) where account_id = $2`;
  for (const table of ["sessions", "bound_phones"]) {
    await admin.query(`update app.${table} ${same}`, [mine.sessionId, other.accountId]);
  }
  const before = await rowsOf(admin, other.accountId);
  assert.equal((await call(LIST + "/" + mine.sessionId, mine.token, "DELETE")).status, 204);
  assert.equal((await call(LIST, mine.token)).status, 401);
  assert.deepEqual(await rowsOf(admin, other.accountId), before);
  assert.equal((await call(LIST, other.token)).status, 200);
});

test("after ending all others the access token this phone still holds says renew, never an empty list", async () => {
  const name = randomUUID();
  const mine = await member(user, name);
  await member(user, name);
  const { accessToken } = (await call("/api/v1/auth/refresh", mine.token, "POST")).body;
  const ended = await call(LIST + "/revoke", accessToken, "POST");
  assert.partialDeepStrictEqual(ended, { status: 200, body: { revoked: 1 } });
  /** @type {[string, string][]} */
  const calls = [
    [LIST, "GET"],
    [LIST + "/revoke", "POST"],
    [second.url + "/api/v1/me/draft-probes", "GET"],
    [LIST + "/" + randomUUID(), "DELETE"],
  ];
  for (const [path, method] of calls) {
    const { status, body } = await call(path, accessToken, method);
    assert.deepEqual([status, body.code, body.reason], [401, "SESSION_EXPIRED", undefined], path);
  }
  assert.equal((await call("/api/v1/auth/refresh", mine.token, "POST")).status, 200);
  assert.equal((await call(LIST, ended.body.accessToken)).body.items.length, 1);
});
