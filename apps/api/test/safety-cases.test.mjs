// VD-702, VD-715, VD-721, VD-722 through the API: who may enter, what they see first, and what is written down.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { served } from "../../../db/test/safety-api.ts";

const { db, api, call, close } = await served("cases");
after(close);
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
  const ticket = { receipt: r.body.receipt, code: r.body.code };
  return { drama: d, ticket, id: String(c?.id) };
}

/** @param {string} id @param {string} drama @returns {[string, object | null][]} */
const doors = (id, drama) => [
  ["GET /staff/cases", null],
  [`GET /staff/cases/${id}`, null],
  [`POST /staff/cases/${id}/claim`, { version: 1 }],
  [`POST /staff/cases/${id}/decide`, { version: 1, decision: "no_breach" }],
  [`POST /staff/cases/${id}/outside`, { version: 1, state: "not_needed" }],
  ["POST /staff/cases", { kind: "drama", id: drama, category: "court_order" }],
];

test("staff pages open to a live staff session with a live role; the app's own session finds nothing there", async () => {
  const c = await reported("violence");
  const [plain, idle, old, out, gone] = [
    await db.person(),
    ...(await Promise.all([1, 2, 3, 4].map(() => db.staff("reviewer")))),
  ];
  const seen = "update app.staff_sessions set seen_at = now() - interval '30 minutes 1 second'";
  await db.admin(`${seen} where account_id = $1`, [idle?.id]);
  const made = "update app.staff_sessions set created_at = now() - interval '12 hours 1 second'";
  await db.admin(`${made} where account_id = $1`, [old?.id]);
  await db.admin("update app.staff_sessions set ended_at = now() where account_id = $1", [out?.id]);
  await db.admin(
    "update app.staff_roles set starts_at = now() - interval '2 days', ends_at = now() - interval '1 minute' where account_id = $1",
    [gone?.id],
  );
  for (const [route, body] of doors(c.id, c.drama.id)) {
    assert.equal((await call(route, body)).status, 401, route);
    const tries = [plain, idle, old, out, gone].map((p) => call(route, body, p));
    const got = (await Promise.all(tries)).map((r) => r.status);
    assert.deepEqual(got, [404, 401, 401, 401, 403], route);
  }
  const knocks = await db.admin("select distinct staff_id from app.staff_log where refused");
  assert.deepEqual(knocks, [{ staff_id: gone?.id }]);
});

test("a role taken away between two calls closes the next one", async () => {
  const staff = await db.staff("reviewer");
  assert.equal((await call("GET /staff/cases", null, staff)).status, 200);
  await db.admin("update app.staff_roles set ended_at = now() where account_id = $1", [staff.id]);
  assert.equal((await call("GET /staff/cases", null, staff)).status, 403);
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
  assert.equal((await call("POST /public/reports/state", late.ticket)).body.state, "in_review");
  assert.equal((await act("decide", { version: 1, decision: "no_breach" })).status, 412);
  assert.equal((await act("decide", { version: 2, decision: "burn" })).status, 400);
  assert.equal((await act("decide", { version: 2, decision: "no_breach" })).status, 200);
  assert.equal((await act("decide", { version: 3, decision: "no_breach" })).status, 409);
  const end = await call("POST /public/reports/state", late.ticket);
  assert.deepEqual([end.body.state, end.body.result], ["decided", "kept"]);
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
    "select act, staff_id, reason, refused from app.staff_log where case_id = $1",
    [c.id],
  );
  assert.deepEqual(seen, [
    { act: "case.read", staff_id: staff.id, reason: "privacy", refused: false },
  ]);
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
