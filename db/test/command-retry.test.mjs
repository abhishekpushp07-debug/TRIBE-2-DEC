// P004 C/D/E. Private databases, two single-connection pools and a lock observer.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import pg from "pg";
import { fingerprint } from "../../apps/api/dist/src/receipts/fingerprint.js";
import { runLocal as run } from "../../apps/api/dist/src/receipts/api.js";
import { resolveContext, withActor } from "../../apps/api/dist/src/db.js";
import { cloneDb, ensureTemplate } from "../testdb.mjs";

/** @param {pg.QueryResult} result */
function identityField(result) {
  /** @type {unknown} */
  const row = result.rows[0];
  assert.ok(row !== null && typeof row === "object" && "id" in row);
  assert.equal(typeof row.id, "string");
  return String(row.id);
}
await ensureTemplate();
const db = await cloneDb("retry");
const pool = () => new pg.Pool({ connectionString: db.urls.app_user, max: 1 });
const first = pool();
const peer = pool();
const observer = pool();
const owner = new pg.Client({ connectionString: db.urls.migrator });
const draft = { body: { b: 2, a: 1 }, operation: "draft.put", ttlSeconds: 3600 };
const request = () => ({ ...draft, key: "k_" + randomUUID() });

before(async () => {
  await owner.connect();
  await owner.query(`create table app.synthetic_writes(
    id uuid primary key default gen_random_uuid(), scope text not null);
    grant select, insert on app.synthetic_writes to app_user`);
});
after(async () => {
  await Promise.allSettled([first.end(), peer.end(), observer.end(), owner.end()]);
  await db.drop();
});

async function account() {
  const sql =
    "select account_id as id from app.sign_in('https://issuer.test',$1,null,$2,false,3600)";
  const result = await first.query(sql, [randomUUID(), randomBytes(32)]);
  const actorId = identityField(result);
  return resolveContext({ actorId, sessionEpoch: 1 });
}

/** @param {string} key */
function action(key) {
  /** @param {pg.PoolClient} c */
  async function effect(c) {
    const output = await c.query(
      "insert into app.synthetic_writes(scope) values($1) returning id",
      [key],
    );
    return { status: 201, ref: { id: identityField(output) } };
  }
  /** @param {pg.PoolClient} c @param {{id?:string}} ref */
  async function render(c, ref) {
    const out = await c.query("select id from app.synthetic_writes where id=$1", [ref.id]);
    return identityField(out);
  }
  return { effect, render };
}
/** @param {string} key */
async function count(key) {
  return (await observer.query("select 1 from app.synthetic_writes where scope=$1", [key]))
    .rowCount;
}

test("C replay renders the same resource under current access", async () => {
  const actor = await account();
  const req = request();
  const write = action(req.key);
  const initial = await run({ pool: first, actor, withActor }, req, write);
  assert.equal(initial.status, 201);
  const ttl = await withActor(first, actor, (c) =>
    c.query(
      `select 1 from app.idempotency_keys
    where key=$1 and expires_at-created_at=interval '24 hours'`,
      [req.key],
    ),
  );
  assert.equal(ttl.rowCount, 1);
  assert.equal(initial.replayed, false);
  assert.ok(typeof initial.body === "string");
  assert.match(initial.body, /^[0-9a-f-]{36}$/);
  const same = { ...req, body: { a: 1, b: 2 } };
  const replay = await run({ pool: first, actor, withActor }, same, {
    ...write,
    render: async (c, ref) => "fresh-" + (await write.render(c, ref)),
  });
  assert.deepEqual(replay, { status: 201, body: "fresh-" + initial.body, replayed: true });
  const denied = { ...write, render: () => Promise.reject(new Error("access denied")) };
  await assert.rejects(run({ pool: first, actor, withActor }, req, denied), /access denied/);
  assert.equal(await count(req.key), 1);
});

test("C failed render and lost finalization leave no effect or key", async () => {
  const actor = await account();
  const req = request();
  const write = action(req.key);
  const denied = { ...write, render: () => Promise.reject(new Error("refused")) };
  await assert.rejects(run({ pool: first, actor, withActor }, req, denied), /refused/);
  assert.equal(await count(req.key), 0);
  const losing = {
    ...write,
    effect: async (/** @type {pg.PoolClient} */ c) => {
      const result = await write.effect(c);
      await c.query("select set_config('try.session_epoch','2',true)");
      return result;
    },
  };
  await assert.rejects(run({ pool: first, actor, withActor }, req, losing), /receipt/i);
  assert.equal(await count(req.key), 0);
  assert.equal((await run({ pool: first, actor, withActor }, req, write)).replayed, false);
  assert.equal(await count(req.key), 1);
});

test("D conflicting requests and invalid keys cannot run the effect", async () => {
  const actor = await account();
  const req = request();
  const write = action(req.key);
  for (const key of ["", "ABC_123", "a".repeat(129), "abc.defg", "bad key!"]) {
    const pending = run({ pool: first, actor, withActor }, { ...req, key }, write);
    await assert.doesNotReject(pending);
    const rejected = await pending;
    assert.equal(rejected.status, 400);
    if (!key) assert.deepEqual(rejected.body, { code: "IDEMPOTENCY_KEY_REQUIRED" });
  }
  await run({ pool: first, actor, withActor }, req, write);
  const other = await run(
    { pool: first, actor, withActor },
    { ...req, body: { a: 1, b: 3 } },
    write,
  );
  assert.deepEqual(other, { status: 409, body: { code: "IDEMPOTENCY_CONFLICT" }, replayed: false });
  assert.equal(await count(req.key), 1);
});

test("D current account and operation own the outcome", async () => {
  const actor = await account();
  const req = request();
  const write = action(req.key);
  const one = await run({ pool: first, actor, withActor }, req, write);
  const two = await run({ pool: first, actor: await account(), withActor }, req, write);
  const three = await run(
    { pool: first, actor, withActor },
    { ...req, operation: "draft.copy" },
    write,
  );
  assert.notEqual(one.body, two.body);
  assert.notEqual(one.body, three.body);
  const stale = resolveContext({ ...actor, sessionEpoch: 2 });
  await assert.rejects(run({ pool: first, actor: stale, withActor }, req, write), {
    name: "Refused",
    code: "SESSION_EXPIRED",
  });
  assert.equal(await count(req.key), 3);
});

test("D pending waits and expired keys can be reused immediately", async () => {
  const actor = await account();
  for (const ttl of [60, -1]) {
    const req = request(),
      write = action(req.key);
    await withActor(first, actor, (c) =>
      c.query(
        `insert into app.idempotency_keys
     (actor_id,operation,key,request_hash,expires_at)
     values ($1,$2,$3,$4,now()+make_interval(secs=>$5))`,
        [actor.actorId, req.operation, req.key, fingerprint(req.body), ttl],
      ),
    );
    const reply = await run({ pool: first, actor, withActor }, req, write);
    assert.equal(reply.status, ttl > 0 ? 202 : 201);
    if (ttl > 0) assert.deepEqual(reply.body, { pending: true });
    assert.equal(await count(req.key), ttl > 0 ? 0 : 1);
  }
});

/**
 * Return only when PostgreSQL reports the leader blocking the follower.
 * @param {import("pg").Pool} monitor Independent autocommit connection.
 * @param {number} leaderPid
 * @param {number} followerPid
 */
async function waitForBlock(monitor, leaderPid, followerPid) {
  const deadline = performance.now() + 5000;
  for (;;) {
    const remaining = Math.ceil(deadline - performance.now());
    assert.ok(remaining > 0, "the follower never waited on the leader");
    const probe = {
      text: "select 1 where $2::int = any(pg_blocking_pids($1::int))",
      values: [followerPid, leaderPid],
      query_timeout: remaining,
    };
    if ((await monitor.query(probe)).rowCount === 1) return;
  }
}

/** @param {pg.PoolClient} c */
async function identity(c) {
  const { rows } = await c.query("select pg_backend_pid() pid,pg_current_xact_id() tx");
  /** @type {unknown} */
  const info = rows[0];
  assert.ok(typeof info === "object" && info !== null);
  assert.ok("pid" in info && "tx" in info);
  return { pid: Number(info.pid), tx: String(info.tx) };
}

/** @param {boolean} abort */
async function overlap(abort) {
  const actor = await account();
  const req = request();
  const write = action(req.key);
  const followerPid = Number(
    identityField(await peer.query("select pg_backend_pid()::text as id")),
  );
  const tx = { leader: "", follower: "" };
  /** @param {pg.PoolClient} c @param {{id?:string}} ref */
  async function render(c, ref) {
    const id = await identity(c);
    assert.equal(id.pid, followerPid);
    tx.follower = id.tx;
    return write.render(c, ref);
  }
  /** @type {Promise<PromiseSettledResult<Awaited<ReturnType<typeof run>>>[]> | undefined} */
  let waiting;
  /** @param {pg.PoolClient} c */
  async function effect(c) {
    const id = await identity(c);
    tx.leader = id.tx;
    const outcome = await write.effect(c);
    waiting = Promise.allSettled([
      run({ pool: peer, actor, withActor }, req, { ...write, render }),
    ]);
    await waitForBlock(observer, id.pid, followerPid);
    if (abort) throw new Error("leader aborted");
    return outcome;
  }
  const outcome = run({ pool: first, actor, withActor }, req, { ...write, effect });
  if (abort) await assert.rejects(outcome, /leader aborted/);
  const initial = abort ? null : await outcome;
  assert.ok(waiting);
  const [second] = await waiting;
  assert.ok(second?.status === "fulfilled");
  assert.equal(second.value.status, 201);
  assert.equal(second.value.replayed, !abort);
  if (initial) assert.equal(initial.body, second.value.body);
  assert.notEqual(tx.leader, tx.follower);
  assert.equal(await count(req.key), 1);
  console.log({ ...tx, abort, blocked: true, replayed: second.value.replayed });
}
test("E overlapping requests commit one effect and replay it", () => overlap(false));
test("E a waiting request executes after the leader rolls back", () => overlap(true));

test("C old noncanonical references are never passed to a renderer", async () => {
  const actor = await account();
  const req = request();
  // Only this throwaway database. Emulate a pre-0012 write with extra metadata.
  await owner.query("alter table app.idempotency_keys drop constraint command_reference");
  await withActor(first, actor, async (c) => {
    await c.query(
      `insert into app.idempotency_keys
    (actor_id,operation,key,request_hash,expires_at)
    values ($1,$2,$3,$4,now()+interval '1 hour')`,
      [actor.actorId, req.operation, req.key, fingerprint(req.body)],
    );
    await c.query(
      `update app.idempotency_keys set status='done',response_status=200,
      response_ref=jsonb_build_object('id',id,'extra',true) where key=$1`,
      [req.key],
    );
  });
  const write = { ...action(req.key), render: () => Promise.reject(new Error("exposed old data")) };
  await assert.rejects(
    run({ pool: first, actor, withActor }, req, write),
    /Invalid receipt reference/,
  );
  assert.equal(await count(req.key), 0);
});
