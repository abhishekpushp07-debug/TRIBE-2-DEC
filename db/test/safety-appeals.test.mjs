// VD-706, VD-707: a notice for every restriction, and one appeal that another person decides.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { lab, removal } from "./safety-kit.ts";

/** @type {import("./safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("safety5");
  assert.equal(await db.has("app.notices"), true, "the notices table exists");
});
after(() => db.close());

/** @param {string} owner */
const notices = (owner) =>
  db.as(owner, "select id, kind, rule, until from app.notices order by created_at, id");
/** @param {string} owner @param {string} kind */
const noticeOf = async (owner, kind) =>
  String((await notices(owner)).filter((n) => n.kind === kind).at(-1)?.id);
/** @param {string} owner @param {string} notice */
const appeal = async (owner, notice) =>
  String((await db.as(owner, "select app.appeal($1, 'please look again') as id", [notice]))[0]?.id);
/** @param {string} staff @param {string} id @param {string} outcome */
const decide = (staff, id, outcome) =>
  db.as(staff, "select app.appeal_decide($1, $2)", [id, outcome]);
/** @param {string} id */
const held = async (id) =>
  (await db.admin("select held from app.dramas where id = $1", [id]))[0]?.held;

/** A child-safety case that one keeper confirmed, and a second keeper. */
async function confirmed() {
  const d = await db.drama();
  const [one, two] = [await db.staff("child_safety"), await db.staff("child_safety")];
  const c = await db.report(d.id, "child_safety");
  await db.as(one.id, "select app.case_claim($1, $2)", [c.id, c.version]);
  await db.as(one.id, "select app.case_decide($1, 2, 'remove', false)", [c.id]);
  return { d, two };
}

test("every hold, removal and lift leaves its owner one notice with the rule; child safety names no accusation", async () => {
  const { d } = await removal(db);
  assert.deepEqual(
    (await notices(d.owner)).map((n) => [n.kind, n.rule]),
    [["removed", "violence"]],
  );
  const e = await db.drama();
  const c = await db.report(e.id, "child_safety");
  const child = await db.staff("child_safety");
  await db.as(child.id, "select app.case_claim($1, $2)", [c.id, c.version]);
  await db.as(child.id, "select app.case_decide($1, 2, 'no_breach', false)", [c.id]);
  assert.deepEqual(
    (await notices(e.owner)).map((n) => [n.kind, n.rule]),
    [
      ["held", "safety_review"],
      ["lifted", "safety_review"],
    ],
  );
  assert.deepEqual(await notices((await db.person()).id), []);
});

test("a decision whose notice cannot be written does not happen", async () => {
  const [d, staff] = [await db.drama(), await db.staff("reviewer")];
  const c = await db.report(d.id, "violence");
  await db.as(staff.id, "select app.case_claim($1, $2)", [c.id, c.version]);
  await db.admin(
    "alter table app.notices add constraint broken check (kind <> 'removed') not valid",
  );
  const decision = "select app.case_decide($1, 2, 'remove', false)";
  await assert.rejects(db.as(staff.id, decision, [c.id]), { code: "23514" });
  await db.admin("alter table app.notices drop constraint broken");
  assert.equal(await held(d.id), false);
  await db.as(staff.id, decision, [c.id]);
  assert.equal(await held(d.id), true);
});

test("one appeal, decided by someone else; overturning lifts that reason alone and voids its strike", async () => {
  const { d, staff, caseId } = await removal(db, { strike: true });
  const [other] = await db.worker(
    "select app.restrict('drama', $1, 'hold', 'match', 'copyright', null) as id",
    [d.id],
  );
  const notice = await noticeOf(d.owner, "removed");
  await assert.rejects(appeal((await db.person()).id, notice), { code: "TS001" });
  const id = await appeal(d.owner, notice);
  await assert.rejects(appeal(d.owner, notice), { code: "TS004" });
  const [c] = await db.admin(
    "select state, due_at > now() + interval '6 days' as later from app.cases where id = $1",
    [caseId],
  );
  assert.deepEqual(c, { state: "appealed", later: true });
  await assert.rejects(decide(staff.id, id, "upheld"), { code: "TS003" });
  assert.deepEqual(await db.as(staff.id, "select id from app.appeal_list()"), []);
  // The rule holds below the function too.
  const byHand = "update app.appeals set decided_by = $2, outcome = 'upheld' where id = $1";
  await assert.rejects(db.admin(byHand, [id, staff.id]), { code: "23514" });
  await assert.rejects(decide(d.owner, id, "overturned"), { code: "TS001" });
  const second = await db.staff("reviewer");
  assert.equal((await db.as(second.id, "select id from app.appeal_list()")).length, 1);
  await decide(second.id, id, "overturned");
  await assert.rejects(decide(second.id, id, "upheld"), { code: "TS004" });
  assert.equal(await held(d.id), true, "the copy hold stays");
  await db.worker("select app.lift($1, 'TEST')", [other?.id]);
  assert.equal(await held(d.id), false);
  const strike =
    "select s.voided_at is not null as gone from app.strikes s join app.strike_cases c on c.strike_id = s.id where c.case_id = $1";
  assert.deepEqual(await db.admin(strike, [caseId]), [{ gone: true }]);
  const [end] = await db.admin("select state from app.cases where id = $1", [caseId]);
  assert.equal(end?.state, "closed");
});

test("a refused appeal keeps the removal and says so; a hold and a removal of last year have no appeal", async () => {
  const { d } = await removal(db);
  const id = await appeal(d.owner, await noticeOf(d.owner, "removed"));
  await decide((await db.staff("senior")).id, id, "upheld");
  assert.equal(await held(d.id), true);
  assert.equal((await notices(d.owner)).at(-1)?.kind, "appeal_refused");
  const old = "update app.notices set created_at = now() - $2::interval where owner_id = $1";
  const e = await db.drama();
  await db.report(e.id, "intimate_image");
  await db.admin(old, [e.owner, "366 days"]);
  await assert.rejects(appeal(e.owner, await noticeOf(e.owner, "held")), { code: "TS004" });
  const [last, late] = [await removal(db), await removal(db)];
  await db.admin(old, [last.d.owner, "364 days"]);
  await db.admin(old, [late.d.owner, "366 days"]);
  await appeal(last.d.owner, await noticeOf(last.d.owner, "removed"));
  const refused = appeal(late.d.owner, await noticeOf(late.d.owner, "removed"));
  await assert.rejects(refused, { code: "TS004" });
});

test("a sealed appeal is decided by child-safety staff only", async () => {
  const { d, two } = await confirmed();
  const id = await appeal(d.owner, await noticeOf(d.owner, "removed"));
  const senior = await db.staff("senior");
  await assert.rejects(decide(senior.id, id, "overturned"), { code: "TS001" });
  const list = "select id from app.appeal_list() where id = $1";
  assert.deepEqual(await db.as(senior.id, list, [id]), []);
  assert.equal((await db.as(two.id, list, [id])).length, 1);
  await decide(two.id, id, "upheld");
});

test("a confirmed child-safety case freezes its uploader; clearing it on appeal frees them", async () => {
  const { d, two } = await confirmed();
  const add =
    "insert into app.dramas (channel_id, owner_id, title, language) values ($1, $2, 'N', 'hi') returning id";
  await assert.rejects(db.as(d.owner, add, [d.channel, d.owner]), { code: "TS008" });
  const frozen = "select app.frozen($1) as yes";
  assert.equal((await db.worker(frozen, [d.owner]))[0]?.yes, true);
  await decide(two.id, await appeal(d.owner, await noticeOf(d.owner, "removed")), "overturned");
  assert.equal((await db.worker(frozen, [d.owner]))[0]?.yes, false);
  assert.equal((await db.as(d.owner, add, [d.channel, d.owner])).length, 1);
});

test("a report that a holder is a child stops posting until a person has decided; what is public plays on", async () => {
  const [d, staff] = [await db.drama(), await db.staff("reviewer")];
  const c = await db.report(d.channel, "underage", { kind: "channel" });
  const add =
    "insert into app.dramas (channel_id, owner_id, title, language) values ($1, $2, 'N', 'hi') returning id";
  await assert.rejects(db.as(d.owner, add, [d.channel, d.owner]), { code: "TS008" });
  assert.equal(await held(d.id), false);
  assert.deepEqual(
    (await notices(d.owner)).map((n) => [n.kind, n.rule]),
    [["frozen", "safety_review"]],
  );
  await db.as(staff.id, "select app.case_claim($1, $2)", [c.id, c.version]);
  await db.as(staff.id, "select app.case_decide($1, 2, 'no_breach', false)", [c.id]);
  assert.equal((await db.as(d.owner, add, [d.channel, d.owner])).length, 1);
});

test("the owner cannot write a notice, an appeal or a strike by hand, nor see who decided", async () => {
  const { d } = await removal(db, { strike: true });
  await appeal(d.owner, await noticeOf(d.owner, "removed"));
  for (const sql of [
    "delete from app.notices",
    "update app.strikes set voided_at = now()",
    "delete from app.strikes",
    "select by_id from app.strikes",
    "update app.appeals set outcome = 'overturned'",
    "select first_by from app.appeals",
    "select text from app.appeals",
  ])
    await assert.rejects(db.as(d.owner, sql), { code: "42501" }, sql);
  await assert.rejects(db.worker("delete from app.strikes"), { code: "42501" });
});
