// VD-715.02, VD-715.03: only the child safety role learns that such a case exists, each try is a row, and its words leave nowhere.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { UploadStartInput } from "@tribe/validators";
import { backup, dataFile, shift } from "../../../db/test/child-kit.ts";
import { served } from "../../../db/test/safety-api.ts";
import { owned, rowsOf } from "../../../db/test/safety-kit.ts";

const { db, api, call, close } = await served("childsealed");
after(close);

test("four roles, staff without one and an ended role try to list and open it, by page and by SQL: one gets it, each try is a row", async () => {
  const [sealed, plain] = [
    await db.report((await db.drama()).id, "child_safety"),
    await db.report((await db.drama()).id, "violence"),
  ];
  const [keeper, ended] = [await db.staff("child_safety"), await db.staff("child_safety")];
  await db.admin("update app.staff_roles set ended_at = now() where account_id = $1", [ended.id]);
  const others = [
    await db.staff("reviewer"),
    await db.staff("senior"),
    await db.staff("admin"),
    await db.staff(),
    ended,
  ];
  const rows = (/** @type {string} */ who) =>
    db.admin(
      "select act, refused from app.staff_log where staff_id = $1 and $2 in (case_id, subject)",
      [who, sealed.id],
    );
  const refused = { act: "staff.refused", refused: true };
  for (const { id, token } of others) {
    const list = await call("GET /staff/cases", null, { token });
    const seen = rowsOf(list.body.items).map((c) => c.id);
    assert.deepEqual(seen, list.status === 200 ? [plain.id] : [], "the list does not count it");
    const page = await call(`GET /staff/cases/${String(sealed.id)}`, null, { token });
    assert.ok([403, 404].includes(page.status));
    assert.deepEqual(await rows(id), [refused], "one row for the page");
    const bySql = await db.as(id, "select id from app.cases where id = $1", [sealed.id]);
    const file = await db.as(id, "select app.case_file($1) as file", [sealed.id]);
    assert.deepEqual([bySql, file], [[], [{ file: null }]]);
    assert.deepEqual(await rows(id), [refused, refused], "and one for the statement");
  }
  const page = await call(`GET /staff/cases/${String(sealed.id)}`, null, keeper);
  const [file] = await db.as(keeper.id, "select app.case_file($1) as file", [sealed.id]);
  assert.deepEqual([page.status, typeof file?.file], [200, "object"]);
  const read = { act: "case.read", refused: false };
  assert.deepEqual(await rows(keeper.id), [read, read]);
});

const MARK = "zanzibarmarker";
/** Two reports with the marker, about a drama and an episode that carry it in every word of theirs. */
async function planted() {
  const { d, owner } = await owned(db);
  const reporter = await db.person();
  await db.admin("update app.dramas set title = $2, synopsis = $2 where id = $1", [d.id, MARK]);
  await db.admin("update app.episodes set title = $2 where id = $1", [d.episodes[0], MARK]);
  const about = { category: "child_safety", text: `${MARK} is a child` };
  for (const target of [
    { kind: "drama", id: d.id },
    { kind: "episode", id: d.episodes[0] },
  ]) {
    const told = await call("POST /public/reports", { ...about, ...target }, reporter);
    assert.equal(told.status, 201);
  }
  return { owner, reporter };
}
/** Both cases confirmed with a strike, and the owner's appeal refused by a second person. @param {{ token: string }} owner */
async function toTheEnd(owner) {
  const [first, second] = [await db.staff("child_safety"), await db.staff("child_safety")];
  for (const c of await db.admin("select id from app.cases where sealed and state = 'open'")) {
    const at = `/staff/cases/${String(c.id)}`;
    const { version } = (await call(`POST ${at}/claim`, { version: 1 }, first)).body;
    const no = { version, decision: "remove", strike: true };
    assert.equal((await call(`POST ${at}/decide`, no, first)).status, 200);
  }
  const notices = rowsOf((await call("GET /me/notices", null, owner)).body.items);
  const removed = notices.find((n) => n.kind === "removed" && n.targetKind === "drama");
  const why = { text: "please look again" };
  const asked = await call(`POST /me/notices/${String(removed?.id)}/appeal`, why, owner);
  assert.equal(asked.status, 201);
  const appeal = `POST /staff/appeals/${String(asked.body.id)}/decide`;
  assert.equal((await call(appeal, { outcome: "upheld" }, second)).status, 200);
}
test("a marker in the report, the title, the synopsis and an episode's name is in no log, event, alert, search or data file at the end of the case", async () => {
  const { owner, reporter } = await planted();
  const { round } = shift(db);
  const lines = await round();
  await toTheEnd(owner);
  lines.push(...(await round()));

  const { items } = (await call("GET /me/notices", null, owner)).body;
  const one = `GET /me/notices/${String(rowsOf(items)[0]?.id)}`;
  const mine = {
    "the uploader's file": await dataFile(db, owner.id, round),
    standing: (await call("GET /me/standing", null, owner)).body,
    notices: items,
    "one notice": (await call(one, null, owner)).body,
    inbox: (await call("GET /me/inbox", null, owner)).body,
  };
  const places = {
    ...mine,
    logs: [...api.logs, ...lines],
    events: await db.admin("select * from app.outbox_events"),
    alerts: await db.admin("select * from app.case_alerts"),
    "staff log": await db.admin("select * from app.staff_log"),
    "all notices": await db.admin("select * from app.notices"),
    search: {
      ...(await call(`GET /public/search?q=${MARK}`)).body,
      q: "said back to whoever asks",
    },
    suggestions: (await call(`GET /public/suggestions?q=${MARK.slice(0, 5)}`)).body,
    "the reporter's page": (await call("GET /me/reports", null, reporter)).body,
    "the reporter's file": await dataFile(db, reporter.id, round),
  };
  for (const [name, found] of Object.entries(places))
    assert.equal(JSON.stringify(found).includes(MARK), false, name);
  assert.ok(backup(db.urls.app_user).includes(MARK), "the case itself still holds it");
  assert.doesNotMatch(JSON.stringify(mine), /child_safety|underage/, "nobody tells him the rule");
  assert.match(JSON.stringify(mine.standing), /safety_review/);
  assert.match(JSON.stringify(mine["one notice"]), /safety_review/);
});

test("an upload takes no file name, so none can be kept", () => {
  const file = { kind: "cover", type: "image/png", bytes: 1 };
  assert.equal(UploadStartInput.safeParse({ files: [file] }).success, true);
  assert.equal(UploadStartInput.safeParse({ files: [{ ...file, fileName: MARK }] }).success, false);
});
