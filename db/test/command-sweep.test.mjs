// P004 A.B, D-181. The API can sweep across actors but cannot choose a cutoff or read keys.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import pg from "pg";
import { adminClient, emptyDb, migrate } from "../testdb.mjs";

const dir = join(import.meta.dirname, "../migrations");
const sweep = "select app.sweep_expired_commands() as deleted";
const keys = "app.idempotency_keys";
const audit = "app.audit_log";
const fresh = `create schema app;
  grant usage on schema app to app_user;
  create table app.session_epochs(actor_id uuid primary key,epoch bigint);
  grant select on app.session_epochs to app_user;
  create table app.audit_log(actor_kind text,actor_ref text,action text,subject text,detail jsonb);
  alter table app.audit_log enable row level security;
  alter table app.audit_log force row level security`;

/** @param {import("node:test").TestContext} t @param {boolean} [installed] */
async function fixture(t, installed = false) {
  const db = await emptyDb("sweep");
  const owner = new pg.Client({ connectionString: db.urls.migrator });
  const admin = await adminClient(db.name);
  const api = new pg.Client({ connectionString: db.urls.app_user });
  const peer = new pg.Client({ connectionString: db.urls.app_user });
  const clients = [admin, owner, api, peer];
  t.after(async () => {
    await Promise.allSettled(clients.map((c) => c.end()));
    await db.drop();
  });
  await Promise.all([owner, api, peer].map((c) => c.connect()));
  if (installed) migrate(db.name, ["up"]);
  else {
    await owner.query(fresh);
    await owner.query(await readFile(join(dir, "0011_command_keys.sql"), "utf8"));
  }
  /** @param {string} [prefix] @param {string} [suffix] */
  async function apply(prefix = "", suffix = "") {
    const name = "0015_expired_commands" + suffix + ".sql";
    assert.ok((await readdir(dir)).includes(name), name);
    await owner.query(prefix + "; " + (await readFile(join(dir, name), "utf8")));
  }
  /** @param {number} n */
  async function seed(n) {
    await admin.query(
      `insert into ${keys}(actor_id,operation,key,request_hash,expires_at)
      select gen_random_uuid(),'draft.put','sample_key_'||i,repeat('a',64),
        now()-interval '1 day'+i*interval '1 second' from generate_series(1,$1::int) i`,
      [n],
    );
  }
  return { owner, admin, api, peer, apply, seed };
}

/** @param {pg.Client} c @param {number} expected */
async function batch(c, expected) {
  await c.query("set lock_timeout = '1s'");
  const result = c.query(sweep);
  await assert.doesNotReject(result);
  assert.deepEqual((await result).rows, [{ deleted: expected }]);
}

/** @param {pg.Client} admin @param {number[]} counts */
async function audits(admin, counts) {
  const rows = await admin.query(`select actor_kind,actor_ref,action,subject,detail from ${audit}
    order by (detail->>'deleted')::int`);
  assert.deepEqual(
    rows.rows,
    counts.map((deleted) => ({
      actor_kind: "worker",
      actor_ref: "api",
      action: "idempotency.sweep",
      subject: null,
      detail: { deleted },
    })),
  );
}

test("B sweep expires at the statement deadline across actors", async (t) => {
  const { apply, admin } = await fixture(t);
  await apply();
  await admin.query("begin");
  // One simple-query message gives all statements the same statement_timestamp().
  await admin.query(`insert into ${keys}(actor_id,operation,key,request_hash,expires_at)
    select gen_random_uuid(),'draft.put','sample_key_'||i,repeat('a',64),
    statement_timestamp()+i*interval '1 microsecond' from generate_series(-1,1) i;
    set local role app_user; ${sweep}; reset role`);
  assert.deepEqual((await admin.query(`select key from ${keys}`)).rows, [{ key: "sample_key_1" }]);
  await audits(admin, [2]);
  await admin.query("commit");
});

test("B sweep takes the oldest 500 and skips locked writers", async (t) => {
  const { apply, admin, api, seed } = await fixture(t);
  await apply();
  await seed(502);
  await admin.query(`update ${keys} set status='done',response_status=201,response_ref='{}'
    where key='sample_key_2'`);
  await admin.query("begin");
  await admin.query(`delete from ${keys} where key='sample_key_1'`);
  await batch(api, 500);
  await admin.query("rollback");
  assert.deepEqual((await admin.query(`select key from ${keys} order by expires_at`)).rows, [
    { key: "sample_key_1" },
    { key: "sample_key_502" },
  ]);
  await batch(api, 2);
  await batch(api, 0);
  await audits(admin, [2, 500]);
});

test("B competing sweep transactions own disjoint audited batches", async (t) => {
  const { apply, admin, api, peer, seed } = await fixture(t);
  await apply();
  await seed(501);
  await api.query("begin");
  await batch(api, 500);
  await batch(peer, 1);
  await audits(admin, [1]);
  await api.query("rollback");
  assert.equal((await admin.query(`select 1 from ${keys}`)).rowCount, 500);
  await batch(peer, 500);
  await audits(admin, [1, 500]);
});

test("B a failed or suppressed audit preserves every receipt", async (t) => {
  const { apply, admin, api, seed } = await fixture(t);
  await apply();
  await seed(2);
  await admin.query(`alter table ${audit} add constraint audit_failure check(false) not valid`);
  await assert.rejects(api.query(sweep), { code: "23514" });
  await admin.query(`alter table ${audit} drop constraint audit_failure;
    create function app.suppress() returns trigger language plpgsql as $$
    begin return null; end $$;
    create trigger suppress before insert on ${audit} for each row execute function app.suppress()`);
  await assert.rejects(api.query(sweep), { code: "55000" });
  assert.equal((await admin.query(`select 1 from ${keys}`)).rowCount, 2);
  await audits(admin, []);
});

test("B only the API can call the fixed sweep and direct access stays narrow", async (t) => {
  const { apply, admin, owner, api, seed } = await fixture(t);
  await apply();
  const proc = await admin.query(`select 1 from pg_proc p
    where p.oid=to_regprocedure('app.sweep_expired_commands()') and p.prosecdef
    and p.proconfig=array['search_path=pg_catalog'] and p.prorettype='integer'::regtype
    and p.proowner='owner_migrator'::regrole
    and has_function_privilege('app_user',p.oid,'execute')
    and not has_function_privilege('app_worker',p.oid,'execute')
    and not has_function_privilege('app_guest',p.oid,'execute')
    and not has_function_privilege('app_staff',p.oid,'execute')`);
  assert.equal(proc.rowCount, 1);
  await seed(1);
  await admin.query(`insert into ${keys}(actor_id,operation,key,request_hash,expires_at)
    values(gen_random_uuid(),'draft.put','live_key',repeat('b',64),now()+interval '1 day')`);
  assert.equal((await api.query(`delete from ${keys}`)).rowCount, 0);
  assert.equal((await api.query(`select * from ${keys}`)).rowCount, 0);
  assert.deepEqual((await owner.query(`select key from ${keys}`)).rows, [{ key: "sample_key_1" }]);
  await assert.rejects(
    owner.query(`insert into ${audit}(actor_kind,actor_ref,action,detail)
    values ('worker','api','idempotency.sweep','{"deleted":1,"key":"private"}')`),
    { code: "42501" },
  );
  await assert.rejects(
    owner.query(`update ${keys} set status='done',response_status=201,response_ref='{}'`),
    { code: "42501" },
  );
  // The refusal arrives before the server ends the update and frees its row, which the sweep would skip.
  await owner.query("select 1");
  await batch(api, 1);
  assert.equal((await owner.query(`delete from ${keys}`)).rowCount, 0);
  assert.equal((await admin.query(`select * from ${keys}`)).rowCount, 1);
});

test("B sweep requires forced security on both tables", async (t) => {
  const { apply } = await fixture(t);
  for (const table of [keys, audit]) {
    for (const mode of ["disable", "no force"]) {
      await assert.rejects(apply(`alter table ${table} ${mode} row level security`), {
        code: "55000",
      });
    }
  }
});

test("B installed receipts and grants survive sweep rollback and reapplication", async (t) => {
  const { apply, admin, api, seed } = await fixture(t, true);
  const count = await admin.query("select to_regprocedure('app.sweep_expired_commands()') as fn");
  assert.deepEqual(count.rows, [{ fn: "app.sweep_expired_commands()" }]);
  await seed(3);
  await apply("", ".down");
  await assert.rejects(api.query(sweep), { code: "42883" });
  const state =
    await admin.query(`select 1 from pg_class c where c.oid in ('${keys}'::regclass,'${audit}'::regclass)
    and relrowsecurity and relforcerowsecurity and not exists(select from pg_policy p where p.polrelid=c.oid
    and 'owner_migrator'::regrole=any(p.polroles) and p.polname<>'idempotency_keys_erase')`); // that one erases who has left (0039)
  assert.equal(state.rowCount, 2);
  assert.equal((await api.query(`delete from ${keys}`)).rowCount, 0);
  await apply();
  await batch(api, 3);
  await audits(admin, [3]);
});
