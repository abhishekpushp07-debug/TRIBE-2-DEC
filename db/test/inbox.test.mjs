// P004 A.N. Exercise a fresh schema and an inert historical ledger.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import pg from "pg";
import { emptyDb } from "../testdb.mjs";

const previous = `
 create table app.provider_inbox(
   id uuid primary key,channel text not null,merchant text not null,event_id text not null,
   digest text not null,state text not null,payload jsonb not null,received_at timestamptz not null);
 create unique index old_intake on app.provider_inbox(channel,merchant,event_id) where state <> 'review';
 grant select, insert, update, delete on app.provider_inbox to app_user, app_worker;
 create policy legacy on app.provider_inbox using(true);
 insert into app.provider_inbox values
   (gen_random_uuid(),'probe','market','old',repeat('c',64),'accepted','{"old":true}',now());
 alter table app.provider_inbox enable row level security;
 alter table app.provider_inbox force row level security`;
const base = ["probe", "market", "event-1", "a".repeat(64), "item.updated", "item_1"];
const record = "select * from app.record_delivery($1,$2,$3,$4,$5,$6)";
const pending = "select * from app.pending_delivery($1,$2)";
const finish = "select app.finish_delivery($1,$2,$3) as done";
const all = "select * from app.provider_inbox";
const scope = ["probe", "market"];

/** @param {import("node:test").TestContext} t @param {boolean} [installed] */
async function ledger(t, installed = false) {
  const db = await emptyDb("event");
  const owner = new pg.Client({ connectionString: db.urls.migrator });
  const api = new pg.Pool({ connectionString: db.urls.app_user, max: 2 });
  t.after(async () => {
    await Promise.allSettled([owner.end(), api.end()]);
    await db.drop();
  });
  await owner.connect();
  await owner.query("create schema app;grant usage on schema app to app_user");
  if (installed) await owner.query(previous);
  const dir = join(import.meta.dirname, "../migrations");
  /** @param {string} [way] */
  async function migrate(way = "") {
    const name = "0014_provider_events" + way + ".sql";
    if ((await readdir(dir)).includes(name))
      await owner.query(await readFile(join(dir, name), "utf8"));
  }
  await assert.doesNotReject(migrate());
  const probe =
    "select 1 where to_regprocedure('app.record_delivery(text,text,text,text,text,text)') is not null";
  assert.equal(
    (await owner.query(probe)).rowCount,
    1,
    "a verified event needs a database intake boundary",
  );
  return { owner, api, migrate };
}

/** @param {pg.Pool} api @param {string} decision @param {string[]} fields */
async function accept(api, decision, fields) {
  const attempt = api.query(record, fields);
  await assert.doesNotReject(attempt);
  /** @type {unknown} */
  const row = (await attempt).rows[0];
  assert.ok(typeof row === "object" && row !== null);
  assert.ok("decision" in row && "receipt" in row);
  assert.equal(row.decision, decision);
  if (decision === "accepted") assert.equal(typeof row.receipt, "string");
  else assert.equal(row.receipt, null);
  return String(row.receipt);
}

test("N independent scopes have one original and one review per changed digest", async (t) => {
  const { owner, api } = await ledger(t);
  await accept(api, "accepted", base);
  await accept(api, "duplicate", base);
  for (const digest of ["b", "b", "c"])
    await accept(api, "review", base.with(3, digest.repeat(64)));
  await accept(api, "accepted", base.with(0, "media"));
  await accept(api, "accepted", base.with(1, "other"));
  await accept(api, "accepted", base.with(2, "different"));
  const counts = await owner.query(
    "select state,count(*)::int as n from app.provider_inbox group by state order by state",
  );
  assert.deepEqual(counts.rows, [
    { state: "accepted", n: 4 },
    { state: "review", n: 2 },
  ]);
  const original = await owner.query(
    `select payload,digest,received_at<=now() as received from app.provider_inbox
 where channel=$1 and merchant=$2 and event_id=$3 and state='accepted'`,
    base.slice(0, 3),
  );
  assert.deepEqual(original.rows, [
    { payload: { kind: base[4], ref: base[5] }, digest: base[3], received: true },
  ]);
});

test("N malformed identifiers and unverified facts cannot enter storage", async (t) => {
  const { owner, api } = await ledger(t);
  for (let index = 0; index < base.length; index++) {
    for (const bad of ["", "x".repeat(129), "https://example.invalid/private", null]) {
      /** @type {(string|null)[]} */
      const values = [...base];
      values[index] = bad;
      await assert.rejects(api.query(record, values), { code: "22023" });
    }
  }
  for (const digest of ["a".repeat(63), "A".repeat(64), "b".repeat(65)]) {
    await assert.rejects(api.query(record, base.with(3, digest)), { code: "22023" });
  }
  assert.equal((await owner.query(all)).rowCount, 0);
});

test("N direct access is closed on upgrade and rollback preserves older evidence", async (t) => {
  const { owner, api, migrate } = await ledger(t, true);
  const old =
    "select id,channel,merchant,event_id,digest,state,payload,received_at from app.provider_inbox where event_id='old'";
  const before = await owner.query(old);
  assert.equal(before.rowCount, 1);
  assert.equal((await api.query(all)).rowCount, 0);
  assert.equal((await api.query(pending, scope)).rowCount, 0);
  await accept(api, "duplicate", base.with(2, "old").with(3, "c".repeat(64)));
  assert.equal((await api.query("delete from app.provider_inbox")).rowCount, 0);
  await assert.rejects(
    api.query(`insert into app.provider_inbox values
 (gen_random_uuid(),'probe','market','other',repeat('c',64),'accepted','{}',now())`),
    { code: "42501" },
  );
  await assert.doesNotReject(migrate(".down"));
  assert.deepEqual((await api.query(old)).rows, before.rows);
  await assert.rejects(api.query(pending, scope), { code: "42883" });
  await migrate();
  assert.deepEqual((await owner.query(old)).rows, before.rows);
  const direct = await owner.query(
    "select 1 from pg_class where oid='app.provider_inbox'::regclass and relrowsecurity and relforcerowsecurity",
  );
  assert.equal(direct.rowCount, 1);
});

test("N an empty fresh install reverses but populated or pending data cannot be lost", async (t) => {
  const { owner, api, migrate } = await ledger(t);
  await migrate(".down");
  assert.deepEqual((await owner.query("select to_regclass('app.provider_inbox') as name")).rows, [
    { name: null },
  ]);
  await migrate();
  const id = await accept(api, "accepted", base);
  await assert.rejects(migrate(".down"), { code: "55000" });
  await api.query(finish, [id, ...scope]);
  await assert.rejects(migrate(".down"), { code: "55000" });
  assert.equal((await owner.query(all)).rowCount, 1);
});

test("N only new pending events can be claimed once in their own scope", async (t) => {
  const { owner, api, migrate } = await ledger(t, true);
  const id = await accept(api, "accepted", base);
  await assert.rejects(migrate(".down"), { code: "55000" });
  const holder = await api.connect();
  try {
    await holder.query("begin");
    const take = await holder.query(pending, scope);
    assert.deepEqual(take.rows, [
      { receipt: id, event_id: base[2], digest: base[3], kind: base[4], ref: base[5] },
    ]);
    const probe = { text: pending, values: scope, query_timeout: 1000 };
    const wait = api.query(probe);
    await assert.doesNotReject(wait);
    assert.equal((await wait).rowCount, 0);
    await holder.query("commit");
  } finally {
    holder.release(true);
  }
  for (const other of [
    ["video", "market"],
    ["probe", "another"],
  ]) {
    assert.equal((await api.query(pending, other)).rowCount, 0);
    assert.deepEqual((await api.query(finish, [id, ...other])).rows, [{ done: false }]);
  }
  assert.deepEqual((await api.query(finish, [id, ...scope])).rows, [{ done: true }]);
  assert.deepEqual((await api.query(finish, [id, ...scope])).rows, [{ done: false }]);
  assert.equal((await api.query(pending, scope)).rowCount, 0);
  await accept(api, "duplicate", base);
  await accept(api, "review", base.with(3, "f".repeat(64)));
  await migrate(".down");
  await migrate();
  assert.equal((await api.query(pending, scope)).rowCount, 0);
  assert.equal((await owner.query(all)).rowCount, 3);
});

test("N only the API can call scoped event functions with a fixed search path", async (t) => {
  const { owner, api } = await ledger(t);
  const routines = await owner.query(`select p.proname from pg_proc p
 where p.pronamespace='app'::regnamespace and p.prosecdef and p.proconfig=array['search_path=pg_catalog']
 and has_function_privilege('app_user',p.oid,'execute')
 and not has_function_privilege('app_guest',p.oid,'execute')
 and not has_function_privilege('app_worker',p.oid,'execute') order by p.proname`);
  assert.deepEqual(
    routines.rows,
    ["finish_delivery", "pending_delivery", "record_delivery"].map((proname) => ({ proname })),
  );
  const boundary =
    await owner.query(`select 1 from pg_policies where schemaname='app' and tablename='provider_inbox'
 and permissive='RESTRICTIVE' and 'app_worker'=any(roles) and 'app_user'=any(roles)`);
  assert.equal(boundary.rowCount, 1);
  const table = await owner.query(`select 1 from pg_class where oid='app.provider_inbox'::regclass
 and relrowsecurity and relforcerowsecurity and to_regclass('app.event_pending') is not null`);
  assert.equal(table.rowCount, 1);
  await assert.rejects(api.query(all), { code: "42501" });
});

test("N a failed event rotates behind the next pending event", async (t) => {
  const { api } = await ledger(t);
  const one = await accept(api, "accepted", base);
  const two = await accept(api, "accepted", base.with(2, "event-2"));
  for (const id of [one, two, one]) {
    const r = await api.query(pending, scope);
    assert.deepEqual(
      r.rows.map((/** @type {{receipt:string}} */ item) => item.receipt),
      [id],
    );
  }
});

test("N a missing identity index cannot authorize duplicate writes", async (t) => {
  const { owner, api } = await ledger(t, true);
  await owner.query("drop index app.old_intake");
  await assert.rejects(api.query(record, base), { code: "42P10" });
  assert.equal((await owner.query(all)).rowCount, 1);
});

test("N suppressed review evidence cannot receive a confirmation", async (t) => {
  const { owner, api } = await ledger(t);
  await accept(api, "accepted", base);
  await owner.query(`create function app.ignore_review() returns trigger language plpgsql as $$
  begin return null; end $$;
  create trigger ignore_review before insert on app.provider_inbox
  for each row when (new.state='review') execute function app.ignore_review()`);
  await assert.rejects(api.query(record, base.with(3, "b".repeat(64))), { code: "P0002" });
  assert.equal((await owner.query(all)).rowCount, 1);
});

test("N recovery requires exactly two string facts", async (t) => {
  const { owner, api } = await ledger(t);
  await accept(api, "accepted", base);
  for (const value of [
    {},
    { kind: "ok", ref: 41 },
    { kind: null, ref: "opaque" },
    { kind: "ok", ref: "opaque", other: true },
    { kind: "ok", ref: "" },
  ]) {
    await assert.rejects(owner.query("update app.provider_inbox set payload=$1", [value]), {
      code: "23514",
      constraint: "event_pending_facts",
    });
  }
});
