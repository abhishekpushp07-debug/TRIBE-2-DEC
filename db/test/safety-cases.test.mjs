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

/** @param {unknown} id */
const caseNow = async (id) => (await db.admin("select * from app.cases where id = $1", [id]))[0];
const CLAIM = "select app.case_claim($1, $2) as version";
const DECIDE = "select app.case_decide($1, $2, $3, false)";

test("a later report joins the case and never moves its times; a graver one tightens them", async () => {
  const d = await db.drama();
  const first = await db.report(d.id, "spam");
  const again = await db.report(d.id, "spam");
  assert.deepEqual([again.id, again.due_at, again.version], [first.id, first.due_at, 1]);
  const graver = await db.report(d.id, "copyright");
  assert.deepEqual([graver.id, graver.category, graver.version], [first.id, "copyright", 2]);
  assert.ok(Number(graver.due_at) < Number(first.due_at));
  const lighter = await db.report(d.id, "spam");
  assert.deepEqual([lighter.category, lighter.due_at], ["copyright", graver.due_at]);
});

test("two reviewers claim the same version: one wins, the other reloads; the decision is the owner's alone", async () => {
  const [d, a, b] = [await db.drama(), await db.staff("reviewer"), await db.staff("reviewer")];
  const c = await db.report(d.id, "violence");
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
  const c = await db.report(d.id, "violence");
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
  const plain = await db.report(e.id, "violence");
  const c = await db.report(d.id, "child_safety", { text: "marker-child-text" });
  for (const p of others) {
    assert.equal((await db.as(p.id, "select id from app.cases where id = $1", [c.id])).length, 0);
    assert.deepEqual(await db.as(p.id, "select app.case_file($1) as file", [c.id]), [
      { file: null },
    ]);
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
      "select staff_id, reason from app.staff_log where act = 'case.read' and case_id = $1",
      [c.id],
    );
    assert.deepEqual([rows.length, rows[0]?.staff_id], [n, keeper.id]);
    assert.equal(rows[0]?.reason, "child_safety");
  }
});

test("a case that turns into child safety leaves its ordinary reviewer, and closing it never files the outside report", async () => {
  const [d, a, k] = [await db.drama(), await db.staff("reviewer"), await db.staff("child_safety")];
  const c = await db.report(d.id, "violence");
  await db.as(a.id, CLAIM, [c.id, 1]);
  const { id, owner_id, sealed, outside, version } = await db.report(d.id, "child_safety");
  assert.deepEqual([id, owner_id, sealed, outside], [c.id, null, true, "to_assess"]);
  await assert.rejects(db.as(a.id, DECIDE, [c.id, version, "no_breach"]), { code: "TS001" });
  await db.as(k.id, CLAIM, [c.id, version]);
  await db.as(k.id, "select app.case_outside($1, $2, 'to_file')", [c.id, Number(version) + 1]);
  await db.as(k.id, DECIDE, [c.id, Number(version) + 2, "no_breach"]);
  const [state, last] = ["select state, outside, outside_at from app.cases where id = $1", [c.id]];
  assert.deepEqual(await db.admin(state, last), [
    { state: "closed", outside: "to_file", outside_at: null },
  ]);
  const filed = "select app.case_outside($1, $2, 'filed', 'cybercrime', $3)";
  const now = Number(version) + 3;
  await assert.rejects(db.as(k.id, filed, [c.id, now, null]), { code: "TS004" });
  await db.as(k.id, filed, [c.id, now, "TEST-0001"]);
  assert.equal((await caseNow(c.id))?.outside_by, k.id);
});

test("nobody judges their own drama or their own report, and an ended role opens nothing", async () => {
  const [d, a, old] = [await db.drama(), await db.staff("reviewer"), await db.staff("reviewer")];
  const own = await db.report(d.id, "violence", { who: a.id });
  await assert.rejects(db.as(a.id, CLAIM, [own.id, 1]), { code: "TS003" });
  const made = await db.staff("reviewer");
  await db.admin("update app.dramas set owner_id = $2 where id = $1", [d.id, made.id]);
  await assert.rejects(db.as(made.id, CLAIM, [own.id, 1]), { code: "TS003" });
  await db.admin(
    "update app.staff_roles set starts_at = now() - interval '2 days', ends_at = now() - interval '1 minute' where account_id = $1",
    [old.id],
  );
  await assert.rejects(db.as(old.id, CLAIM, [own.id, 1]), { code: "TS001" });
  assert.equal((await db.as(old.id, "select id from app.cases")).length, 0);
});

test("the API's login cannot change a case, an alert or the audit log by hand", async () => {
  const s = await db.staff("senior", "child_safety", "admin");
  const c = await db.report((await db.drama()).id, "violence");
  for (const sql of [
    `update app.cases set state = 'closed' where id = '${String(c.id)}'`,
    "delete from app.cases",
    "insert into app.case_alerts (case_id, kind) select id, 'half' from app.cases",
    "update app.staff_log set reason = 'none'",
    "delete from app.staff_log",
    "truncate app.staff_log",
    "select * from app.staff_log",
    "insert into app.staff_log (staff_id, act, subject, reason) select app.me(), 'x.y', app.me(), 'none'",
    "select seen from app.cases",
  ])
    await assert.rejects(db.as(s.id, sql), { code: "42501" }, sql);
  const [part] = await db.admin(
    "select inhrelid::regclass::text as name from pg_inherits where inhparent = 'app.staff_log'::regclass limit 1",
  );
  for (const act of ["update", "delete"])
    for (const run of [(/** @type {string} */ q) => db.as(s.id, q), db.worker])
      await assert.rejects(
        run(
          act === "update"
            ? `update ${String(part?.name)} set reason = 'none'`
            : `delete from ${String(part?.name)}`,
        ),
        { code: "42501" },
      );
});

test("the log has a part for each month ahead and drops one that ended a year ago", async () => {
  await db.admin(
    "create table app.staff_log_2020_01 partition of app.staff_log for values from ('2020-01-01') to ('2020-02-01')",
  );
  await db.worker("select app.staff_log_parts()");
  const parts = (
    await db.admin(
      "select inhrelid::regclass::text as name from pg_inherits where inhparent = 'app.staff_log'::regclass order by 1",
    )
  ).map((r) => String(r.name));
  assert.equal(parts.includes("app.staff_log_2020_01"), false);
  assert.ok(parts.length >= 3, "this month and the next two");
  const open = await db.admin(
    "select relname from pg_class where relname like 'staff\\_log\\_%' and relkind = 'r' and not (relrowsecurity and relforcerowsecurity)",
  );
  assert.deepEqual(open, []);
});

test("a report on a file that has replaced the first one opens a case of its own", async () => {
  const d = await db.drama();
  const id = String(d.episodes[0]);
  const one = await db.report(id, "violence", { kind: "episode" });
  assert.equal((await db.report(id, "violence", { kind: "episode" })).id, one.id);
  const [m] = await db.admin(
    "insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest) select owner_id, drama_id, episode_id, kind, 1, '{x}', object_key || '-2', 'ready', repeat('c', 64), repeat('c', 32), digest, manifest from app.media_assets where episode_id = $1 returning id",
    [id],
  );
  await db.admin("update app.episodes set media_id = $2 where id = $1", [id, m?.id]);
  assert.notEqual((await db.report(id, "violence", { kind: "episode" })).id, one.id);
});

test("the words that were reported stay with the case after their writer changes them", async () => {
  const [d, staff] = [await db.drama(), await db.staff("reviewer")];
  await db.admin("update app.dramas set title = 'marker-title-1' where id = $1", [d.id]);
  const c = await db.report(d.id, "hate");
  await db.admin("update app.dramas set title = 'clean' where id = $1", [d.id]);
  const [r] = await db.as(staff.id, "select app.case_file($1) as file", [c.id]);
  assert.match(JSON.stringify(r?.file), /marker-title-1/);
});
