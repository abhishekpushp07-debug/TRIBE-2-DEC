// VD-121.13: a made-up token costs a public API nothing: it is refused in memory, the long login's as well as the ten-minute one's.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, test } from "node:test";
import { adminClient, cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { stage } from "../dist/test/harness.js";

await ensureTemplate();
const db = await cloneDb("falsetokens");
const { apis, phone, close, urls } = await stage(db, 1, {
  HOST: "0.0.0.0",
  TRUST_PROXY_HOPS: "1",
  ACCESS_TOKEN_KEYS: "synthetic-access-key-for-tests-000",
  SMS_PROVIDER: "http",
  RATE_LIMIT_IP_PER_MIN: "100000",
});
const admin = await adminClient(db.name);
after(async () => {
  await admin.end();
  await close();
});
const [url = ""] = urls;
const PIN = "480913";
/** The same text with one letter changed. @param {string} text @param {number} at */
const changed = (text, at) =>
  text.slice(0, at) + (text[at] === "A" ? "B" : "A") + text.slice(at + 1);
/** Every kind of token that somebody can make up. @param {{ sessionToken: string, accessToken: string }} own */
function falseTokens({ sessionToken, accessToken }) {
  const kinds = [
    () => randomBytes(32).toString("base64url"),
    (/** @type {number} */ i) => changed(sessionToken, i % sessionToken.length),
    (/** @type {number} */ i) => changed(accessToken, i % accessToken.length),
    () => randomBytes(24).toString("hex"),
  ];
  return Array.from({ length: 10_000 }, (_, i) => String(kinds[i % kinds.length]?.(i)));
}
const DOORS = ["/api/v1/me", "/api/v1/auth/refresh", "/api/v1/me/sessions/revoke"];
/** @param {string} token @param {string} path */
async function ask(token, path) {
  const headers = { authorization: `Bearer ${token}`, "idempotency-key": "k".repeat(20) };
  const reply = await fetch(url + path, { method: path === DOORS[0] ? "GET" : "POST", headers });
  await reply.arrayBuffer();
  return reply.status;
}

test("ten thousand random and changed tokens: each a 401, and none asks the session table", async () => {
  const mine = phone();
  const { body } = await mine.join(PIN);
  const list = falseTokens(body);
  const seen = new Set();
  // Whatever asks the locked table waits and ends as a 503.
  await admin.query("begin");
  await admin.query("lock table app.sessions in access exclusive mode");
  try {
    for (let from = 0; from < list.length && seen.size < 2; from += 200) {
      const batch = list
        .slice(from, from + 200)
        .map((token, i) => ask(token, String(DOORS[(from + i) % 3])));
      for (const status of await Promise.all(batch)) seen.add(status);
    }
  } finally {
    await admin.query("rollback");
  }
  assert.deepEqual(seen, new Set([401]));
  assert.equal(
    await ask(body.sessionToken, "/api/v1/auth/refresh"),
    200,
    "its own login still opens",
  );
  assert.equal(await ask(body.accessToken, "/api/v1/me"), 200);
  assert.ok(apis.every((api) => !api.logs.join().includes(body.sessionToken)));
});
