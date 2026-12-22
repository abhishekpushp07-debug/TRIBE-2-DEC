// P004 A.C. Use only the new receipt schema and synthetic account epochs.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import pg from "pg";
import { emptyDb } from "../testdb.mjs";

const ledger = "app.idempotency_keys";
const directory = join(import.meta.dirname, "../migrations");
const remove = "delete from app.idempotency_keys returning key";
const alice = randomUUID();
const bob = randomUUID();

/** @param {import("node:test").TestContext} t */
async function fixture(t) {
  const db = await emptyDb("expiry");
  const owner = new pg.Client({ connectionString: db.urls.migrator });
  const api = new pg.Client({ connectionString: db.urls.app_user });
  t.after(async () => {
    await Promise.allSettled([api.end(), owner.end()]);
    await db.drop();
  });
  await Promise.all([owner.connect(), api.connect()]);
  await owner.query(`create schema app;
    grant usage on schema app to app_user;
    create table app.session_epochs(actor_id uuid primary key,epoch bigint);
    grant select on app.session_epochs to app_user`);
  await owner.query("insert into app.session_epochs values ($1,2),($2,1)", [alice, bob]);
  await owner.query(await readFile(join(directory, "0011_command_keys.sql"), "utf8"));
  /** @param {string} [prefix] @param {string} [direction] */
  async function migrate(prefix = "", direction = "") {
    const name = "0013_command_expiry" + direction + ".sql";
    assert.ok((await readdir(directory)).includes(name), name);
    return owner.query(prefix + "; " + (await readFile(join(directory, name), "utf8")));
  }
  /** @param {string} actor @param {string} epoch */
  async function bind(actor, epoch) {
    await api.query("begin");
    await api.query(
      "select set_config('try.actor_id',$1,true),set_config('try.session_epoch',$2,true)",
      [actor, epoch],
    );
  }
  return { owner, api, bind, migrate };
}

test("C expiry removes only the current actor’s expired keys after upgrade", async (t) => {
  const { owner, api, bind, migrate } = await fixture(t);
  const seed = `insert into app.idempotency_keys (actor_id, operation, key, request_hash, expires_at)
    values ($1,'put','old',repeat('a',64),now()-interval '1 day'),
           ($1,'put','live',repeat('a',64),now()+interval '1 day')`;
  await bind(alice, "2");
  await api.query(seed, [alice]);
  await api.query("commit");
  await bind(bob, "1");
  await api.query(seed, [bob]);
  await api.query("commit");
  await owner.query(`revoke delete on ${ledger} from app_user;
    drop policy command_access on ${ledger};
    create policy read_keys on ${ledger} for select to app_user using (true)`);
  await assert.rejects(api.query(remove), { code: "42501" });
  await assert.doesNotReject(migrate());
  const acl = await owner.query(`select
    has_table_privilege('app_user','app.idempotency_keys','DELETE') as granted,
    has_table_privilege('app_user','app.idempotency_keys','TRUNCATE') as truncate`);
  assert.deepEqual(acl.rows, [{ granted: true, truncate: false }]);
  assert.equal((await api.query(remove)).rowCount, 0);
  await bind(alice, "1");
  assert.equal((await api.query(remove)).rowCount, 0);
  await api.query("rollback");
  await bind(alice, "2");
  assert.deepEqual((await api.query(remove)).rows, [{ key: "old" }]);
  await api.query("commit");
  await bind(bob, "1");
  assert.deepEqual((await api.query(remove)).rows, [{ key: "old" }]);
  await api.query("rollback");
  await assert.doesNotReject(migrate("", ".down"));
  await assert.rejects(api.query(remove), { code: "42501" });
  await assert.doesNotReject(api.query("select key from app.idempotency_keys"));
  await assert.doesNotReject(migrate());
});

test("C expiry preserves an existing delete grant across rollback", async (t) => {
  const { api, migrate } = await fixture(t);
  await assert.doesNotReject(migrate());
  await assert.doesNotReject(migrate("", ".down"));
  await assert.doesNotReject(api.query(remove));
});

test("C expiry refuses missing or misdirected row protections", async (t) => {
  const { owner, migrate } = await fixture(t);
  await owner.query(`revoke delete on ${ledger} from app_user`);
  /** @param {string} change */
  const refuse = (change) => assert.rejects(migrate(change), { code: "55000" });
  await refuse(`alter table ${ledger} disable row level security`);
  await refuse(`alter table ${ledger} no force row level security`);
  await refuse(`drop policy command_actor on ${ledger}`);
  await refuse(`drop policy command_expired on ${ledger}`);
  await refuse(`alter policy command_actor on ${ledger} to owner_migrator`);
  await refuse(`drop policy command_expired on ${ledger};
    create policy command_expired on ${ledger} for delete to app_user using (expires_at <= now())`);
  await refuse(`drop policy command_actor on ${ledger};
    create policy command_actor on ${ledger} as restrictive for select to app_user using (actor_id is not null)`);
  await refuse(`alter policy command_actor on ${ledger} using (true)`);
  await refuse(`create policy command_expiry_grant on ${ledger} for select using (true)`);
});
