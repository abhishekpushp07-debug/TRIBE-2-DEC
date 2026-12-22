// VD-715.08: the report to the authorities is a fact of its own. No decision marks it done, a late one is named, and the sheet
// holds every field the forms ask for.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { caseOf, confirmed, decide, shift } from "../../../db/test/child-kit.ts";
import { served } from "../../../db/test/safety-api.ts";
import { owned, rowsOf } from "../../../db/test/safety-kit.ts";

const { db, call, close } = await served("childfiling");
after(close);
/** @param {{ token: string }} who */
const owed = async (who) => rowsOf((await call("GET /staff/filings", null, who)).body.items);

test("a case that is closed without a filing stands in the list of what is owed, late after 24 hours, until a person writes the number", async () => {
  const { d, keeper, found } = await confirmed(db);
  const [mine = {}, ...rest] = await owed(keeper);
  const { dueAt, decidedAt, ...card } = mine;
  const said = { id: found.id, kind: "drama", targetId: d.id, state: "to_file", late: false };
  assert.deepEqual([card, ...rest], [said]);
  assert.equal(Date.parse(String(dueAt)) - Date.parse(String(decidedAt)), 24 * 3_600_000);
  await db.admin("update app.cases set outside_due = now() - interval '1 minute' where id = $1", [
    found.id,
  ]);
  assert.equal((await owed(keeper))[0]?.late, true);

  const route = `POST /staff/cases/${String(found.id)}/outside`;
  const { version } = await caseOf(db, found.id);
  const number = { route: "cybercrime", number: "31912250012345" };
  assert.equal((await call(route, { version, state: "filed" }, keeper)).status, 400);
  assert.equal((await call(route, { version, state: "to_file", ...number }, keeper)).status, 400);
  assert.equal((await call(route, { version, state: "filed", ...number }, keeper)).status, 200);
  assert.deepEqual(await owed(keeper), []);
  const row = await caseOf(db, found.id);
  assert.deepEqual(
    [row.outside, row.outside_by, row.outside_route, row.outside_number],
    ["filed", keeper.id, "cybercrime", "31912250012345"],
  );
  assert.ok(row.outside_at instanceof Date);
  const again = { version: row.version, state: "not_needed" };
  assert.equal((await call(route, again, keeper)).status, 409, "what was filed stays filed");
  const byHand = "update app.cases set outside = 'filed' where id = $1";
  const other = await confirmed(db);
  await assert.rejects(db.admin(byHand, [other.found.id]), { code: "23514" });
});

test("a case that a person clears still asks for the word that no report is needed", async () => {
  const keeper = await db.staff("child_safety");
  const { id } = await db.report((await db.drama()).id, "child_safety");
  assert.equal((await owed(keeper)).filter((c) => c.id === id).length, 0, "not while it is open");
  const { version } = await decide(db, keeper, { id, decision: "no_breach" });
  assert.equal((await owed(keeper)).find((c) => c.id === id)?.state, "to_assess");
  const no = { version, state: "not_needed" };
  assert.equal((await call(`POST /staff/cases/${String(id)}/outside`, no, keeper)).status, 200);
  assert.equal((await owed(keeper)).filter((c) => c.id === id).length, 0);
});

test("only the child safety role sees the list and the sheet; each reading is a row", async () => {
  const { keeper, found } = await confirmed(db);
  const sheet = `GET /staff/cases/${String(found.id)}/filing`;
  for (const role of ["reviewer", "senior", "admin"]) {
    const other = await db.staff(role);
    assert.equal((await call("GET /staff/filings", null, other)).status, 403);
    assert.equal((await call(sheet, null, other)).status, 403);
    assert.deepEqual(await db.as(other.id, "select app.case_filing($1) as file", [found.id]), [
      { file: null },
    ]);
  }
  assert.equal((await call(sheet, null, keeper)).status, 200);
  const rows = await db.admin(
    "select refused, count(*)::int as n from app.staff_log where $1 in (case_id, subject) and (refused or act = 'case.filing') group by 1 order by 1",
    [found.id],
  );
  assert.deepEqual(rows, [
    { refused: false, n: 1 },
    { refused: true, n: 6 },
  ]);
});

// What the forms ask for. NCMEC: report.cybertip.org/ispws/documentation, read 22 Dec 2026; the names are theirs.
const NCMEC = `incidentType platform incidentDateTime escalateToHighPriority url reportingPerson.firstName reportingPerson.lastName
  reportingPerson.email contactPerson person.phone espIdentifier espService screenName displayName profileUrl profileBio ipCaptureEvent
  accountTemporarilyDisabled originalFileName originalFileHash uploadedToEspTimestamp locationOfFile fileViewedByEsp publiclyAvailable additionalInfo`;

test("the sheet has a line for every field of the forms: a value of ours, or whose it is to fill in", async () => {
  const { d, owner } = await owned(db);
  await db.admin("update app.channels set name = 'Night Tales', bio = 'about' where id = $1", [
    d.channel,
  ]);
  const { keeper, found } = await confirmed(db, d);
  const { body } = await call(`GET /staff/cases/${String(found.id)}/filing`, null, keeper);
  const routes = rowsOf(body.routes);
  assert.deepEqual(
    routes.map((r) => r.route),
    ["cybercrime", "ncmec"],
  );
  /** @param {number} at @returns {Map<unknown, Record<string, unknown>>} */
  const lines = (at) => new Map(rowsOf(routes[at]?.fields).map((f) => [f.field, f]));
  const ncmec = lines(1);
  for (const field of NCMEC.split(/\s+/u)) assert.ok(ncmec.has(field), field);
  for (const [field, line] of [...lines(0), ...ncmec])
    assert.ok(
      (typeof line.value === "string" && line.value !== "") !== (typeof line.fill === "string"),
      String(field),
    );
  const valueOf = (/** @type {string} */ field) => String(ncmec.get(field)?.value);
  assert.equal(valueOf("espIdentifier"), owner.id);
  assert.equal(valueOf("displayName"), "Night Tales");
  assert.match(valueOf("originalFileHash"), /^[0-9a-f]{64}(\n[0-9a-f]{64}){5}$/u);
  assert.match(valueOf("url"), new RegExp(d.id));
  assert.ok(Date.parse(valueOf("incidentDateTime")) <= Date.now());
  assert.ok((lines(0).get("Suspect: mobile number")?.fill ?? "") !== "");
});

test("the worker names a late filing once a day, by the id of its case alone", async () => {
  const { found } = await confirmed(db);
  const late = async (/** @type {number} */ days) => {
    const lines = await shift(db, days).round();
    return lines.filter((l) => l.includes('"filing_late"') && l.includes(String(found.id)));
  };
  assert.deepEqual(await late(0), []);
  assert.deepEqual(await late(1.1), [JSON.stringify({ msg: "filing_late", case: found.id })]);
  assert.deepEqual(await late(1.1), []);
  assert.equal((await late(2.2)).length, 1);
});
