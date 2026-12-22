// P003 H–K, F, R, T (REQ-1206..1212, 1218; Q-1201): row isolation through the real adapter on a pool of ONE connection,
// as app_user, on a disposable clone. ISOLATION_DB=<name> runs it against an existing database (restore smoke, V).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import * as adapter from "../src/db";
import { explainAnalyze } from "./explain/api";
import { ContextRefused, NetworkInTransaction, outbound, resolveContext, withActor, withoutActor } from "../src/db";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const testdb = require("../../../../db/testdb.mjs");
let pool: Pool; let owner: Pool; let drop: () => Promise<void> = async () => {};
const A = randomUUID(), B = randomUUID();
const ctxA = () => resolveContext({ actorId: A, sessionEpoch: 1 });
const ctxB = () => resolveContext({ actorId: B, sessionEpoch: 1 });
const notes = async (c: PoolClient) => (await c.query("select id, owner_id from _spine_probe.notes")).rows as { id: string; owner_id: string }[];
let noteB = "";

/** What sign-in does for a new account: its first epoch, which the adapter checks when it binds the caller. */
async function firstEpoch(id: string) {
  await owner.query("begin"); await owner.query("select set_config('try.auth_op','sign_in',true)");
  await owner.query("insert into app.session_epochs (actor_id, epoch) values ($1, 1) on conflict do nothing", [id]); await owner.query("commit");
}
/** The same binding without the adapter, so the row policies stand alone. */
async function byHand(id: string, epoch: number, work: (c: PoolClient) => Promise<void>) {
  const c = await pool.connect();
  try { await c.query("begin"); await c.query("select set_config('try.actor_id',$1,true), set_config('try.session_epoch',$2,true)", [id, String(epoch)]); await work(c); }
  finally { await c.query("rollback"); c.release(); }
}

before(async () => {
  let name = process.env.ISOLATION_DB;
  if (!name) { await testdb.ensureTemplate(); const d = await testdb.cloneDb("iso"); name = d.name; drop = d.drop; }
  pool = new Pool({ connectionString: testdb.urls(name).app_user, max: 1 });
  // Seeding binds the context by hand (not through the adapter under test), so the tests below fail on the adapter alone.
  owner = new Pool({ connectionString: testdb.urls(name).migrator, max: 1 });
  const c = await pool.connect();
  for (const id of [A, B]) {
    await firstEpoch(id);
    await c.query("begin"); await c.query("select set_config('try.actor_id',$1,true), set_config('try.session_epoch','1',true)", [id]);
    await c.query("insert into _spine_probe.accounts(id) values ($1)", [id]);
    const r = await c.query("insert into _spine_probe.notes(owner_id, body) values ($1, 'private') returning id", [id]);
    if (id === B) noteB = r.rows[0].id;
    await c.query("commit");
  }
  c.release();
});
after(async () => { await pool.end(); await owner.end(); await drop(); });

test("H pool of one: 1000 alternations of A and B over commit, rollback and exception never show a foreign row; context-free sees 0", async () => {
  let foreign = 0, own = 0, contextFree = 0; const pids = new Set<number>(); let mine = 0;
  for (let i = 0; i < 1000; i++) {
    const [me, ctx] = i % 2 ? [B, ctxB] : [A, ctxA];
    const mode = ["commit", "rollback", "exception"][i % 3];
    try {
      await withActor(pool, ctx(), async (c) => {
        pids.add((await c.query("select pg_backend_pid() p")).rows[0].p);
        const rows = await notes(c);
        foreign += rows.filter((r) => r.owner_id !== me).length; own += rows.length; if (rows.length) mine++;
        await c.query("insert into _spine_probe.notes(owner_id, body) values ($1, 'x')", [me]);
        if (mode === "rollback") throw Object.assign(new Error("planned rollback"), { planned: true });
        if (mode === "exception") await c.query("select 1/0");
      });
    } catch (e) { if (!(e as { planned?: boolean }).planned && !/division by zero/.test(String(e))) throw e; }
    if (i % 10 === 9) await withoutActor(pool, async (c) => { contextFree += (await notes(c)).length + (await c.query("select 1 from _spine_probe.accounts")).rowCount!; });
  }
  console.log(JSON.stringify({ evidence: "H", alternations: 1000, foreign_rows: foreign, own_rows_seen: own, context_free_rows: contextFree, backend_pids: [...pids] }));
  assert.equal(mine, 1000, "every request saw its own rows (positive control)");
  assert.equal(foreign, 0); assert.equal(contextFree, 0); assert.equal(pids.size, 1, "one connection reused throughout");
});

test("E context is transaction-local: after COMMIT the same connection carries no actor", async () => {
  await withActor(pool, ctxA(), async (c) => assert.ok((await notes(c)).length > 0));
  await withoutActor(pool, async (c) => {
    const r = (await c.query("select coalesce(current_setting('try.actor_id', true), '') a, coalesce(current_setting('try.session_epoch', true), '') e")).rows[0];
    assert.deepEqual(r, { a: "", e: "" });
  });
});

test("I forged actor: zero rows, failed writes, and no hint whether the target row exists", async () => {
  await withActor(pool, ctxB(), async (c) => assert.ok((await notes(c)).some((r) => r.id === noteB), "positive control"));
  const forged = resolveContext({ actorId: randomUUID(), sessionEpoch: 1 });
  await assert.rejects(withActor(pool, forged, async () => 1), { code: "SESSION_EXPIRED" });
  await byHand(forged.actorId, 1, async (c) => {
    assert.equal((await notes(c)).length, 0);
    const real = await c.query("update _spine_probe.notes set body='x' where id=$1", [noteB]);
    const fake = await c.query("update _spine_probe.notes set body='x' where id=$1", [randomUUID()]);
    assert.equal(real.rowCount, 0); assert.equal(fake.rowCount, 0, "same answer for an existing and a missing row");
    assert.equal((await c.query("delete from _spine_probe.notes where id=$1", [noteB])).rowCount, 0);
    await assert.rejects(c.query("insert into _spine_probe.notes(owner_id, body) values ($1, 'x')", [forged.actorId]), /row-level security/);
  });
});

test("J expired session epoch: once the account's epoch moves on, the old epoch is told to renew and reads nothing", async () => {
  const C = randomUUID();
  await firstEpoch(C);
  const [old, now] = [1, 2].map((sessionEpoch) => resolveContext({ actorId: C, sessionEpoch }));
  await withActor(pool, old!, async (c) => { await c.query("insert into _spine_probe.accounts(id) values ($1)", [C]); await c.query("insert into _spine_probe.notes(owner_id, body) values ($1, 'c')", [C]); });
  await withActor(pool, old!, async (c) => { assert.equal((await notes(c)).length, 1, "positive control"); // No WHERE on purpose: with a WHERE, PostgreSQL also checks the NEW row against the SELECT policy.
    await c.query("update _spine_probe.accounts set session_epoch = 2");
    await c.query("select app.logout_everywhere($1)", [C]); });
  let ran = 0;
  await assert.rejects(withActor(pool, old!, async () => { ran++; }), { name: "Refused", code: "SESSION_EXPIRED", extra: {} });
  assert.equal(ran, 0, "the callback never sees an empty account");
  await byHand(C, 1, async (c) => { assert.equal((await notes(c)).length, 0); assert.equal((await c.query("select 1 from _spine_probe.accounts")).rowCount, 0); });
  await withActor(pool, now!, async (c) => assert.equal((await notes(c)).length, 1));
});

test("J an epoch that moves under a running call: the call says renew and keeps nothing, whatever it saw", async () => {
  const insert = "insert into app.draft_probes(account_id,title) values ($1,'synthetic')";
  const calls: [string, (c: PoolClient, id: string, move: () => Promise<void>) => Promise<unknown>][] = [
    ["an empty list", async (c, _id, move) => { await move(); return (await c.query("select id from app.accounts")).rows; }],
    ["a refused write", async (c, id, move) => { await move(); await c.query(insert, [id]); }],
    ["a row that is not found", async (c, _id, move) => { await move(); if ((await c.query("select id from app.accounts")).rowCount === 0) throw new Error("not found"); }],
    ["a write before it moved", async (c, id, move) => { await c.query(insert, [id]); await move(); }],
  ];
  for (const [name, work] of calls) {
    const ctx = await signedIn();
    const move = async () => {
      await owner.query("begin"); await owner.query("select set_config('try.actor_id',$1,true), set_config('try.session_epoch','1',true)", [ctx.actorId]);
      await owner.query("select app.logout_everywhere($1)", [ctx.actorId]); await owner.query("commit");
    };
    await assert.rejects(withActor(pool, ctx, (c) => work(c, ctx.actorId, move)), { name: "Refused", code: "SESSION_EXPIRED", extra: {} }, name);
    const next = resolveContext({ actorId: ctx.actorId, sessionEpoch: 2 });
    assert.equal((await withActor(pool, next, (c) => c.query("select 1 from app.draft_probes"))).rowCount, 0, name);
  }
});

test("K WITH CHECK: inserting or moving a row to another owner is refused", async () => {
  await withActor(pool, ctxA(), async (c) => assert.ok((await notes(c)).length > 0, "positive control"));
  await assert.rejects(withActor(pool, ctxA(), (c) => c.query("insert into _spine_probe.notes(owner_id, body) values ($1, 'for B')", [B])), /row-level security/);
  await assert.rejects(withActor(pool, ctxA(), (c) => c.query("update _spine_probe.notes set owner_id=$1 where owner_id=$2", [B, A])), /row-level security/);
  await withActor(pool, ctxB(), async (c) => assert.ok((await notes(c)).every((r) => r.owner_id === B)));
});

test("G malformed or empty context bound below the adapter still denies (zero rows, not an error)", async () => {
  const c = await pool.connect();
  try {
    for (const [a, e] of [["", ""], ["not-a-uuid", "1"], [A.toUpperCase() + "x", "1"], [A, "abc"], [A, "0"], [A, "-1"]]) {
      await c.query("begin"); await c.query("select set_config('try.actor_id',$1,true), set_config('try.session_epoch',$2,true)", [a, e]);
      assert.equal((await notes(c)).length, 0, `${a}/${e}`); await c.query("rollback");
    }
  } finally { c.release(); }
});

test("F only server-validated values bind identity: arbitrary strings and hand-made objects are refused before any SQL", async () => {
  let connects = 0; const spy = { connect: async () => { connects++; return pool.connect(); } } as unknown as Pool;
  for (const bad of ["' or 1=1 --", A, { actorId: "x", sessionEpoch: 1 }, { actorId: A, sessionEpoch: 0 }, { actorId: A, sessionEpoch: "1" }, { actorId: A, sessionEpoch: 1, extra: 1 }, null])
    assert.throws(() => resolveContext(bad), ContextRefused, JSON.stringify(bad));
  await assert.rejects(withActor(spy, { actorId: A, sessionEpoch: 1 }, async () => 1), ContextRefused);
  assert.equal(connects, 0, "no connection was taken");
});

test("R no network inside a transaction: an outbound adapter called in withActor throws; after commit it runs", async () => {
  let called = 0; const send = () => outbound("sms", async () => { called++; return "sent"; });
  await assert.rejects(withActor(pool, ctxA(), async () => send()), NetworkInTransaction);
  assert.equal(called, 0);
  assert.equal(await send(), "sent");
});

test("T EXPLAIN is absent from the runtime adapter", () => {
  assert.equal("explainAnalyze" in adapter, false);
});

test("T EXPLAIN refuses the wrong role or database before running the statement", async (t) => {
  const c = await pool.connect();
  const targets = [
    { role: "owner_migrator", db: "t_iso_1234abcd" },
    { role: "app_user", db: "tribe_template" },
    { role: "app_user", db: "t_primary" },
  ];
  const query = t.mock.method(c, "query", async (text: string) => {
    assert.doesNotMatch(text, /explain/i);
    return { rows: [targets.shift()] };
  });
  try {
    const refusal = new Error("EXPLAIN requires app_user on a disposable test database");
    await assert.rejects(explainAnalyze(c, "select 1"), refusal);
    await assert.rejects(explainAnalyze(c, "select 1"), refusal);
    await assert.rejects(explainAnalyze(c, "select 1"), refusal);
    assert.equal(query.mock.callCount(), 3);
  } finally {
    query.mock.restore();
    c.release();
  }
});

test("T EXPLAIN (ANALYZE, BUFFERS) under app_user: the policy sub-selects run once (InitPlan), the plan reads buffers", async () => {
  await withActor(pool, ctxA(), async (c) => {
    const sql = "select id from _spine_probe.notes where owner_id = $1";
    const { Plan: plan } = await explainAnalyze(c, sql, [A]);
    const own = plan["Actual Rows"];
    const other = (await explainAnalyze(c, sql, [B])).Plan["Actual Rows"];
    assert.ok(own > 0);
    assert.equal(other, 0);
    const hits = plan["Shared Hit Blocks"], reads = plan["Shared Read Blocks"];
    assert.ok(typeof hits === "number" && typeof reads === "number" && hits + reads > 0);
    assert.ok(plan.Plans);
    const policies = plan.Plans.filter((p) => p["Parent Relationship"] === "InitPlan");
    assert.ok(policies.length > 0);
    assert.ok(policies.every((p) => p["Actual Loops"] === 1));
    console.log(JSON.stringify({ evidence: "T", own, other, policies: policies.length, hits, reads }));
  });
});

test("R the guard ends with the transaction: a call scheduled inside but run after COMMIT is allowed", async () => {
  let later: Promise<string> | undefined;
  await withActor(pool, ctxA(), async () => { later = new Promise((ok) => setTimeout(() => ok(outbound("mail", async () => "sent")), 50)).then((p) => p as Promise<string>); });
  assert.equal(await later, "sent");
});

// P003-A.E/H. Exercise the account tables with a single app_user connection.
const failedCommit = { name: "TransactionRolledBack", message: "transaction did not commit" };

async function signedIn() {
  const { rows } = await pool.query<{ account_id: string }>(
    "select account_id from app.sign_in('https://issuer.test',$1,null,$2,false,3600)",
    [randomUUID(), randomBytes(32)],
  );
  assert.ok(rows[0]);
  return resolveContext({ actorId: rows[0].account_id, sessionEpoch: 1 });
}

async function caughtError(c: PoolClient) {
  await assert.rejects(c.query("select 1/0"), { code: "22012" });
}

test("E a rejected write cannot be reported as saved", async () => {
  const ctx = await signedIn();
  const insert = "insert into app.draft_probes(account_id,title) values ($1,'synthetic')";
  const count = (c: PoolClient) => c.query("select account_id from app.draft_probes");
  let attempts = 0;
  await assert.rejects(withActor(pool, ctx, async (c) => {
    attempts++;
    await c.query(insert, [ctx.actorId]);
    assert.equal((await count(c)).rowCount, 1);
    await caughtError(c);
    return "saved";
  }), failedCommit);
  assert.equal(attempts, 1);
  const empty = withActor(pool, ctx, count);
  await assert.doesNotReject(empty);
  assert.equal((await empty).rowCount, 0);
  const save = withActor(pool, ctx, async (c) => {
    await c.query(insert, [ctx.actorId]);
    return "saved";
  });
  await assert.doesNotReject(save);
  assert.equal(await save, "saved");
  assert.equal((await withActor(pool, ctx, count)).rowCount, 1);
});

test("E a context-free callback cannot suppress a database rollback", async () => {
  await assert.rejects(withoutActor(pool, caughtError), failedCommit);
  const result = withoutActor(pool, async (c) => {
    assert.equal((await c.query("select id from app.accounts")).rowCount, 0);
  });
  await assert.doesNotReject(result);
  assert.equal(await result, undefined);
});

test("H real accounts stay isolated after commits and caught or thrown failures", async () => {
  const first = await signedIn();
  const second = await signedIn();
  assert.notEqual(first.actorId, second.actorId);
  const pids = new Set<number>();
  const planned = new Error("planned rollback");
  const checks: Promise<unknown>[] = [];
  let own = 0;
  let empty = 0;
  for (let i = 0; i < 1000; i++) {
    const ctx = i % 2 === 0 ? first : second;
    const call = withActor(pool, ctx, async (c) => {
      const result = await c.query<{ pid: number; own: boolean }>(
        "select pg_backend_pid() as pid, id = $1 as own from app.accounts", [ctx.actorId],
      );
      assert.equal(result.rowCount, 1);
      assert.equal(result.rows[0]?.own, true);
      pids.add(result.rows[0]!.pid);
      own++;
      if (i % 3 === 1) throw planned;
      if (i % 3 === 2) await caughtError(c);
    });
    if (i % 3 === 1) checks.push(assert.rejects(call, (error: unknown) => error === planned));
    else if (i % 3 === 2) checks.push(assert.rejects(call, failedCommit));
    else checks.push(call);
    if (i % 10 === 9) checks.push(withoutActor(pool, async (c) => {
      assert.equal((await c.query("select id from app.accounts")).rowCount, 0);
      empty++;
    }));
  }
  await Promise.all(checks);
  assert.deepEqual([own, empty, pids.size], [1000, 100, 1]);
  console.log(JSON.stringify({ evidence: "H accounts", own, empty, backends: pids.size }));
});
