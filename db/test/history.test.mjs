// P003 A.O. Use an inert predecessor. The migration under test supplies all protection.
import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { copyFile, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { emptyDb } from "../testdb.mjs";

const db = join(import.meta.dirname, "..");
const version = "0009_history";
const denied = { code: "42501" };
const target = 'app."Order Log"';
const protect = "select app.make_append_only('app.\"Order Log\"')";
const routine = "'app.make_append_only(regclass)'::regprocedure";
const before = `
  create schema app;
  grant usage on schema app to app_user, app_worker, app_guest, app_staff;
  create function app.make_append_only(regclass) returns void language sql as 'select';
  create table app.audit_log (entry int);
  create table app.recovery_request_history (entry int);
  create table ${target} (entry int);
  create table app.notes (entry int);
  grant select, insert, update, delete, truncate on all tables in schema app to app_user;
  grant update (entry) on app.audit_log to public;
  grant delete on app.recovery_request_history to app_worker;
  insert into ${target} values (1);
`;

/** @param {import("node:test").TestContext} t */
async function fresh(t) {
  const d = await emptyDb("history");
  const dir = await mkdtemp(join(tmpdir(), "history-"));
  const owner = new pg.Client({ connectionString: d.urls.migrator });
  const user = new pg.Client({ connectionString: d.urls.app_user });
  t.after(async () => {
    await Promise.all([user.end(), owner.end()]);
    await d.drop();
    await rm(dir, { recursive: true, force: true });
  });
  await Promise.all([user.connect(), owner.connect()]);
  await owner.query(before);
  const files = join(db, "migrations");
  const names = (await readdir(files)).filter((name) => name.startsWith(version + "."));
  await Promise.all(names.map((name) => copyFile(join(files, name), join(dir, name))));
  /** @param {string} command */
  function migrate(command) {
    execFileSync(process.execPath, [join(db, "migrate.mjs"), command], {
      env: { ...process.env, MIGRATE_DIRS: dir, DATABASE_URL: d.urls.migrator },
    });
  }
  return { owner, user, migrate };
}

test("O protection keeps reads and appends and denies changes to recorded rows", async (t) => {
  const { owner, user, migrate } = await fresh(t);
  migrate("up");
  await owner.query(protect);
  await owner.query(protect);
  await user.query(`insert into ${target} values (2)`);
  await assert.rejects(user.query(`update ${target} set entry = 0`), denied);
  await assert.rejects(user.query(`delete from ${target}`), denied);
  await assert.rejects(user.query(`truncate ${target}`), denied);
  const { rows } = await user.query(`select entry from ${target} order by entry`);
  assert.deepEqual(rows, [{ entry: 1 }, { entry: 2 }]);
  await user.query("insert into app.notes values (1)");
  assert.equal((await user.query("update app.notes set entry = 2")).rowCount, 1);
});

test("O protection removes PUBLIC and app column rights on the exact table", async (t) => {
  const { owner, migrate } = await fresh(t);
  migrate("up");
  await owner.query(`
    grant update (entry) on ${target} to app_guest, app_staff, public;
    grant delete, truncate on ${target} to app_worker, app_guest, app_staff;
    ${protect};
  `);
  const { rows } = await owner.query(`
    select rolname from pg_roles
    where rolname in ('app_user','app_worker','app_guest','app_staff') and (
      has_any_column_privilege(oid, '${target}', 'UPDATE') or
      has_table_privilege(oid, '${target}', 'DELETE,TRUNCATE')
    ) order by 1`);
  assert.deepEqual(rows, []);
});

test("O upgrade protects both histories and limits the invoker routine", async (t) => {
  const { owner, user, migrate } = await fresh(t);
  migrate("up");
  const { rows } = await owner.query(`
    select prosecdef, proconfig, pg_get_userbyid(proowner) as owner,
      has_table_privilege('app_user', 'app.audit_log', 'SELECT') as read,
      has_table_privilege('app_user', 'app.audit_log', 'INSERT') as append,
      has_any_column_privilege('app_user', 'app.audit_log', 'UPDATE') as edit,
      has_table_privilege('app_worker','app.recovery_request_history','DELETE') as erase,
      has_function_privilege('app_guest',oid,'EXECUTE') as guest,
      has_function_privilege('app_staff',oid,'EXECUTE') as staff,
      has_function_privilege('app_worker',oid,'EXECUTE') as worker
    from pg_proc where oid = ${routine}`);
  assert.deepEqual(rows, [
    {
      prosecdef: false,
      proconfig: ["search_path=pg_catalog"],
      owner: "owner_migrator",
      read: true,
      append: true,
      edit: false,
      erase: false,
      guest: false,
      staff: false,
      worker: false,
    },
  ]);
  await assert.rejects(user.query(protect), denied);
  await assert.rejects(user.query("delete from app.recovery_request_history"), denied);
  await assert.rejects(user.query("truncate app.audit_log"), denied);
});

test("O rollback restores the previous routine without reopening writes", async (t) => {
  const { owner, user, migrate } = await fresh(t);
  const original = (await owner.query(`select ${routine}::oid as id`)).rows;
  migrate("up");
  assert.notDeepEqual((await owner.query(`select ${routine}::oid as id`)).rows, original);
  const prior = await owner.query(
    `select has_schema_privilege('app_user',pronamespace,'USAGE') as allowed
    from pg_proc where oid = 'rollback_0009.make_append_only(regclass)'::regprocedure`,
  );
  assert.deepEqual(prior.rows, [{ allowed: false }]);
  await owner.query(protect);
  migrate("down");
  assert.deepEqual((await owner.query(`select ${routine}::oid as id`)).rows, original);
  await assert.rejects(user.query(`delete from ${target}`), denied);
  migrate("up");
  await owner.query(protect);
  assert.deepEqual((await user.query(`select * from ${target}`)).rows, [{ entry: 1 }]);
});
