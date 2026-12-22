// VD-123 (books S25, G14): the list of phones, ending one and ending all others, on three API processes.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import pg from "pg";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { member, readAnswer, startApi } from "../dist/test/harness.js";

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
after(async () => {
  await Promise.all([api.stop(), second.stop(), third.stop()]);
  await user.end();
  await db.drop();
});
const LIST = "/api/v1/me/sessions";
/** @param {string} path On the first process, or a whole address. @param {string} [token] @param {string} [method] */
async function call(path, token, method = "GET") {
  const auth = token === undefined ? {} : { authorization: "Bearer " + token };
  const headers = { ...auth, "idempotency-key": randomUUID() };
  return readAnswer(await fetch(new URL(path, api.url), { method, headers }));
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
  const fields = ["createdAt", "current", "device", "id", "lastSeenOn", "newer", "shared"];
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

test("a phone that is ended is refused by every process within five seconds, with its access token too", async () => {
  const owner = randomUUID();
  const [mine, other] = [await member(user, owner), await member(user, owner)];
  const { accessToken } = (await call("/api/v1/auth/refresh", other.token, "POST")).body;
  const all = [api.url, second.url, third.url];
  for (const url of all) assert.equal((await call(url + LIST, accessToken)).status, 200);
  assert.equal((await call(LIST + "/" + other.sessionId, mine.token, "DELETE")).status, 204);
  const started = performance.now();
  const waits = await Promise.all(
    all.map(async (url) => {
      for (;;) {
        const { status, body } = await call(url + "/api/v1/me", accessToken);
        const ms = performance.now() - started;
        if (status === 401) return { ms, reason: body.reason };
        assert.ok(ms < 5_000, "still open after five seconds");
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }),
  );
  const ms = waits.map((wait) => Math.round(wait.ms));
  console.log(JSON.stringify({ evidence: "ms until each process refuses an ended phone", ms }));
  assert.deepEqual(new Set(waits.map((wait) => wait.reason)), new Set(["ended"]));
});

test("another account's five phones and a thousand made-up ids: the same 404, and nothing ends", async () => {
  const [mine, name] = [await member(user), randomUUID()];
  const theirs = [];
  for (let i = 0; i < 5; i++) theirs.push(await member(user, name));
  const { accessToken } = (await call("/api/v1/auth/refresh", mine.token, "POST")).body;
  const ids = [...theirs.map((one) => one.sessionId), ...Array.from({ length: 1000 }, randomUUID)];
  const answers = new Set();
  for (const id of ids) {
    const { status, body } = await call(LIST + "/" + id, accessToken, "DELETE");
    answers.add(JSON.stringify({ status, body }));
  }
  assert.equal(answers.size, 1);
  assert.match(String([...answers][0]), /"status":404/u);
  const left = (await call(LIST, theirs[0]?.token)).body.items;
  assert.equal(left.length, 5);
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
