// The front door on a real API: which requests may reach PostgreSQL, and how long an ended phone still reads.
// A lock on app.sessions stands in for "no database": whatever still answers at once did not ask it.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import pg from "pg";
import { cloneDb, adminClient, ensureTemplate } from "../../../db/testdb.mjs";
import { member, startApi } from "../dist/test/harness.js";

await ensureTemplate();
const db = await cloneDb("door");
const user = new pg.Pool({ connectionString: db.urls.app_user, max: 2 });
const admin = await adminClient(db.name);
const LIMIT = 20;
/** @type {import("../dist/test/harness.js").Api} */
let api;
let hosts = 0;

before(async () => {
  api = await startApi({
    DATABASE_URL: db.urls.app_user,
    RATE_LIMIT_IP_PER_MIN: String(LIMIT),
    RATE_LIMIT_PER_MIN: "30",
  });
});
after(async () => {
  await api.stop();
  await user.end();
  await admin.end();
  await db.drop();
});

/**
 * One request from its own address unless `from` names one.
 * @param {string} path
 * @param {{ token?: string, method?: string, from?: string }} [options]
 */
async function call(path, { token, method = "GET", from } = {}) {
  hosts += 1;
  /** @type {Record<string, string>} */
  const headers = { "x-forwarded-for": from ?? `198.51.100.${String(hosts % 250)}` };
  if (token !== undefined) headers.authorization = `Bearer ${token}`;
  if (method === "POST") headers["idempotency-key"] = randomBytes(12).toString("hex");
  const response = await fetch(api.url + path, { method, headers });
  /** @type {unknown} */
  const body = await response.json();
  assert.ok(typeof body === "object" && body !== null);
  /** @param {string} name */
  const field = (name) => String(Reflect.get(body, name));
  return { status: response.status, field };
}
/** @param {string} token */
const refresh = (token) => call("/api/v1/auth/refresh", { token, method: "POST" });

/** @param {() => Promise<void>} action */
async function withoutSessions(action) {
  await admin.query("begin");
  await admin.query("lock table app.sessions in access exclusive mode");
  try {
    await action();
  } finally {
    await admin.query("rollback");
  }
}

test("a flood of random tokens stops at the address limit, before the database", async () => {
  const from = "203.0.113.5";
  const random = () => randomBytes(32).toString("base64url");
  const flood = (/** @type {number} */ n) =>
    Promise.all(Array.from({ length: n }, () => call("/api/v1/me", { token: random(), from })));
  assert.deepEqual(new Set((await flood(LIMIT)).map((r) => r.status)), new Set([401]));
  await withoutSessions(async () => {
    // The table is locked: a call that asked it would wait, and end as a 503.
    assert.deepEqual(new Set((await flood(200)).map((r) => r.status)), new Set([429]));
  });
  const { token } = await member(user);
  assert.equal((await call("/api/v1/me", { token })).status, 200, "another address is served");
});

test("a refresh gives a ten-minute access token that is checked without the database", async () => {
  const { token, accountId } = await member(user);
  const fresh = await refresh(token);
  assert.equal(fresh.status, 200);
  const life = Date.parse(fresh.field("accessExpiresAt")) - Date.now();
  assert.ok(life > 590_000 && life <= 600_000, String(life));
  const access = fresh.field("accessToken");
  const forged = access.slice(0, -4) + (access.endsWith("AAAA") ? "BBBB" : "AAAA");
  await withoutSessions(async () => {
    const me = await call("/api/v1/me", { token: access });
    assert.equal(me.status, 200);
    assert.equal(me.field("accountId"), accountId);
    const refused = await call("/api/v1/me", { token: forged });
    assert.equal(refused.status, 401);
    assert.equal(refused.field("code"), "SESSION_EXPIRED");
  });
  assert.equal((await refresh(access)).status, 401, "an access token never renews itself");
  assert.equal((await call("/api/v1/auth/refresh", { method: "POST" })).status, 401);
  assert.equal(api.logs.join("\n").includes(access), false);
});

test("an ended phone: strict commands refuse at once, reads within five seconds", async () => {
  const name = randomUUID();
  const kept = await member(user, name);
  const lost = await member(user, name);
  assert.equal(kept.accountId, lost.accountId);
  const access = (await refresh(lost.token)).field("accessToken");
  assert.equal(
    (await call("/api/v1/me/session/end", { token: lost.token, method: "POST" })).status,
    200,
  );

  const strict = await call("/api/v1/me/sessions/revoke", { token: access, method: "POST" });
  assert.equal(strict.status, 401);
  assert.equal(strict.field("code"), "SESSION_EXPIRED");
  assert.equal((await refresh(lost.token)).status, 401);
  await new Promise((resolve) => setTimeout(resolve, 3_500));
  assert.equal((await call("/api/v1/me", { token: access })).status, 401);

  const others = await call("/api/v1/me/sessions/revoke", { token: kept.token, method: "POST" });
  assert.equal(others.status, 200);
  const renewed = others.field("accessToken");
  assert.equal(
    (await call("/api/v1/me/sessions/revoke", { token: renewed, method: "POST" })).status,
    200,
  );
});

test("an access token opens its own account only", async () => {
  const [one, two] = [await member(user), await member(user)];
  const access = (await refresh(one.token)).field("accessToken");
  assert.equal((await call("/api/v1/me", { token: access })).field("accountId"), one.accountId);
  assert.notEqual(one.accountId, two.accountId);
});

test("signed-in reads count per account, not per address", async () => {
  const from = "203.0.113.9";
  const access = await Promise.all(
    [await member(user), await member(user)].map(async (m) =>
      (await refresh(m.token)).field("accessToken"),
    ),
  );
  for (const [index, token] of access.entries()) {
    const reads = await Promise.all(
      Array.from({ length: 29 }, () => call("/api/v1/me", { token, from })),
    );
    assert.deepEqual(
      new Set(reads.map((r) => r.status)),
      new Set([200]),
      `account ${String(index)}`,
    );
  }
  const [first] = access;
  assert.equal((await call("/api/v1/me", { token: String(first), from })).status, 429);
});

test("public and beacon paths have no address limit; sign-in paths keep one", async () => {
  const from = "203.0.113.11";
  const token = randomBytes(32).toString("base64url");
  const open = await Promise.all(
    Array.from({ length: 5 * LIMIT }, (_, i) =>
      i % 2 === 0
        ? call("/api/v1/public/none", { from, token })
        : call("/api/v1/beacons", { from, method: "POST" }),
    ),
  );
  assert.deepEqual(new Set(open.map((r) => r.status)), new Set([404]));
  // One household has one /64 of IPv6 addresses, and a route also matches in capitals.
  const guarded = await Promise.all(
    Array.from({ length: LIMIT + 5 }, (_, i) =>
      call(i % 2 === 0 ? "/api/v1/auth/start" : "/API/v1/Auth/start/", {
        method: "POST",
        from: `2001:db8:0:7::${i.toString(16)}`,
      }),
    ),
  );
  assert.equal(guarded.filter((r) => r.status === 429).length, 5);
  assert.equal(guarded.filter((r) => r.status === 400).length, LIMIT);
});

test("junk at the sign-in doors and a crowd of refreshes do not use up each other's budget", async () => {
  const from = "203.0.113.13";
  const { token } = await member(user);
  const many = (/** @type {() => ReturnType<typeof call>} */ one, length = LIMIT + 5) =>
    Promise.all(Array.from({ length }, one));
  const junk = await many(() => call("/api/v1/auth/start", { from, method: "POST" }));
  assert.equal(junk.filter((r) => r.status === 429).length, 5);
  const refresh = () => call("/api/v1/auth/refresh", { token, from, method: "POST" });
  // More than the budget in all; it bounds only how many are looked up at one moment.
  const renewed = [...(await many(refresh, 14)), ...(await many(refresh, 14))];
  assert.deepEqual(new Set(renewed.map((r) => r.status)), new Set([200]));
  const random = () => call("/api/v1/me", { token: randomBytes(32).toString("base64url"), from });
  assert.equal((await many(random)).filter((r) => r.status === 401).length, LIMIT);
  assert.equal((await refresh()).status, 429, "nobody is looked up before the count");
});
