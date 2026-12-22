// VD-703, VD-704: one row per reason; lifting one reason never lifts another, and no creator action lifts any.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { lab } from "./safety-kit.ts";

/** @type {import("./safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("safety3");
  assert.equal(await db.has("app.restrictions"), true, "the restrictions table exists");
});
after(() => db.close());

/** The worker restricts, as a copy check does. @param {string} kind @param {string} id */
async function restrict(kind, id) {
  const sql = "select app.restrict($1, $2, 'hold', 'match', 'copyright', null) as id";
  return String((await db.worker(sql, [kind, id]))[0]?.id);
}
/** @param {string} id */
const lift = (id) => db.worker("select app.lift($1, 'TEST')", [id]);
/** @param {string} id */
const held = async (id) =>
  (await db.admin("select held from app.dramas where id = $1", [id]))[0]?.held;
/** @param {string} id */
const seen = async (id) =>
  (await db.as(null, "select id from app.dramas where id = $1", [id])).length === 1;
/** @param {string} channel @param {string} state */
const setChannel = (channel, state) =>
  db.worker("update app.channels set state = $2 where id = $1", [channel, state]);

test("two reasons on one drama: lifting one keeps it hidden, lifting both brings it back", async () => {
  const d = await db.drama();
  const [a, b] = [await restrict("drama", d.id), await restrict("drama", d.id)];
  assert.deepEqual([await held(d.id), await seen(d.id)], [true, false]);
  await lift(a);
  assert.deepEqual([await held(d.id), await seen(d.id)], [true, false]);
  await lift(b);
  assert.deepEqual([await held(d.id), await seen(d.id)], [false, true]);
  await lift(b); // a second lift changes nothing
  assert.equal(await held(d.id), false);
});

test("a suspension and a restriction never lift each other, whichever comes or goes first", async () => {
  for (const first of ["restriction", "suspension"])
    for (const gone of ["restriction", "suspension"]) {
      const d = await db.drama();
      let r = "";
      const on = {
        restriction: async () => void (r = await restrict("drama", d.id)),
        suspension: () => setChannel(d.channel, "suspended"),
      };
      const off = { restriction: () => lift(r), suspension: () => setChannel(d.channel, "active") };
      const [one, two] =
        first === "restriction" ? [on.restriction, on.suspension] : [on.suspension, on.restriction];
      await one();
      assert.equal(await seen(d.id), false, `${first} alone`);
      await two();
      const [out, last] =
        gone === "restriction"
          ? [off.restriction, off.suspension]
          : [off.suspension, off.restriction];
      await out();
      assert.deepEqual([await held(d.id), await seen(d.id)], [true, false], `${first}, ${gone}`);
      await last();
      assert.deepEqual([await held(d.id), await seen(d.id)], [false, true], `${first}, ${gone}`);
    }
});

test("a restricted channel or account hides everything under it, new dramas included", async () => {
  for (const kind of ["channel", "account"]) {
    const d = await db.drama();
    const own = await restrict("drama", d.id);
    const wide = await restrict(kind, kind === "channel" ? d.channel : d.owner);
    const channel = "select 1 from app.channels where id = $1";
    assert.equal((await db.as(null, channel, [d.channel])).length, 0);
    const [e] = await db.as(null, "select app.episode_access($1) as a", [d.episodes[0]]);
    assert.equal(e?.a, null);
    const add =
      "insert into app.dramas (channel_id, owner_id, title, language) values ($1, $2, 'N', 'hi')";
    await assert.rejects(db.as(d.owner, add, [d.channel, d.owner]), { code: "TS008" });
    await lift(own);
    assert.equal(await held(d.id), true);
    await lift(wide);
    assert.equal(await seen(d.id), true);
    assert.equal((await db.as(null, channel, [d.channel])).length, 1);
  }
});

test("one restricted episode leaves the others playing", async () => {
  const d = await db.drama();
  await restrict("episode", String(d.episodes[1]));
  const access =
    "select app.episode_access(e) as a from unnest($1::uuid[]) with ordinality as t(e, n) order by n";
  const got = (await db.as(null, access, [d.episodes.slice(0, 3)])).map((r) => r.a);
  assert.deepEqual(got, ["free", null, "free"]);
});

test("a lift racing a new reason never leaves the drama open", async () => {
  const d = await db.drama();
  for (let i = 0; i < 40; i++) {
    const old = await restrict("drama", d.id);
    const [, fresh] = await Promise.all([lift(old), restrict("drama", d.id)]);
    assert.equal(await held(d.id), true, `round ${i}`);
    await lift(fresh);
    assert.equal(await held(d.id), false, `round ${i}`);
  }
});

test("the rows only grow, and the creator can neither lift, free, nor destroy what is held", async () => {
  const d = await db.drama(5);
  const id = await restrict("drama", d.id);
  for (const sql of [
    "update app.dramas set held = false",
    `insert into app.restriction_lifts (restriction_id, why) values ('${id}', 'X')`,
    "delete from app.restrictions",
    `select app.lift('${id}', 'X')`,
    `select app.restrict('drama', '${d.id}', 'hold', 'match', 'x', null)`,
    "select rule from app.restrictions",
  ])
    await assert.rejects(db.as(d.owner, sql), { code: "42501" }, sql);
  await assert.rejects(db.worker("delete from app.restrictions"), { code: "42501" });
  const mine = "select target_id from app.restrictions";
  assert.deepEqual(await db.as(d.owner, mine), [{ target_id: d.id }]);
  assert.deepEqual(await db.as((await db.person()).id, mine), []);
  await lift(id);
  const slot = String(d.episodes[5]); // never released, so only the hold protects it
  const drop = "delete from app.episodes where id = $1 returning id";
  const own = await restrict("episode", slot);
  assert.deepEqual(await db.as(d.owner, drop, [slot]), []);
  await lift(own);
  await db.admin("update app.episodes set media_id = null where id = $1", [slot]);
  await db.admin("delete from app.media_assets where episode_id = $1", [slot]);
  assert.equal((await db.as(d.owner, drop, [slot])).length, 1);
});

test("no login changes or erases a restriction or its lift, and none goes in without a rule, a case and a person or machine", async () => {
  const [d, staff] = [await db.drama(), await db.staff("senior", "admin")];
  await lift(await restrict("drama", d.id));
  const logins = [
    (/** @type {string} */ sql) => db.as(d.owner, sql),
    (/** @type {string} */ sql) => db.as(staff.id, sql),
    db.worker,
  ];
  for (const table of ["restrictions", "restriction_lifts"])
    for (const sql of [
      `update app.${table} set created_at = now()`,
      `delete from app.${table}`,
      `truncate app.${table} cascade`,
    ])
      for (const run of logins) await assert.rejects(run(sql), { code: "42501" }, sql);
  const c = await db.report(d.id, "spam");
  const bare =
    "insert into app.restrictions (target_kind, target_id, effect, source, rule, case_id) values ('drama', $1, 'hold', $2, $3, $4)";
  await assert.rejects(db.admin(bare, [d.id, "match", null, c.id]), { code: "23502" }, "no rule");
  await assert.rejects(db.admin(bare, [d.id, "match", "spam", null]), { code: "23514" }, "no case");
  await assert.rejects(db.admin(bare, [d.id, "staff", "spam", c.id]), { code: "23514" }, "nobody");
});

test("a removal replaces the first hold without a gap, and stays until its own lift", async () => {
  const [d, staff] = [await db.drama(), await db.staff("senior")];
  const c = await db.report(d.id, "intimate_image");
  await db.as(staff.id, "select app.case_claim($1, $2)", [c.id, c.version]);
  await db.as(staff.id, "select app.case_decide($1, 2, 'remove', false)", [c.id]);
  const rows = await db.admin(
    "select r.id, r.effect, r.by_id, l.why from app.restrictions r left join app.restriction_lifts l on l.restriction_id = r.id where r.case_id = $1 order by r.created_at",
    [c.id],
  );
  assert.deepEqual(
    rows.map((r) => [r.effect, r.by_id, r.why]),
    [
      ["hold", null, "REPLACED"],
      ["removal", staff.id, null],
    ],
  );
  assert.equal(await seen(d.id), false);
  const other = await db.staff("reviewer");
  await assert.rejects(db.as(other.id, "select app.restriction_lift($1, 'COURT')", [rows[1]?.id]), {
    code: "TS003",
  });
  await db.as(staff.id, "select app.restriction_lift($1, 'COURT')", [rows[1]?.id]);
  assert.equal(await seen(d.id), true);
});
