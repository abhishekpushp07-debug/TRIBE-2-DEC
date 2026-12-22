// P003-A.G. Nothing in the predecessor limits row access, even for writes.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import pg from "pg";
import { emptyDb } from "../testdb.mjs";

const a = "a" + randomUUID().slice(1),
  b = randomUUID(),
  missing = randomUUID(),
  zero = randomUUID();
const denial = { code: "42501" };
const tables = ["accounts", "recovery_requests", "session_epochs", "sessions"];
const before = `
  create schema app;
  grant usage on schema app to app_user;
  create table app.accounts (id uuid primary key);
  create table app.sessions (account_id uuid);
  create table app.recovery_requests (account_id uuid, body text);
  create table app.session_epochs (actor_id uuid primary key, epoch bigint);
  grant select, insert, update, delete on all tables in schema app to app_user;
  ${tables.map((table) => `create policy original on app.${table} to app_user using (true) with check (true);`).join("\n")}
`;
const current = `
  select actor_id from app.session_epochs
  union all select id from app.accounts
  union all select account_id from app.sessions
  union all select account_id from app.recovery_requests`;

/** @param {import("node:test").TestContext} t */
async function fresh(t) {
  const d = await emptyDb("scope");
  const owner = new pg.Client({ connectionString: d.urls.migrator });
  const api = new pg.Client({ connectionString: d.urls.app_user });
  t.after(async () => {
    await Promise.all([api.end(), owner.end()]);
    await d.drop();
  });
  await Promise.all([api.connect(), owner.connect()]);
  await owner.query(before);
  await owner.query("insert into app.accounts select unnest($1::uuid[])", [[a, b, missing, zero]]);
  await owner.query(`
    insert into app.sessions select id from app.accounts;
    insert into app.recovery_requests select id, 'initial' from app.accounts`);
  await owner.query("insert into app.session_epochs values ($1,2), ($2,1), ($3,0)", [a, b, zero]);
  const dir = join(import.meta.dirname, "../migrations");
  const files = await readdir(dir);
  /** @param {string} suffix */
  async function apply(suffix) {
    const name = "0010_account_scope" + suffix + ".sql";
    const sql = files.includes(name) ? await readFile(join(dir, name), "utf8") : "select 1";
    await owner.query(sql);
  }
  await apply("");
  return { api, owner, apply };
}

/** @param {pg.Client} c @param {string} actor @param {string} epoch */
async function bind(c, actor, epoch) {
  await c.query("begin");
  await c.query(
    "select set_config('try.actor_id',$1,true), set_config('try.session_epoch',$2,true)",
    [actor, epoch],
  );
}

/** @param {pg.Client} c @param {string} actor @param {string} epoch */
async function own(c, actor, epoch) {
  await bind(c, actor, epoch);
  const result = await c.query(
    `select count(*)::int as n, bool_and(actor_id = $1) as own from (${current}) visible`,
    [actor],
  );
  assert.deepEqual(result.rows, [{ n: 4, own: true }]);
  await c.query("commit");
  assert.equal((await c.query(current)).rowCount, 0);
}

test("G mandatory account scope survives a permissive policy and a shared connection", async (t) => {
  const { api } = await fresh(t);
  await own(api, a, "2");
  await own(api, b, "1");
});

test("G all four tables force row security with a statement-level owner lookup", async (t) => {
  const { api, owner } = await fresh(t);
  const flags = await owner.query(`
    select relname from pg_class c join pg_policy p on c.oid=p.polrelid
    where c.relnamespace='app'::regnamespace and c.relrowsecurity and c.relforcerowsecurity
      and not p.polpermissive and p.polcmd='*' and p.polwithcheck is not null
      and p.polroles=array['app_user'::regrole::oid] order by 1`);
  assert.deepEqual(
    flags.rows,
    tables.map((relname) => ({ relname })),
  );
  await bind(api, a, "2");
  const plan = await api.query(
    "explain (analyze, costs off, timing off, format json) select id from app.accounts",
  );
  const text = JSON.stringify(plan.rows);
  assert.match(text, /"Parent Relationship":"InitPlan"/u);
  assert.doesNotMatch(text, /"Parent Relationship":"SubPlan"/u);
  assert.doesNotMatch(text, /"Actual Loops":(?!1[,}])/u);
});

test("G missing malformed unknown and expired settings read nothing", async (t) => {
  const { api } = await fresh(t);
  assert.equal((await api.query(current)).rowCount, 0);
  /** @type {[string,string,string][]} */
  const cases = [
    ["empty both", "", ""],
    ["empty actor", "", "2"],
    ["empty epoch", a, ""],
    ["not a UUID", "invalid", "2"],
    ["actor suffix", a + "x", "2"],
    ["uppercase actor", a.toUpperCase(), "2"],
    ["compact actor", a.replaceAll("-", ""), "2"],
    ["braced actor", "{" + a + "}", "2"],
    ["expired", a, "1"],
    ["future", a, "3"],
    ["signed", a, "+2"],
    ["padded", a, "02"],
    ["trailing space", a, "2 "],
    ["overflow", a, "9".repeat(90)],
    ["not a number", a, "abc"],
    ["unknown actor", missing, "1"],
    ["zero epoch", zero, "0"],
  ];
  // The parent runs one subtest at a time on the same physical connection.
  await Promise.all(
    cases.map(([label, actor, epoch]) =>
      t.test(label, async () => {
        await bind(api, actor, epoch);
        try {
          const read = api.query(current);
          await assert.doesNotReject(read);
          assert.equal((await read).rowCount, 0);
        } finally {
          await api.query("rollback");
        }
      }),
    ),
  );
});

test("G an API caller cannot manufacture or change an epoch", async (t) => {
  const { api } = await fresh(t);
  await bind(api, missing, "1");
  await assert.rejects(
    api.query("insert into app.session_epochs values ($1,1)", [missing]),
    denial,
  );
  await api.query("rollback");
  await bind(api, a, "2");
  assert.equal((await api.query("delete from app.session_epochs")).rowCount, 0);
  await assert.rejects(api.query("update app.session_epochs set epoch=3"), denial);
});

test("G recovery writes require a live owner and reveal no other row", async (t) => {
  const { api } = await fresh(t);
  await bind(api, missing, "1");
  const change = "update app.recovery_requests set body='edited' where account_id=$1";
  assert.equal((await api.query(change, [b])).rowCount, 0);
  assert.equal((await api.query(change, [randomUUID()])).rowCount, 0);
  const insert = "insert into app.recovery_requests values ($1,'new')";
  await assert.rejects(api.query(insert, [missing]), denial);
  await api.query("rollback");
  await bind(api, a, "2");
  await assert.doesNotReject(async () => {
    assert.equal((await api.query(change, [a])).rowCount, 1);
    assert.equal((await api.query(insert, [a])).rowCount, 1);
  });
  await assert.rejects(api.query(insert, [b]), denial);
  await api.query("rollback");
  await bind(api, a, "2");
  await assert.rejects(api.query("update app.recovery_requests set account_id=$1", [b]), denial);
  await api.query("rollback");
  await bind(api, a, "2");
  await assert.rejects(api.query("insert into app.sessions values ($1)", [b]), denial);
  await api.query("rollback");
  await bind(api, a, "2");
  await assert.rejects(api.query("insert into app.accounts values ($1)", [randomUUID()]), denial);
});

test("G reverting only the new policies preserves the predecessor and its rows", async (t) => {
  const { api, owner, apply } = await fresh(t);
  await own(api, b, "1");
  await apply(".down");
  const inventory = await owner.query(`
    select polname from pg_policy p join pg_class c on c.oid=p.polrelid
    where c.relnamespace='app'::regnamespace and c.relrowsecurity and c.relforcerowsecurity`);
  assert.deepEqual(
    inventory.rows,
    tables.map(() => ({ polname: "original" })),
  );
  assert.equal((await api.query(current)).rowCount, 15);
  await apply("");
  await own(api, a, "2");
});
