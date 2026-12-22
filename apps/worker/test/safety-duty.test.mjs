// VD-705.04, VD-705.05: whom a case near its time wakes, and what a dead sender or a new worker changes about it.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { inIndia } from "../../../db/test/safety-clock.ts";
import { TestSender, callsOf } from "../../../db/test/safety-minutes.ts";
import { Phones } from "../../../db/test/safety-phones.ts";

const phones = new Phones();
const { served, clock } = await phones.open("duty");
const { db, call, close } = served;
after(close);
/** @typedef {import("../../../db/test/safety-minutes.ts").Called} Called */

/** A morning on which three reviewers have a phone, and a case that must be decided within two hours. @param {string} night */
async function received(night) {
  await clock.stop(inIndia(`${night} 01:00`));
  await db.admin(
    "update app.staff_roles set ended_at = now() where role in ('reviewer', 'senior') and ended_at is null",
  );
  const staff = [];
  for (const role of ["reviewer", "senior", "reviewer"]) staff.push(await phones.staff(role));
  const c = await db.report((await db.drama()).id, "impersonation", { text: "marker-words" });
  return { staff, id: String(c.id) };
}
/** Staff who were just at their desk: half an hour without a click ends a session. @param {string} who @param {string} sql @param {string[]} args */
async function atDesk(who, sql, args) {
  await db.admin("update app.staff_sessions set seen_at = now() where account_id = $1", [who]);
  await db.as(who, sql, args);
}
/** @param {Called[]} calls @param {string} id */
const about = (calls, id) => calls.filter((c) => c.case === id);
/** @param {string} id */
const caseOf = async (id) =>
  (await db.admin("select owner_id, state, version from app.cases where id = $1", [id]))[0];

/** A duty list for March: its last night is that of 1 April, 01:00. @param {string[]} people */
async function onDuty([one, two, night]) {
  const month = "2027-03";
  const days = Array.from({ length: 31 }, (_, i) => ({
    day: `${month}-${String(i + 1).padStart(2, "0")}`,
    reviewers: [one, two],
    night,
  }));
  const saved = await call("POST /staff/duty", { month, days }, await db.staff("admin"));
  assert.equal(saved.status, 200);
}
test("a two-hour case of 01:00 that nobody takes calls who has the night at 02:00, the next on duty at 02:30 and a third at 02:45", async () => {
  const { staff, id } = await received("2027-04-01");
  const [one, two, night] = staff.map((s) => s.id);
  await onDuty([String(one), String(two), String(night)]);
  const sender = new TestSender();
  const span = { from: "2027-04-01 01:00", to: "2027-04-01 03:30", sender };
  const calls = about(await callsOf(phones, span), id);
  assert.deepEqual(
    calls.map((c) => [c.at, c.alert, c.who]),
    [
      ["01:05", "unowned", night],
      ["02:00", "half", night],
      ["02:30", "three_quarters", one],
      ["02:45", "last", two],
      ["03:00", "late", night],
    ],
  );
  assert.ok(sender.sent.every((m) => m.tag === `case:${id}`));
  assert.doesNotMatch(JSON.stringify(sender.sent) + phones.log.join(), /marker|impersonation/);
  assert.partialDeepStrictEqual(await caseOf(id), { owner_id: null, state: "open" });
});

test("without a duty list the three calls go to three people all the same", async () => {
  const { staff, id } = await received("2027-05-01");
  const span = { from: "2027-05-01 02:00", to: "2027-05-01 02:46", sender: new TestSender() };
  const calls = about(await callsOf(phones, span), id).filter((c) => c.alert !== "unowned");
  assert.deepEqual(
    calls.map((c) => c.at),
    ["02:00", "02:30", "02:45"],
  );
  assert.deepEqual(calls.map((c) => c.who).sort(), staff.map((s) => s.id).sort());
});

test("taking the case stops every further call to the others; who took it is reminded once, and a decision ends that too", async () => {
  const { staff, id } = await received("2027-04-02");
  const second = await db.report((await db.drama()).id, "impersonation");
  const sender = new TestSender();
  const early = await callsOf(phones, { from: "2027-04-02 01:00", to: "2027-04-02 02:10", sender });
  assert.deepEqual(
    about(early, id).map((c) => c.at),
    ["01:05", "02:00"],
  );
  const taker = String(staff[0]?.id);
  for (const c of [id, String(second.id)]) await atDesk(taker, "select app.case_claim($1, 1)", [c]);
  const decide = "select app.case_decide($1, 2, 'no_breach', false)";
  const between = await callsOf(phones, {
    from: "2027-04-02 02:10",
    to: "2027-04-02 02:40",
    sender,
  });
  await atDesk(taker, decide, [String(second.id)]);
  const late = await callsOf(phones, { from: "2027-04-02 02:40", to: "2027-04-02 02:59", sender });
  const mine = [...between, ...late].filter((c) => [id, String(second.id)].includes(c.case));
  assert.deepEqual(mine, [{ at: "02:45", alert: "last", case: id, who: taker }]);
});

/** @param {string} id */
const rowsOf = (id) =>
  db.admin("select kind, n, sent_at is not null as sent from app.case_alerts where case_id = $1", [
    id,
  ]);
test("a sender that is dead for 7 minutes and a new worker: one row after 5 minutes, one call when the sender returns, no double", async () => {
  const { id } = await received("2027-04-03");
  await callsOf(phones, { from: "2027-04-03 01:00", to: "2027-04-03 01:05", sender: null });
  assert.deepEqual(await rowsOf(id), [], "not before its time");
  await callsOf(phones, { from: "2027-04-03 01:05", to: "2027-04-03 01:06", sender: null });
  assert.deepEqual(await rowsOf(id), [{ kind: "unowned", n: 0, sent: false }]);
  await callsOf(phones, { from: "2027-04-03 01:06", to: "2027-04-03 01:07", sender: null });
  const sender = new TestSender();
  const calls = about(
    await callsOf(phones, { from: "2027-04-03 01:07", to: "2027-04-03 01:59", sender }),
    id,
  );
  assert.equal(calls.length, 1, "one call");
  assert.ok(["01:07", "01:08"].includes(String(calls[0]?.at)), calls[0]?.at);
  assert.deepEqual(await rowsOf(id), [{ kind: "unowned", n: 0, sent: true }]);
  assert.deepEqual(await caseOf(id), { owner_id: null, state: "open", version: 1 });
});

test("a child's case calls again every ten minutes, each time another person who may see it; without one the log says so", async () => {
  await clock.stop(inIndia("2027-04-04 03:00"));
  const alone = await db.report((await db.drama()).id, "child_safety");
  const sender = new TestSender();
  const none = await callsOf(phones, { from: "2027-04-04 03:00", to: "2027-04-04 03:03", sender });
  assert.deepEqual(about(none, String(alone.id)), []);
  const nobody = phones.log.filter((l) => l.includes("case_alert_nobody"));
  assert.equal(nobody.filter((l) => l.includes(String(alone.id))).length, 1);

  await clock.stop(inIndia("2027-04-05 03:00"));
  const two = [await phones.staff("child_safety"), await phones.staff("child_safety")];
  const c = await db.report((await db.drama()).id, "child_safety");
  const calls = about(
    await callsOf(phones, { from: "2027-04-05 03:00", to: "2027-04-05 03:25", sender }),
    String(c.id),
  );
  assert.deepEqual(
    calls.map((x) => x.at),
    ["03:01", "03:11", "03:21"],
  );
  assert.deepEqual([calls[0]?.who, calls[1]?.who].sort(), two.map((s) => s.id).sort());
  assert.equal(calls[2]?.who, calls[0]?.who);
});
