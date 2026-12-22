// VD-721, VD-722: staff have a login of their own; a role needs two admins and ends; nobody touches their own.
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { served } from "../../../db/test/safety-api.ts";
import { shown } from "../../../db/test/safety-kit.ts";
import { MAY } from "../dist/src/drama/safety/staff.js";
import { codeAt } from "../dist/src/drama/safety/totp.js";
import { OPERATIONS } from "../dist/src/openapi.js";

const { db, api, call, twin, close } = await served("staff");
after(close);
const PASSWORD = "correct horse battery";
const now = () => Math.floor(Date.now() / 30_000);

/** What an authenticator app reads from the QR code. @param {string} address */
function secretOf(address) {
  const letters = new URL(address).searchParams.get("secret") ?? "";
  const bits = Array.from(letters, (l) =>
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(l).toString(2).padStart(5, "0"),
  ).join("");
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => Number.parseInt(b, 2)));
}
/** A member with a name and a password, as an admin's invitation makes one. */
async function member() {
  const [boss, who] = [await db.staff("admin"), await db.person()];
  const name = `m${who.id.replaceAll("-", "").slice(20)}`;
  const invite = await call("POST /staff/members", { accountId: who.id, name }, boss);
  assert.equal(invite.status, 201);
  const body = { invite: invite.body.invite, password: PASSWORD };
  const made = await call("POST /me/staff", body, who);
  assert.equal(made.status, 201);
  return { boss, who, name, invite: body, secret: secretOf(String(made.body.otpauth)) };
}
/** @param {string} name @param {string} password @param {string} code */
const login = (name, password, code) => call("POST /staff/login", { name, password, code });

test("the authenticator codes are those of RFC 6238", () => {
  const secret = Buffer.from("12345678901234567890").toString("hex");
  /** @param {number} t */
  const at = (t) => codeAt(Buffer.from(secret, "hex"), Math.floor(t / 30));
  assert.deepEqual([at(59), at(1111111109), at(20000000000)], ["287082", "081804", "353130"]);
});

test("name, password and a fresh code open one staff session, and a code works once", async () => {
  const { who, name, invite, secret } = await member();
  const code = codeAt(secret, now());
  assert.equal((await login(name, PASSWORD, "000000")).status, 401);
  assert.equal((await login(name, "wrong password 1", code)).status, 401);
  assert.equal((await call("POST /staff/login", { name, password: PASSWORD })).status, 400);
  const good = await login(name, PASSWORD, code);
  assert.equal(good.status, 200);
  assert.equal((await login(name, PASSWORD, code)).status, 401, "the same code again");
  const staff = { token: String(good.body.token) };
  // No role yet: the door is open, every page is closed. The app itself does not know the staff session.
  assert.equal((await call("GET /staff/cases", null, staff)).status, 403);
  for (const path of ["/me/reports", "/me/notices", "/me/standing", "/me/exports", "/me/deletion"])
    assert.equal((await call(`GET ${path}`, null, staff)).status, 401, path);
  assert.equal((await call("GET /staff/cases", null, who)).status, 404);
  assert.equal((await call("POST /staff/logout", {}, staff)).status, 200);
  assert.equal((await call("GET /staff/cases", null, staff)).status, 401);
  assert.equal((await call("POST /me/staff", invite, who)).status, 404, "an invitation works once");
  const [row] = await db.admin(
    "select password_hash, encode(totp, 'escape') as totp from app.staff_members where account_id = $1",
    [who.id],
  );
  assert.match(String(row?.password_hash), /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  assert.doesNotMatch(
    JSON.stringify(row) + api.logs.join(),
    new RegExp(`${PASSWORD}|${secret.toString("hex")}`),
  );
});

test("five wrong tries over two processes lock the name for 15 minutes, and the answer never says so", async () => {
  const [{ name, secret }, other] = [await member(), await twin()];
  const bad = { name, password: "wrong password 1", code: "123456" };
  const wrong = await Promise.all(
    Array.from({ length: 5 }, (_, i) =>
      (i % 2 === 0 ? call : other.call)("POST /staff/login", bad),
    ),
  );
  const [until] = await db.admin(
    "select extract(epoch from locked_until - now()) / 60 as minutes from app.staff_members where name = $1",
    [name],
  );
  assert.ok(Number(until?.minutes) > 14 && Number(until?.minutes) <= 15);
  const unknown = await login("nobody.here", PASSWORD, "123456");
  const code = codeAt(secret, now());
  const locked = await login(name, PASSWORD, code);
  const bodies = [...wrong, unknown, locked].map(shown);
  assert.deepEqual([...new Set(bodies)].length, 1, bodies.join());
  assert.equal(locked.status, 401);
  const rings = [...api.logs, ...other.api.logs].filter((l) => l.includes("staff_locked"));
  assert.equal(rings.length, 1);
  await db.admin("update app.staff_members set locked_until = now() where name = $1", [name]);
  assert.equal((await login(name, PASSWORD, code)).status, 200);
});

test("a role is asked by one admin and given by another, never to oneself, for 90 days at most", async () => {
  const { boss, who } = await member();
  const [second, plain] = [await db.staff("admin"), await db.staff("senior")];
  const ask = { accountId: who.id, role: "reviewer", days: 90 };
  assert.equal((await call("POST /staff/roles", { ...ask, days: 91 }, boss)).status, 400);
  assert.equal((await call("POST /staff/roles", ask, plain)).status, 403);
  assert.equal(
    (await call("POST /staff/roles", { ...ask, accountId: boss.id, role: "senior" }, boss)).status,
    403,
  );
  const asked = await call("POST /staff/roles", ask, boss);
  assert.equal(asked.status, 201);
  const approve = `POST /staff/roles/${String(asked.body.id)}/approve`;
  assert.equal((await call(approve, {}, boss)).status, 403, "the one who asked");
  assert.equal((await call(approve, {}, second)).status, 200);
  assert.equal((await call(approve, {}, second)).status, 409);
  const mine = await call(
    "POST /staff/roles",
    { accountId: second.id, role: "senior", days: 9 },
    boss,
  );
  assert.equal(
    (await call(`POST /staff/roles/${String(mine.body.id)}/approve`, {}, second)).status,
    403,
  );
  const byHand =
    "update app.staff_roles set approved_by = asked_by, starts_at = now(), ends_at = now() + interval '1 day' where id = $1";
  await assert.rejects(db.admin(byHand, [mine.body.id]), { code: "23514" });
});

test("a role that was given ends at one admin's word, and every step is in the log", async () => {
  const { boss, who } = await member();
  const [second, plain] = [await db.staff("admin"), await db.staff("senior")];
  const asked = await call(
    "POST /staff/roles",
    { accountId: who.id, role: "senior", days: 5 },
    boss,
  );
  await call(`POST /staff/roles/${String(asked.body.id)}/approve`, {}, second);
  const list = JSON.stringify((await call("GET /staff/roles", null, boss)).body);
  assert.match(list, new RegExp(who.id));
  const end = `DELETE /staff/roles/${String(asked.body.id)}`;
  assert.equal((await call(end, null, plain)).status, 403);
  assert.equal((await call(end, null, second)).status, 200);
  assert.equal((await call(end, null, second)).status, 409);
  const log = await db.admin(
    "select act, reason from app.staff_log where subject = $1 and not refused order by at, id",
    [who.id],
  );
  assert.deepEqual(
    log.map((r) => r.act),
    ["member.invite", "member.enrol", "role.ask", "role.give", "role.end"],
  );
});

test("an admin ends every session of a member who lost the laptop", async () => {
  const [boss, lost] = [await db.staff("admin"), await db.staff("reviewer")];
  const open = [lost.token, "b".repeat(43), "c".repeat(43)];
  for (const token of open.slice(1))
    await db.admin("insert into app.staff_sessions (account_id, token_hash) values ($1, $2)", [
      lost.id,
      createHash("sha256").update(token).digest(),
    ]);
  /** What each of the three laptops gets. */
  const tries = async () => {
    const all = open.map((token) => call("GET /staff/cases", null, { token }));
    return (await Promise.all(all)).map((r) => r.status);
  };
  assert.deepEqual(await tries(), [200, 200, 200]);
  const end = `DELETE /staff/members/${lost.id}/sessions`;
  assert.equal((await call(end, null, lost)).status, 403);
  assert.equal((await call(end, null, boss)).status, 200);
  assert.deepEqual(await tries(), [401, 401, 401]);
});

test("the first two admins come from one command that works once, and no route makes one", async () => {
  const [a, b] = [await db.person(), await db.person()];
  const sql = "select app.first_admins($1, 'first.one', $2, $3, 'first.two', $4) as made";
  const args = [a.id, Buffer.alloc(32, 1), b.id, Buffer.alloc(32, 2)];
  await assert.rejects(db.as(a.id, sql, args), { code: "42501" });
  await assert.rejects(db.worker(sql, args), { code: "TS004" }, "staff exist already");
});

const id = randomUUID();
/** A valid body per route: only then does the role decide. @type {Record<string, object>} */
const bodies = {
  openCase: { kind: "drama", id, category: "court_order" },
  claimCase: { version: 1 },
  decideCase: { version: 1, decision: "no_breach" },
  outsideCase: { version: 1, state: "filed" },
  liftRestriction: { why: "TEST" },
  undoHides: { caseIds: [id] },
  decideAppeal: { outcome: "upheld" },
  enterOrder: { kind: "drama", id, receivedAt: "2026-12-22T10:00:00Z" },
  addPaper: { sha256: "0".repeat(64), bytes: 1, type: "application/pdf" },
  labelDrama: { ai: true, reason: "own_look" },
  publishRules: { scope: "community", en: "x", hi: "x" },
  rateDrama: { rating: "UA16", descriptors: ["violence"] },
  saveDuty: { month: "2099-01", days: [] },
  setLegalHold: { kind: "drama", id, reason: "test", reviewOn: "2099-01-01" },
  inviteStaff: { accountId: id, name: "some.name" },
  askStaffRole: { accountId: id, role: "reviewer", days: 1 },
  takeOutWord: { text: "naam", reason: "misleads" },
};

/** @param {(typeof OPERATIONS)[number]} o */
function routeOf({ method, path, operationId }) {
  const query = operationId === "listDuty" ? "?month=2099-01" : "";
  return `${method.toUpperCase()} ${path.replace("/api/v1", "").replaceAll(/\{\w+\}/g, id)}${query}`;
}

test("every staff route has its line in the table of roles, and each role gets what the line says", async () => {
  const routes = OPERATIONS.filter(({ path }) => path.startsWith("/api/v1/staff/"));
  const ids = routes
    .map((o) => o.operationId)
    .filter((id) => id !== "staffLogin" && id !== "staffLogout");
  assert.deepEqual(ids.sort(), Object.keys(MAY).sort());
  assert.ok(ids.includes("undoHides"), "an attack's hides are undone in one act");
  const everyone = {
    reviewer: await db.staff("reviewer"),
    senior: await db.staff("senior"),
    child_safety: await db.staff("child_safety"),
    admin: await db.staff("admin"),
    editor: await db.staff("editor"),
  };
  const [ended, viewer] = [await db.staff("senior", "admin"), await db.person()];
  await db.admin("update app.staff_roles set ended_at = now() where account_id = $1", [ended.id]);
  for (const o of routes.filter((r) => r.operationId in MAY)) {
    const line = Object.entries(MAY).find(([id]) => id === o.operationId)?.[1];
    const route = routeOf(o);
    const body = o.method === "post" ? (bodies[o.operationId] ?? {}) : null;
    for (const [role, who] of Object.entries(everyone)) {
      const r = await call(route, body, who);
      const open = line?.roles.some((x) => x === role) ?? false;
      // An open page may still find nothing or miss a field; a closed one always answers 403.
      assert.equal(r.status === 403, !open, `${o.operationId} as ${role}: ${String(r.status)}`);
    }
    const others = [await call(route, body, ended), await call(route, body, viewer)];
    assert.deepEqual(
      others.map((r) => r.status),
      [403, 404],
      `${o.operationId} with an ended role and with none`,
    );
  }
});

test("without a live staff session the database shows staff nothing", async () => {
  const s = await db.staff("senior", "child_safety", "admin");
  await db.report((await db.drama()).id, "violence");
  assert.ok((await db.as(s.id, "select id from app.cases")).length > 0);
  await db.admin("update app.staff_sessions set ended_at = now() where account_id = $1", [s.id]);
  assert.deepEqual(await db.as(s.id, "select id from app.cases"), []);
  for (const table of ["staff_members", "staff_sessions", "staff_log"])
    await assert.rejects(db.as(s.id, `select * from app.${table}`), { code: "42501" });
});
