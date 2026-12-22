// VD-913.07: who may see the live page, what the staff log keeps of it, and what nobody can read out of it. The routes come from
// the contract, so a new one is asked by every kind of person without a change here.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { liveLab, onDuty } from "../../../db/test/live-lab.ts";
import { owned } from "../../../db/test/safety-kit.ts";
import { OPERATIONS } from "../dist/src/openapi.js";

const lab = await liveLab("live_access");
const { db, call, close } = lab;
after(close);
const ROUTES = OPERATIONS.filter(({ path }) => path.startsWith("/api/v1/staff/live"));
/** @param {{method: string, path: string}} route */
const lineOf = ({ method, path }) => `${method.toUpperCase()} ${path.replace("/api/v1", "")}`;
/** @param {{method: string}} route */
const bodyOf = ({ method }) => (method === "post" ? {} : null);
/** The rows the staff log has of one person, oldest first. @param {string} id */
const logOf = (id) =>
  db.admin("select act, reason, refused from app.staff_log where staff_id = $1 order by at, id", [
    id,
  ]);
/** Ends every session of one person, in the app and at the desk. @param {{id: string}} who */
async function end({ id }) {
  await db.admin("update app.sessions set revoked_at = now() where account_id = $1", [id]);
  await db.admin("update app.staff_sessions set ended_at = now() where account_id = $1", [id]);
}
/** @param {string} id */
const endRoles = (id) =>
  db.admin("update app.staff_roles set ended_at = now() where account_id = $1", [id]);

test("every kind of person calls every route of the page: two roles see it, everybody else is refused by the right code", async () => {
  assert.ok(ROUTES.length >= 3, "the contract names the routes of the page");
  const [creator, second] = [await owned(db), await owned(db)];
  const [ended, left] = [await db.person(), await db.staff("senior")];
  await Promise.all([ended, left].map(end));
  const late = await db.staff("senior");
  await endRoles(late.id);
  const inApp = await db.staff("senior");
  /** @type {[string, {token?: string, ticket?: string}, number][]} */
  const people = [
    ["guest", { ticket: "a-guest" }, 401],
    ["viewer", await db.person(), 404],
    ["second viewer", await db.person(), 404],
    ["creator", creator.owner, 404],
    ["second creator", second.owner, 404],
    ["ended session", ended, 401],
    ["ended staff session", left, 401],
    ["staff with the app's own session", { token: inApp.viewer }, 404],
    ["staff without a role", await db.staff(), 403],
    ["staff with other roles", await db.staff("reviewer", "child_safety"), 403],
    ["staff whose role has ended", late, 403],
  ];
  for (const [kind, who, status] of people)
    for (const route of ROUTES) {
      const answer = await call(lineOf(route), bodyOf(route), who);
      assert.equal(answer.status, status, `${kind}: ${lineOf(route)}`);
      const given = ["figures", "pass", "rows"].filter((key) => key in answer.body);
      assert.deepEqual(given, [], kind);
    }
  for (const role of ["senior", "admin"]) {
    const staff = await onDuty(lab, role);
    for (const route of ROUTES) {
      const answer = await call(lineOf(route), bodyOf(route), staff);
      assert.ok([200, 201].includes(answer.status), `${role}: ${lineOf(route)}`);
      assert.match(String(answer.cache), /no-store/);
    }
  }
});

test("each opening is one row of the staff log, a refused one too, and nothing is read before the opening", async () => {
  const [staff, plain] = [await db.staff("senior"), await db.staff("reviewer")];
  assert.equal((await call("GET /staff/live", null, staff)).status, 409, "before the opening");
  assert.equal((await call("POST /staff/live", {}, staff)).status, 201);
  for (let i = 0; i < 3; i++)
    assert.equal((await call("GET /staff/live", null, staff)).status, 200);
  const opened = (await logOf(staff.id)).filter((row) => row.act === "live.open");
  assert.deepEqual(opened, [{ act: "live.open", reason: "opened", refused: false }]);
  assert.equal((await call("POST /staff/live", {}, plain)).status, 403);
  const refused = { act: "staff.refused", reason: "openLive_FORBIDDEN", refused: true };
  assert.deepEqual(await logOf(plain.id), [refused]);
  await endRoles(staff.id);
  const after = await call("GET /staff/live", null, staff);
  assert.equal(after.status, 403, "the role ended while the page was open");
});
