// VD-719: hidden at once, 14 days to undo, then table by table until only what the law keeps is left.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { after, before, test } from "node:test";
import { promisify } from "node:util";
import { lab, owned, signIn } from "./safety-kit.ts";

/** @type {import("./safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("deletion");
  assert.equal(await db.has("app.deletions"), true, "the deletions table exists");
});
after(() => db.close());

const ASK = "select app.delete_account(gen_random_uuid()::text) as d";
/** @param {number} days */
const later = (days) => new Date(Date.now() + days * 86_400_000);
/** @param {string} drama */
const visible = async (drama) => {
  const sql =
    "select (select count(*) from app.dramas where id = $1) + (select count(*) from app.episodes where drama_id = $1) as n";
  return Number((await db.as(null, sql, [drama]))[0]?.n);
};

test("asked for: everything of the person is hidden at once and every session is over", async () => {
  const { d, owner } = await owned(db);
  assert.equal(await visible(d.id), 7);
  await db.as(owner.id, ASK);
  assert.equal(await visible(d.id), 0);
  assert.deepEqual(await db.as(owner.id, "select app.me() as me"), [{ me: null }]);
  assert.deepEqual(
    await db.admin("select state from app.deletions where account_id = $1", [owner.id]),
    [{ state: "waiting" }],
  );
  assert.deepEqual(await db.as(null, "select app.leaving($1) as yes", [owner.id]), [{ yes: true }]);
});

test("undone within 14 days everything is as it was, whatever else held it stays; later it cannot be undone", async () => {
  const [a, b] = [await owned(db), await owned(db)];
  await db.report(String(a.d.episodes[0]), "intimate_image", { kind: "episode" });
  for (const { owner } of [a, b]) {
    await db.as(owner.id, ASK);
    await signIn(db, owner.id);
    await assert.rejects(db.as(owner.id, ASK), { code: "TS005" });
  }
  const undo = "select app.undo_deletion() as done";
  const both = await Promise.all([db.as(a.owner.id, undo), db.as(a.owner.id, undo)]);
  assert.deepEqual(
    both
      .flat()
      .map((r) => r.done)
      .sort(),
    [false, true],
  );
  assert.equal(
    await visible(a.d.id),
    6,
    "the drama and five episodes; the reported one still waits for a person",
  );
  await db.admin("update app.deletions set erase_at = now() where account_id = $1", [b.owner.id]);
  assert.deepEqual(await db.as(b.owner.id, undo), [{ done: false }]);
  assert.equal(await visible(b.d.id), 0);
});

test("every table with a person in it stands in the list, and a new one without a line is named", async () => {
  assert.deepEqual(await db.admin("select * from app.data_gaps()"), []);
  await db.admin("create table app.new_thing (id uuid primary key, account_id uuid not null)");
  assert.deepEqual(await db.admin("select * from app.data_gaps()"), [
    { relation: "new_thing", problem: "no line in app.data_map" },
  ]);
  const name = new URL(db.urls.migrator).pathname.slice(1);
  const lint = promisify(execFile)(process.execPath, ["db/lint.mjs", "db", name]);
  await assert.rejects(lint, { code: 1, stdout: /app\.new_thing: no line in app\.data_map/ });
  await db.admin("drop table app.new_thing");
  await db.admin("alter table app.channels rename column bio to about");
  const broken = await db.admin("select relation from app.data_gaps()");
  await db.admin("alter table app.channels rename column about to bio");
  assert.deepEqual(broken, [{ relation: "channels" }]);
});

test("staff leave their office first, and nobody begins an erase before its day", async () => {
  const staff = await db.staff("reviewer");
  await assert.rejects(db.as(staff.id, ASK), { code: "TS004" });
  const { owner } = await owned(db);
  await db.as(owner.id, ASK);
  await db.worker("select app.erase_begin($1)", [later(13.9)]);
  assert.deepEqual(
    await db.admin("select state from app.deletions where account_id = $1", [owner.id]),
    [{ state: "waiting" }],
  );
  await assert.rejects(db.as(owner.id, "select app.erase_begin(now())"), { code: "42501" });
});

// One row of a person in each table that came after the list of 0039.
const LATER = {
  choices:
    "insert into app.choices (account_id, languages, genres, chosen_at) values ($1, '{hi}', '{}', now())",
  hides:
    "insert into app.hides (account_id, target_id, kind) values ($1, gen_random_uuid(), 'drama')",
  continue_removed:
    "insert into app.continue_removed (account_id, drama_id, seq) values ($1, gen_random_uuid(), 1)",
  searches:
    "insert into app.searches (account_id, sign, word, at) values ($1, '\\x01', 'x', now())",
  search_settings: "insert into app.search_settings (account_id, months) values ($1, 3)",
};
test("erasing reaches the tables that came later, and nobody else's rows in them", async () => {
  const [{ owner }, other] = [await owned(db), await db.person()];
  const plant = Object.values(LATER).flatMap((sql) =>
    [owner.id, other.id].map((id) => db.admin(sql, [id])),
  );
  await Promise.all(plant);
  await db.as(owner.id, ASK);
  const now = later(14.1);
  await db.worker("select app.erase_begin($1)", [now]);
  const open = await db.worker("select id from app.erase_open($1, '{}')", [now]);
  const run = "select relation, problem from app.erase_run($1)";
  assert.deepEqual(await db.worker(run, [open.map((t) => t.id)]), []);
  const rows = Object.keys(LATER).map(async (table) => {
    const left = await db.admin(
      `select account_id from app.${table} where account_id in ($1, $2)`,
      [owner.id, other.id],
    );
    return [table, left.map((r) => (r.account_id === owner.id ? "who left" : "the other"))];
  });
  assert.deepEqual(
    Object.fromEntries(await Promise.all(rows)),
    Object.fromEntries(Object.keys(LATER).map((table) => [table, ["the other"]])),
  );
});

test("a table that erasing cannot reach is named, although it has its line", async () => {
  const gaps = "select relation, problem from app.data_gaps() where relation = 'new_thing'";
  await db.admin("create table app.new_thing (id uuid primary key, account_id uuid not null)");
  await db.admin(
    "insert into app.data_map (relation, mine, days, why) values ('new_thing', 'account_id = $1', 0, 'new')",
  );
  const named = await db.admin(gaps);
  await db.admin("delete from app.data_map where relation = 'new_thing'");
  await db.admin("drop table app.new_thing");
  assert.deepEqual(named, [{ relation: "new_thing", problem: "no policy new_thing_erase" }]);
});
