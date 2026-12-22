// P003-A.B. Each cluster has a private Unix socket. No project database or password file.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import pg from "pg";
import { bootstrapped, empty } from "./clusters.ts";

const db = join(import.meta.dirname, "..");
const denied = { code: "42501" };
const reserved = ["app_guest", "app_staff", "auth_admin", "epoch_admin"];
const logins = ["app_user", "app_worker", "owner_migrator"];
const expected = [...logins, ...reserved].sort();

/** @param {import("node:test").TestContext} t */
async function cluster(t) {
  const connect = await empty(t);
  const admin = await connect("postgres");
  const entries = await readdir(db);
  const install = entries.includes("provision")
    ? await readFile(join(db, "provision/roles.sql"), "utf8")
    : "select 1";
  return { admin, connect, install };
}

const roles = `
  select rolname, rolcanlogin, rolsuper or rolbypassrls or rolreplication or
         rolcreatedb or rolcreaterole or rolinherit or rolpassword is not null as extra
  from pg_authid where rolname !~ '^pg_' and rolname <> 'postgres' order by 1`;

/** @param {pg.Client} admin */
async function checkMemberships(admin) {
  const memberships = await admin.query(
    `
    select pg_get_userbyid(member) as grantee, pg_get_userbyid(roleid) as target,
           admin_option, inherit_option, set_option
    from pg_auth_members where pg_get_userbyid(member) = any($1) order by 1,2`,
    [expected],
  );
  assert.deepEqual(
    memberships.rows,
    [
      { grantee: "app_user", target: "app_staff" },
      { grantee: "owner_migrator", target: "auth_admin" },
      { grantee: "owner_migrator", target: "epoch_admin" },
    ].map((pair) => ({
      ...pair,
      admin_option: false,
      inherit_option: pair.target === "auth_admin",
      set_option: true,
    })),
  );
}

test("B fresh cluster limits login, membership and DDL to each role", async (t) => {
  const { admin, connect, install } = await cluster(t);
  await admin.query(install);
  assert.deepEqual(
    (await admin.query(roles)).rows,
    expected.map((rolname) => ({
      rolname,
      rolcanlogin: logins.includes(rolname),
      extra: false,
    })),
  );
  await checkMemberships(admin);
  await admin.query("alter database postgres owner to owner_migrator");
  const migrator = await connect("owner_migrator");
  await migrator.query("create table public.test_owner (entry int)");
  const api = await connect("app_user");
  await assert.rejects(api.query("create table public.invalid (entry int)"), denied);
  await assert.rejects(api.query("set role owner_migrator"), denied);
  await assert.rejects(api.query("set role auth_admin"), denied);
  await assert.rejects(api.query("set role epoch_admin"), denied);
  const worker = await connect("app_worker");
  await assert.rejects(worker.query("create table public.invalid (entry int)"), denied);
  await assert.rejects(worker.query("set role app_user"), denied);
  assert.deepEqual(
    (await api.query("select tableowner from pg_tables where tablename='test_owner'")).rows,
    [{ tableowner: "owner_migrator" }],
  );
});

test("B the API holds the staff role only inside a transaction that asks for it", async (t) => {
  const { admin, connect, install } = await cluster(t);
  await admin.query(install);
  await admin.query("create table public.cases (entry int)");
  await admin.query("grant select on public.cases to app_staff");
  const [api, worker] = [await connect("app_user"), await connect("app_worker")];
  await assert.rejects(api.query("select entry from public.cases"), denied);
  await api.query("begin");
  await api.query("set local role app_staff");
  assert.equal((await api.query("select entry from public.cases")).rowCount, 0);
  await api.query("commit");
  await assert.rejects(api.query("select entry from public.cases"), denied);
  await assert.rejects(worker.query("set role app_staff"), denied);
  const local = await readFile(join(db, "../scripts/pg-bootstrap.sh"), "utf8");
  const [grant = ""] = /grant app_staff to app_user[^;]*/u.exec(install) ?? [];
  assert.ok(local.includes(grant.replace(/\s+/gu, " ")), "the local cluster gives the same");
});

test("B a managed database and a local one give every login the same time limits", async (t) => {
  const { admin, install } = await cluster(t);
  await admin.query(install);
  const managed = await admin.query(`select rolname || '.' || unnest(rolconfig) as rule
    from pg_roles where rolconfig is not null and rolname <> 'postgres' order by 1`);
  const local = await readFile(join(db, "../scripts/pg-bootstrap.sh"), "utf8");
  const rules = local.matchAll(/alter role (?<rule>\w+ set \w+ = '\w+)'/gu);
  assert.deepEqual(
    managed.rows.map((/** @type {{ rule: string }} */ row) => row.rule),
    Array.from(rules, ({ groups }) =>
      groups?.rule?.replace(" set ", ".").replace(" = '", "="),
    ).sort(),
  );
  assert.equal(managed.rowCount, 5);
});

const limits = `select name, setting from pg_settings where name in
  ('statement_timeout', 'idle_in_transaction_session_timeout', 'lock_timeout') order by name`;

/** What a login may wait for, and what the server says when it makes a table. @param {pg.Client} c */
async function standing(c) {
  const waits = (await c.query(limits)).rows;
  const made = await c.query("create table public.mine (entry int)").then(
    () => "made",
    (/** @type {unknown} */ e) => (e instanceof pg.DatabaseError ? e.code : String(e)),
  );
  return { waits, made };
}

test("VD-101.04 two empty clusters, one per install: equal limits for three logins, and only the migrator makes a table", async (t) => {
  const local = await bootstrapped(t);
  const { admin, connect, install } = await cluster(t);
  await admin.query(install);
  await admin.query("alter database postgres owner to owner_migrator");
  const seen = [];
  for (const user of logins) {
    const managed = await standing(await connect(user));
    assert.deepEqual(await standing(await local.connect(user)), managed, user);
    seen.push([user, managed.made, ...managed.waits.map(({ setting }) => setting)]);
  }
  console.log(JSON.stringify({ evidence: "login, own table, idle, lock, statement (ms)", seen }));
  assert.deepEqual(seen, [
    ["app_user", "42501", "10000", "0", "900"],
    ["app_worker", "42501", "30000", "0", "30000"],
    ["owner_migrator", "made", "0", "5000", "0"],
  ]);
});

test("B a reserved name collision rolls back the entire installation", async (t) => {
  const { admin, install } = await cluster(t);
  await admin.query("create role app_staff login noinherit");
  await assert.rejects(admin.query(install), { code: "42710" });
  await admin.query("rollback");
  assert.deepEqual((await admin.query(roles)).rows, [
    { rolname: "app_staff", rolcanlogin: true, extra: false },
  ]);
});
