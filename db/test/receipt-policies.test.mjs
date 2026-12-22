import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { test } from "node:test";
import pg from "pg";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { emptyDb, migrate } from "../testdb.mjs";

const dir = new URL("../migrations/", import.meta.url);
const record = `select decision from app.record_delivery(
  'probe','merchant','event',repeat($1,64),'changed','item')`;
const claim = "select * from app.pending_delivery('probe','merchant')";
const finish = "select app.finish_delivery($1,'probe','merchant') as applied";
const denied = { code: "42501" };

/** @param {import("node:test").TestContext} t @param {boolean} [fresh] */
async function fixture(t, fresh = false) {
  const db = await emptyDb("boundaries");
  const owner = new pg.Client(db.urls.migrator);
  const api = new pg.Client(db.urls.app_user);
  t.after(async () => {
    await Promise.allSettled([owner.end(), api.end()]);
    await db.drop();
  });
  await Promise.all([owner.connect(), api.connect()]);
  if (fresh) {
    await owner.query(`create schema app;grant usage on schema app to app_user;
      create table app.session_epochs(actor_id uuid primary key,epoch bigint);
      grant select on app.session_epochs to app_user`);
    await owner.query(await readFile(new URL("0011_command_keys.sql", dir), "utf8"));
    await owner.query(await readFile(new URL("0014_provider_events.sql", dir), "utf8"));
  } else migrate(db.name, ["up"]);
  /** @param {string} [suffix] */
  async function apply(suffix = "") {
    const name = "0016_receipt_policies" + suffix + ".sql";
    assert.ok((await readdir(dir)).includes(name), name);
    await owner.query(await readFile(new URL(name, dir), "utf8"));
  }
  return { db, api, owner, apply };
}

/** @param {pg.Client} owner */
async function checkWrites(owner) {
  const valid = await owner.query(`select policyname from pg_policies
    where schemaname='app' and tablename='idempotency_keys' and policyname='command_actor'
    and permissive='RESTRICTIVE' and cmd='ALL' and roles='{app_user}'::name[]
    and qual=with_check and qual<>'true'`);
  assert.equal(valid.rowCount, 1);
}

test("F the integrated inventory is clean and actor writes match reads", async (t) => {
  const { owner, api, db } = await fixture(t);
  const result = promisify(execFile)(process.execPath, ["db/lint.mjs", "db", db.name], {
    cwd: new URL("../../", import.meta.url),
  });
  await assert.doesNotReject(result);
  /** @type {unknown} */
  const report = JSON.parse((await result).stdout);
  assert.ok(typeof report === "object" && report !== null && "problems" in report);
  assert.deepEqual(report.problems, []);
  await checkWrites(owner);
  const acl = await owner.query(`select proname from pg_proc where pronamespace='app'::regnamespace
    and proname in ('record_delivery','pending_delivery','finish_delivery')
    and proowner='owner_migrator'::regrole and prosecdef
    and 'search_path=pg_catalog'=any(proconfig)
    and has_function_privilege('app_user',oid,'execute')
    and not has_function_privilege('app_worker',oid,'execute')
    and not has_function_privilege('app_guest',oid,'execute')
    and not has_function_privilege('app_staff',oid,'execute')
    and not exists(select from aclexplode(proacl) as a
      where a.grantee not in ('app_user'::regrole,'owner_migrator'::regrole) or a.is_grantable)`);
  assert.equal(acl.rowCount, 3);
  assert.deepEqual((await api.query("select app.sweep_expired_commands() as n")).rows, [{ n: 0 }]);
});

test("F fresh command policies require a current actor on each write", async (t) => {
  const { api, owner, apply } = await fixture(t, true);
  const alice = randomUUID(),
    bob = randomUUID();
  await owner.query("insert into app.session_epochs values($1,2),($2,1)", [alice, bob]);
  await apply();
  await checkWrites(owner);
  const access = await owner.query(`select policyname from pg_policies where
    schemaname='app' and tablename='idempotency_keys' and policyname='command_access'
    and qual=with_check and qual<>'true'`);
  assert.equal(access.rowCount, 1);
  const put = `insert into app.idempotency_keys(actor_id,operation,key,request_hash,expires_at)
    values($1,'draft.put','key_1234',repeat('a',64),now()+interval '1 day')`;
  await assert.rejects(api.query(put, [alice]), denied);
  await api.query(
    "select set_config('try.actor_id',$1,false),set_config('try.session_epoch','1',false)",
    [alice],
  );
  await assert.rejects(api.query(put, [alice]), denied);
  await api.query("set try.session_epoch='2'");
  await assert.rejects(api.query(put, [bob]), denied);
  await api.query(put, [alice]);
  assert.equal(
    (
      await api.query(
        `update app.idempotency_keys set status='done',response_status=200,response_ref='{}'`,
      )
    ).rowCount,
    1,
  );
  await apply(".down");
  const old = await owner.query(`select 1 from pg_policies where schemaname='app'
    and tablename='idempotency_keys' and policyname='command_access' and qual='true' and with_check is null`);
  assert.equal(old.rowCount, 1);
  await apply();
  await checkWrites(owner);
  assert.equal((await api.query("select key from app.idempotency_keys")).rowCount, 1);
});

test("N the migrator cannot read or change supplier data outside API routines", async (t) => {
  const { api, owner } = await fixture(t);
  await assert.doesNotReject(api.query(record, ["a"]));
  await owner.query("set try.delivery_action='record'");
  assert.equal((await owner.query("select * from app.provider_inbox")).rowCount, 0);
  assert.equal((await owner.query("delete from app.provider_inbox")).rowCount, 0);
  await assert.rejects(owner.query(record, ["b"]), denied);
  await api.query("set try.delivery_action='record'");
  assert.equal((await api.query("select * from app.provider_inbox")).rowCount, 0);
  await assert.rejects(
    api.query(`insert into app.provider_inbox
    (id,channel,merchant,event_id,digest,state,payload,received_at)
    values(gen_random_uuid(),'probe','merchant','forged',repeat('c',64),'accepted','{}',now())`),
    denied,
  );
  assert.deepEqual((await api.query(record, ["a"])).rows, [{ decision: "duplicate" }]);
  assert.deepEqual((await api.query(record, ["b"])).rows, [{ decision: "review" }]);
  assert.deepEqual((await api.query(record, ["b"])).rows, [{ decision: "review" }]);
  const pending = await api.query(claim);
  assert.equal(pending.rowCount, 1);
  /** @type {unknown} */
  const row = pending.rows[0];
  assert.ok(typeof row === "object" && row !== null && "receipt" in row);
  const completed = api.query(finish, [row.receipt]);
  await assert.doesNotReject(completed);
  assert.deepEqual((await completed).rows, [{ applied: true }]);
  assert.equal((await api.query(claim)).rowCount, 0);
  assert.deepEqual((await api.query(record, ["a"])).rows, [{ decision: "duplicate" }]);
  assert.deepEqual((await api.query("show try.delivery_action")).rows, [
    { "try.delivery_action": "record" },
  ]);
});

test("N only intake, recovery and finish may use the corresponding event writes", async (t) => {
  const { api, owner } = await fixture(t);
  await owner.query(`create function app.change_state() returns trigger language plpgsql as $$
      begin new.state:='applied'; new.pending_since:=null; return new; end $$;
    create trigger early before insert or update on app.provider_inbox
    for each row execute function app.change_state()`);
  await assert.rejects(api.query(record, ["a"]), denied);
  await owner.query("alter table app.provider_inbox disable trigger early");
  await assert.doesNotReject(api.query(record, ["a"]));
  await owner.query("alter table app.provider_inbox enable trigger early");
  await assert.rejects(api.query(claim), denied);
  await owner.query("alter table app.provider_inbox disable trigger early");
  const result = api.query(claim);
  await assert.doesNotReject(result);
  assert.equal((await result).rowCount, 1);
});

test("N rollback restores the previous policies and pending work survives", async (t) => {
  const { api, owner, db, apply } = await fixture(t);
  await checkWrites(owner);
  await assert.doesNotReject(api.query(record, ["a"]));
  // Reverse this pair alone, even when newer migrations follow it.
  await apply(".down");
  const previous = await owner.query(`select policyname from pg_policies where schemaname='app'
    and ((tablename='provider_inbox' and policyname='event_writer' and qual='true' and with_check='true')
    or (tablename='idempotency_keys' and policyname='command_actor' and with_check is null))`);
  assert.equal(previous.rowCount, 2);
  const config =
    await owner.query(`select proname from pg_proc where pronamespace='app'::regnamespace
    and proname in ('record_delivery','pending_delivery','finish_delivery')
    and proconfig=array['search_path=pg_catalog']`);
  const original = await owner.query(`select 1 from pg_proc where pronamespace='app'::regnamespace
    and proname='pending_delivery' and prolang=(select oid from pg_language where lanname='sql')`);
  assert.equal(original.rowCount, 1);
  assert.equal(config.rowCount, 3);
  assert.equal((await api.query(claim)).rowCount, 1);
  await apply();
  await checkWrites(owner);
  for (const other of ["probe", "merchant"]) {
    assert.equal((await api.query(claim.replace(other, "unrelated"))).rowCount, 0);
  }
  const peer = new pg.Client(db.urls.app_user);
  await peer.connect();
  try {
    await api.query("begin");
    assert.equal((await api.query(claim)).rowCount, 1);
    await peer.query("set lock_timeout='1s'");
    const skipped = peer.query(claim);
    await assert.doesNotReject(skipped);
    assert.equal((await skipped).rowCount, 0);
  } finally {
    await peer.end();
    await api.query("rollback");
  }
  assert.deepEqual((await api.query(record, ["a"])).rows, [{ decision: "duplicate" }]);
});

test("N a permissive legacy policy cannot restore direct owner access", async (t) => {
  const { api, owner, apply } = await fixture(t, true);
  await owner.query(
    "create policy earlier_access on app.provider_inbox using (true) with check (true)",
  );
  await apply();
  assert.deepEqual((await api.query(record, ["a"])).rows, [{ decision: "accepted" }]);
  assert.equal((await owner.query("select * from app.provider_inbox")).rowCount, 0);
  assert.equal((await owner.query("delete from app.provider_inbox")).rowCount, 0);
  await apply(".down");
  assert.equal((await owner.query("select * from app.provider_inbox")).rowCount, 1);
});
