// VD-702, VD-715, VD-721, VD-722 through the API: who may enter, what they see first, and what is written down.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { caller, lab } from "../../../db/test/safety-kit.ts";
import { startApi } from "../dist/test/harness.js";

/** @type {import("../../../db/test/safety-kit.ts").Lab} */
let db;
/** @type {import("../dist/test/harness.js").Api} */
let api;
/** @type {import("../../../db/test/safety-kit.ts").Call} */
let call;
before(async () => {
  db = await lab("cases");
  api = await startApi({
    DATABASE_URL: db.urls.app_user,
    SAFETY_KEY: "11".repeat(32),
    API_ENABLE_TEST_PROBE: "0",
  });
  call = caller(api.url);
});
after(async () => {
  await api.stop();
  await db.close();
});
/** @param {string} category @param {object} [more] */
async function reported(category, more = {}) {
  const d = await db.drama();
  const r = await call("POST /public/reports", {
    kind: "drama",
    id: d.id,
    category,
    text: "x",
    ...more,
  });
  assert.equal(r.status, 201);
  const [c] = await db.admin("select id from app.cases where target_id = $1", [d.id]);
  return { drama: d, receipt: String(r.body.receipt), id: String(c?.id) };
}

/** @param {string} id @param {string} drama @returns {[string, object | null][]} */
const doors = (id, drama) => [
  ["GET /staff/cases", null],
  [`GET /staff/cases/${id}`, null],
  [`POST /staff/cases/${id}/claim`, { version: 1 }],
  [`POST /staff/cases/${id}/decide`, { version: 1, decision: "no_breach" }],
  [`POST /staff/cases/${id}/outside`, { version: 1, state: "filed" }],
  ["POST /staff/cases", { kind: "drama", id: drama, category: "court_order" }],
];

test("staff pages need a staff role, a session of one's own and a recent sign-in", async () => {
  const c = await reported("violence");
  const [plain, shared, stale, gone] = [
    await db.person(),
    await db.staff("reviewer"),
    await db.staff("reviewer"),
    await db.staff("reviewer"),
  ];
  await db.admin("update app.sessions set shared = true where account_id = $1", [shared.id]);
  await db.admin(
    "update app.sessions set created_at = now() - interval '13 hours' where account_id = $1",
    [stale.id],
  );
  await db.admin(
    "update app.staff_roles set starts_at = now() - interval '2 days', ends_at = now() - interval '1 minute' where account_id = $1",
    [gone.id],
  );
  for (const [route, body] of doors(c.id, c.drama.id)) {
    assert.equal((await call(route, body)).status, 401, route);
    const tries = [plain, shared, stale, gone].map((p) => call(route, body, p));
    const got = (await Promise.all(tries)).map((r) => r.status);
    assert.deepEqual(got, [403, 403, 403, 403], route);
  }
  // Someone whose role has ended leaves a trace; a stranger's knock does not fill the log.
  const knocks = await db.admin(
    "select distinct actor_ref as who from app.audit_log where action = 'staff.refused'",
  );
  const expected = [shared.id, stale.id, gone.id].sort();
  assert.deepEqual(knocks.map((k) => String(k.who)).sort(), expected);
});

test("a staff session that was ended opens nothing", async () => {
  const staff = await db.staff("reviewer");
  assert.equal((await call("GET /staff/cases", null, staff)).status, 200);
  await db.admin("update app.sessions set revoked_at = now() where account_id = $1", [staff.id]);
  assert.equal((await call("GET /staff/cases", null, staff)).status, 401);
});

test("the list shows what is due first; a reviewer claims, decides, and the reporter sees the state", async () => {
  const [late, soon] = [await reported("spam"), await reported("intimate_image")];
  const staff = await db.staff("reviewer");
  const list = JSON.stringify((await call("GET /staff/cases", null, staff)).body.items);
  assert.match(list, new RegExp(`${soon.id}.*${late.id}`));
  /** @param {string} step @param {object} body */
  const act = (step, body) => call(`POST /staff/cases/${late.id}/${step}`, body, staff);
  const claimed = await act("claim", { version: 1 });
  assert.deepEqual([claimed.status, claimed.body], [200, { version: 2 }]);
  assert.equal((await call(`GET /public/reports/${late.receipt}`)).body.state, "in_review");
  assert.equal((await act("decide", { version: 1, decision: "no_breach" })).status, 412);
  assert.equal((await act("decide", { version: 2, decision: "burn" })).status, 400);
  assert.equal((await act("decide", { version: 2, decision: "no_breach" })).status, 200);
  assert.equal((await act("decide", { version: 3, decision: "no_breach" })).status, 409);
  assert.equal((await call(`GET /public/reports/${late.receipt}`)).body.state, "decided");
});

test("the file shows the contact to its reader only, writes who looked, and no log line holds the words", async () => {
  const c = await reported("privacy", { text: "marker-words-31", contact: "who@example.invalid" });
  const staff = await db.staff("reviewer");
  const file = await call(`GET /staff/cases/${c.id}`, null, staff);
  assert.equal(file.status, 200);
  assert.match(
    JSON.stringify(file.body),
    /marker-words-31.*who@example\.invalid|who@example\.invalid.*marker-words-31/,
  );
  const seen = await db.admin(
    "select action, actor_ref, detail::text as detail from app.audit_log where subject = $1",
    [c.id],
  );
  assert.deepEqual(seen, [{ action: "case.read", actor_ref: staff.id, detail: "{}" }]);
  assert.doesNotMatch(api.logs.join("\n"), /marker-words|example\.invalid/);
  assert.equal((await call("GET /staff/cases/not-an-id", null, staff)).status, 404);
});

test("a court order is opened by staff with its 3 hour clock", async () => {
  const [d, staff] = [await db.drama(), await db.staff("senior")];
  const made = await call(
    "POST /staff/cases",
    { kind: "drama", id: d.id, category: "court_order" },
    staff,
  );
  assert.equal(made.status, 201);
  const [c] = await db.admin(
    "select category, extract(epoch from due_at - opened_at)::int as s from app.cases where id = $1",
    [made.body.id],
  );
  assert.deepEqual(c, { category: "court_order", s: 3 * 3600 });
});
