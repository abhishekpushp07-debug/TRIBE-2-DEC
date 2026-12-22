// VD-702, VD-705, VD-715, VD-721, VD-722: one case per target, one owner, one decision, sealed child-safety cases.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { lab } from "./safety-kit.ts";

/** @type {import("./safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("safety2");
  assert.equal(await db.has("app.case_alerts"), true, "the case tables exist");
});
after(() => db.close());

/** Files one report and returns its case. @param {string} id @param {string} category @param {{ who?: string, text?: string }} [more] */
async function open(id, category, { who, text = "x" } = {}) {
  const receipt = `R${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`;
  const row = {
    receipt,
    key: randomUUID(),
    hash: "a".repeat(64),
    kind: "drama",
    id,
    category,
    text,
  };
  const [r] = await db.as(who ?? null, "select outcome from app.file_report($1, null, '{}')", [
    row,
  ]);
  assert.equal(r?.outcome, "filed");
  const [c] = await db.admin(
    "select c.* from app.cases c join app.reports r on r.case_id = c.id where r.receipt = $1",
    [receipt],
  );
  assert.ok(c);
  return c;
}
/** @param {unknown} id */
const caseNow = async (id) => (await db.admin("select * from app.cases where id = $1", [id]))[0];
const CLAIM = "select app.case_claim($1, $2) as version";
const DECIDE = "select app.case_decide($1, $2, $3, false)";

test("a later report joins the case and never moves its times; a graver one tightens them", async () => {
  const d = await db.drama();
  const first = await open(d.id, "spam");
  const again = await open(d.id, "spam");
  assert.deepEqual(
    [again.id, again.due_at, again.version, again.reports],
    [first.id, first.due_at, 1, 2],
  );
  const graver = await open(d.id, "copyright");
  assert.deepEqual([graver.id, graver.category, graver.version], [first.id, "copyright", 2]);
  assert.ok(Number(graver.due_at) < Number(first.due_at));
  const lighter = await open(d.id, "spam");
  assert.deepEqual([lighter.category, lighter.due_at], ["copyright", graver.due_at]);
});

test("two reviewers claim the same version: one wins, the other reloads; the decision is the owner's alone", async () => {
  const [d, a, b] = [await db.drama(), await db.staff("reviewer"), await db.staff("reviewer")];
  const c = await open(d.id, "violence");
  const tries = await Promise.allSettled([a, b].map((p) => db.as(p.id, CLAIM, [c.id, 1])));
  assert.deepEqual(tries.map((t) => t.status).sort(), ["fulfilled", "rejected"]);
  const lost = tries.find((t) => t.status === "rejected");
  assert.match(String(lost?.reason), /the case has changed/);
  const held = await caseNow(c.id);
  const [winner, loser] = held?.owner_id === a.id ? [a, b] : [b, a];
  await assert.rejects(db.as(loser.id, DECIDE, [c.id, 2, "no_breach"]), { code: "TS004" });
  const both = await Promise.allSettled(
    ["no_breach", "no_breach"].map((x) => db.as(winner.id, DECIDE, [c.id, 2, x])),
  );
  assert.deepEqual(both.map((t) => t.status).sort(), ["fulfilled", "rejected"]);
  const done = await caseNow(c.id);
  assert.deepEqual(
    [done?.state, done?.decision, done?.decided_by, done?.in_time],
    ["closed", "no_breach", winner.id, true],
  );
});

test("a senior takes over an owned case, a second reviewer cannot", async () => {
  const [d, a, b, s] = [
    await db.drama(),
    await db.staff("reviewer"),
    await db.staff("reviewer"),
    await db.staff("senior"),
  ];
  const c = await open(d.id, "violence");
  await db.as(a.id, CLAIM, [c.id, 1]);
  await assert.rejects(db.as(b.id, CLAIM, [c.id, 2]), { code: "TS004" });
  await db.as(s.id, CLAIM, [c.id, 2]);
  await assert.rejects(db.as(a.id, DECIDE, [c.id, 2, "no_breach"]), { code: "TS002" });
});

test("every unlisted move between states is refused", async () => {
  const states = ["open", "acknowledged", "decided", "appealed", "closed"];
  const allowed = [
    "open>acknowledged",
    "acknowledged>decided",
    "acknowledged>closed",
    "decided>appealed",
    "decided>closed",
    "appealed>closed",
  ];
  const moves = states.flatMap((from) =>
    states.filter((to) => to !== from).map((to) => [from, to]),
  );
  const seen = [];
  for (const [from, to] of moves) {
    const id = randomUUID();
    await db.admin(
      `insert into app.cases (id, target_kind, target_id, category, clock_version, rank, sealed, state, acknowledge_by, due_at, acknowledged_at)
       values ($1, 'drama', $1, 'spam', 1, 5, false, $2, now(), now(), now())`,
      [id, from],
    );
    const ok = await db.admin("update app.cases set state = $2 where id = $1", [id, to]).then(
      () => true,
      (/** @type {unknown} */ e) => !String(e).includes("a case does not move"),
    );
    if (ok) seen.push(`${String(from)}>${String(to)}`);
  }
  assert.deepEqual(seen.sort(), allowed.sort());
});

test("child safety: sealed from every other role, first in the list, and each view leaves an audit row", async () => {
  const [d, e, keeper] = [
    await db.drama(),
    await db.drama(),
    await db.staff("child_safety", "reviewer"),
  ];
  const others = await Promise.all(["reviewer", "senior", "admin"].map((r) => db.staff(r)));
  const plain = await open(e.id, "violence");
  const c = await open(d.id, "child_safety", { text: "marker-child-text" });
  for (const p of others) {
    assert.equal((await db.as(p.id, "select id from app.cases where id = $1", [c.id])).length, 0);
    await assert.rejects(db.as(p.id, "select app.case_file($1)", [c.id]), { code: "TS001" });
    await assert.rejects(db.as(p.id, CLAIM, [c.id, 1]), { code: "TS001" });
  }
  const list = await db.as(
    keeper.id,
    "select id from app.cases where id = any($1) order by sealed desc, due_at, id",
    [[plain.id, c.id]],
  );
  assert.deepEqual(
    list.map((r) => r.id),
    [c.id, plain.id],
  );
  for (const n of [1, 2]) {
    const [r] = await db.as(keeper.id, "select app.case_file($1) as file", [c.id]);
    assert.match(JSON.stringify(r?.file), /marker-child-text/);
    const rows = await db.admin(
      "select actor_ref, detail::text as detail from app.audit_log where action = 'case.read' and subject = $1",
      [c.id],
    );
    assert.deepEqual([rows.length, rows[0]?.actor_ref], [n, keeper.id]);
    assert.doesNotMatch(String(rows[0]?.detail), /marker/);
  }
});

test("a case that turns into child safety leaves its ordinary reviewer, and closing it never files the outside report", async () => {
  const [d, a, k] = [await db.drama(), await db.staff("reviewer"), await db.staff("child_safety")];
  const c = await open(d.id, "violence");
  await db.as(a.id, CLAIM, [c.id, 1]);
  const now = await open(d.id, "child_safety");
  assert.deepEqual(
    [now.id, now.owner_id, now.sealed, now.outside],
    [c.id, null, true, "to_assess"],
  );
  await assert.rejects(db.as(a.id, DECIDE, [c.id, now.version, "no_breach"]), { code: "TS001" });
  const [r] = await db.as(k.id, CLAIM, [c.id, now.version]);
  const [f] = await db.as(k.id, "select app.case_outside($1, $2, 'to_file') as version", [
    c.id,
    r?.version,
  ]);
  await db.as(k.id, DECIDE, [c.id, f?.version, "no_breach"]);
  const done = await caseNow(c.id);
  assert.deepEqual([done?.state, done?.outside, done?.outside_at], ["closed", "to_file", null]);
  await db.as(k.id, "select app.case_outside($1, $2, 'filed')", [c.id, done?.version]);
  assert.equal((await caseNow(c.id))?.outside_by, k.id);
});

test("nobody judges their own drama or their own report, and an ended role opens nothing", async () => {
  const [d, a, old] = [await db.drama(), await db.staff("reviewer"), await db.staff("reviewer")];
  const [boss] = await db.admin("select granted_by from app.staff_roles where account_id = $1", [
    a.id,
  ]);
  await db.admin(
    "insert into app.staff_roles (account_id, role, ends_at, granted_by) values ($1, 'reviewer', now() + interval '1 day', $2)",
    [d.owner, boss?.granted_by],
  );
  const own = await open(d.id, "violence", { who: a.id });
  await assert.rejects(db.as(d.owner, CLAIM, [own.id, 1]), { code: "TS003" });
  await assert.rejects(db.as(a.id, CLAIM, [own.id, 1]), { code: "TS003" });
  await db.admin(
    "update app.staff_roles set starts_at = now() - interval '2 days', ends_at = now() - interval '1 minute' where account_id = $1",
    [old.id],
  );
  await assert.rejects(db.as(old.id, CLAIM, [own.id, 1]), { code: "TS001" });
  assert.equal((await db.as(old.id, "select id from app.cases")).length, 0);
});

test("the API's login cannot change a case, an alert or the audit log by hand", async () => {
  const s = await db.staff("senior", "child_safety", "admin");
  const c = await open((await db.drama()).id, "violence");
  for (const sql of [
    `update app.cases set state = 'closed' where id = '${String(c.id)}'`,
    "delete from app.cases",
    "insert into app.case_alerts (case_id, kind) select id, 'half' from app.cases",
    "update app.audit_log set detail = '{}'",
    "select * from app.audit_log",
  ])
    await assert.rejects(db.as(s.id, sql), { code: "42501" });
});
