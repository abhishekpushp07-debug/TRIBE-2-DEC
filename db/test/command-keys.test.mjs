// P004 A.B and A.F. Only synthetic account records and an inert prior table.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import pg from "pg";
import { emptyDb } from "../testdb.mjs";

const alice = "a" + randomUUID().slice(1);
const bob = randomUUID();
const grant = `
  grant select, insert, update, delete on app.idempotency_keys to app_user;
  create policy previous_access on app.idempotency_keys to app_user using (true) with check (true)`;
const previous = `
  create table app.idempotency_keys (
    id uuid primary key default gen_random_uuid(),
    actor_id uuid not null, operation text not null, key text not null,
    request_hash text not null, status text not null default 'pending',
    response_status integer, response_ref jsonb,
    created_at timestamptz not null default now(), expires_at timestamptz not null,
    unique (actor_id, operation, key)
  );
  create index previous_expiry on app.idempotency_keys(expires_at);
  alter table app.idempotency_keys enable row level security;
  alter table app.idempotency_keys force row level security;
  ${grant}`;
const insert = `insert into app.idempotency_keys
  (actor_id, operation, key, request_hash, expires_at)
  values ($1,$2,$3,$4,now()+$5::interval) returning status,response_ref,response_status`;
const finish = `update app.idempotency_keys set status='done',
  response_status=201, response_ref=jsonb_build_object('id',id)`;
const actorKeys = "select actor_id,operation,key,status from app.idempotency_keys order by key";
const denied = { code: "42501" };

/** @param {pg.Client} api @param {string} actor @param {string} [epoch] */
async function bind(api, actor, epoch = "1") {
  await api.query("begin");
  await api.query(
    "select set_config('try.actor_id',$1,true),set_config('try.session_epoch',$2,true)",
    [actor, epoch],
  );
}

/** @param {pg.Client} owner */
async function installer(owner) {
  const dir = join(import.meta.dirname, "../migrations");
  const files = await readdir(dir);
  /** @param {string} [suffix] */
  async function apply(suffix = "") {
    const file = "0011_command_keys" + suffix + ".sql";
    const sql = files.includes(file) ? await readFile(join(dir, file), "utf8") : "select 1";
    await owner.query("begin");
    try {
      await owner.query(sql);
      await owner.query("commit");
    } catch (error) {
      await owner.query("rollback");
      throw error;
    }
  }
  return apply;
}

/** @param {import("node:test").TestContext} t @param {boolean} [upgrade] */
async function fixture(t, upgrade = false) {
  const { urls, drop } = await emptyDb("keys");
  const api = new pg.Client({ connectionString: urls.app_user });
  const owner = new pg.Client({ connectionString: urls.migrator });
  t.after(async () => {
    await Promise.allSettled([owner.end(), api.end()]);
    await drop();
  });
  await Promise.all([owner.connect(), api.connect()]);
  await owner.query(`create schema app;
    grant usage on schema app to app_user;
    create table app.session_epochs(actor_id uuid primary key,epoch bigint not null);
    grant select on app.session_epochs to app_user`);
  await owner.query("insert into app.session_epochs values ($1,1),($2,2)", [alice, bob]);
  const apply = await installer(owner);
  /** @param {Partial<Record<"actor"|"operation"|"key"|"digest"|"ttl",string>>} [input] */
  function reserve(input = {}) {
    const {
      actor = alice,
      operation = "draft.put",
      key = "example-key",
      digest = "a".repeat(64),
      ttl = "1 hour",
    } = input;
    return api.query(insert, [actor, operation, key, digest, ttl]);
  }
  if (upgrade) {
    await owner.query(previous);
    await reserve();
  }
  async function relation() {
    /** @type {readonly unknown[]} */
    const rows = (await owner.query("select to_regclass('app.idempotency_keys')::oid as id")).rows;
    return rows;
  }
  const before = await relation();
  await assert.doesNotReject(apply());
  assert.notDeepEqual(await relation(), [{ id: null }], "command storage must exist");
  return { owner, api, apply, reserve, relation, before };
}

test("B fresh key storage enforces scope and permits independent accounts and operations", async (t) => {
  const { api, owner, reserve } = await fixture(t);
  assert.deepEqual(
    (
      await owner.query(`select relrowsecurity as enabled,relforcerowsecurity as forced
    from pg_class where oid='app.idempotency_keys'::regclass`)
    ).rows,
    [{ enabled: true, forced: true }],
  );
  const indexes = await owner.query(`select indkey::text as keys,indisunique as own from pg_index
    where indrelid='app.idempotency_keys'::regclass and indisvalid and indpred is null order by keys`);
  assert.deepEqual(indexes.rows, [
    { keys: "1", own: true },
    { keys: "10", own: false },
    { keys: "2 3 4", own: true },
  ]);
  await bind(api, alice);
  const pending = reserve();
  await assert.doesNotReject(pending);
  assert.deepEqual((await pending).rows, [
    { status: "pending", response_ref: null, response_status: null },
  ]);
  await reserve({ operation: "draft.post" });
  await api.query("commit");
  await bind(api, bob, "2");
  await reserve({ actor: bob });
  assert.equal((await api.query(actorKeys)).rowCount, 1);
  await api.query("commit");
  await bind(api, alice);
  assert.equal((await api.query(actorKeys)).rowCount, 2);
  await assert.rejects(reserve(), { code: "23505" });
});

test("B invalid key fields and unverified outcomes cannot open a receipt", async (t) => {
  const { api, reserve } = await fixture(t);
  const checks = [
    () => reserve({ operation: "" }),
    () => reserve({ key: "" }),
    () => reserve({ digest: "Z".repeat(64) }),
    () => reserve({ digest: "a".repeat(63) }),
    () =>
      api.query(
        `insert into app.idempotency_keys
      (actor_id,operation,key,request_hash,expires_at,response_status)
      values ($1,'op','example-key',repeat('a',64),now(),201)`,
        [alice],
      ),
  ];
  await bind(api, alice);
  await Promise.all(
    checks.map((action, i) =>
      t.test("invalid field " + String(i), async () => {
        await api.query("savepoint invalid");
        await assert.rejects(action(), { code: "23514" });
        await api.query("rollback to invalid");
      }),
    ),
  );
});

const bindings = [
  [alice, "2"],
  [alice, "01"],
  [alice.toUpperCase(), "1"],
  ["bad", "1"],
  [randomUUID(), "1"],
  ["", ""],
];

test("F current actor and epoch are mandatory despite broad historical grants", async (t) => {
  const { api, reserve } = await fixture(t, true);
  assert.equal((await api.query(actorKeys)).rowCount, 0);
  await bind(api, bob, "2");
  assert.equal((await api.query(actorKeys)).rowCount, 0);
  assert.equal((await api.query(finish)).rowCount, 0);
  assert.equal((await api.query("delete from app.idempotency_keys")).rowCount, 0);
  await assert.rejects(reserve({ operation: "new" }), denied);
  await api.query("rollback");
  await Promise.all(
    bindings.map(([actor, epoch], i) =>
      t.test("unverified identity " + String(i), async () => {
        await bind(api, actor ?? "", epoch);
        try {
          assert.equal((await api.query(actorKeys)).rowCount, 0);
          await assert.rejects(reserve({ operation: "new" }), denied);
        } finally {
          await api.query("rollback");
        }
      }),
    ),
  );
  await bind(api, alice);
  assert.equal((await api.query(actorKeys)).rowCount, 1);
  await assert.rejects(
    api.query(
      `insert into app.idempotency_keys
    (actor_id,operation,key,request_hash,expires_at,status,response_status,response_ref)
    values ($1,'op','example-key',repeat('a',64),now(),'done',201,'{}')`,
      [alice],
    ),
    denied,
  );
});

test("B only a pending key can be completed and only expired keys removed", async (t) => {
  const { api, reserve } = await fixture(t, true);
  await bind(api, alice);
  await reserve({ key: "expired-key", ttl: "-1 hour" });
  assert.deepEqual((await api.query("delete from app.idempotency_keys returning key")).rows, [
    { key: "expired-key" },
  ]);
  await api.query("savepoint start");
  await assert.rejects(api.query(finish + ", request_hash=repeat('c',64)"), denied);
  await api.query("rollback to start");
  await assert.rejects(api.query(finish + ", expires_at=now()"), denied);
  await api.query("rollback to start");
  assert.equal((await api.query(finish)).rowCount, 1);
  assert.equal((await api.query(finish.replace("201", "202"))).rowCount, 0);
  assert.deepEqual(
    (await api.query("select status,response_status from app.idempotency_keys")).rows,
    [{ status: "done", response_status: 201 }],
  );
});

test("B rollback refuses populated fresh storage and removes an empty installation", async (t) => {
  const { api, apply, relation, reserve } = await fixture(t);
  await apply(".down");
  assert.deepEqual(await relation(), [{ id: null }]);
  await apply();
  await bind(api, alice);
  await reserve();
  await api.query("commit");
  await assert.rejects(apply(".down"), { code: "55000", message: "command receipts remain" });
  await bind(api, alice);
  assert.equal((await api.query(actorKeys)).rowCount, 1);
});

test("B an upgrade and its reversal retain the same populated relation", async (t) => {
  const { api, owner, before, apply, relation } = await fixture(t, true);
  assert.deepEqual(await relation(), before);
  assert.equal((await api.query(actorKeys)).rowCount, 0);
  await apply(".down");
  assert.deepEqual(await relation(), before);
  assert.deepEqual((await api.query(actorKeys)).rows, [
    { actor_id: alice, operation: "draft.put", key: "example-key", status: "pending" },
  ]);
  assert.deepEqual(
    (
      await owner.query(
        "select polname from pg_policy where polrelid='app.idempotency_keys'::regclass",
      )
    ).rows,
    [{ polname: "previous_access" }],
  );
  await apply();
  await bind(api, alice);
  assert.equal((await api.query(actorKeys)).rowCount, 1);
});
