// P002 L: a database connection that drops while the outbox uses it fails that one transaction, never the worker.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";
import { systemClock } from "@tribe/policy";
import { lab } from "../../../db/test/safety-kit.ts";
import { Outbox } from "../dist/src/outbox.js";

/** @type {import("../../../db/test/safety-kit.ts").Lab} */
let db;
/** @type {pg.Pool} */
let pool;
before(async () => {
  db = await lab("dropped");
  pool = new pg.Pool({ connectionString: db.urls.app_worker, max: 1 });
});
after(async () => {
  await pool.end();
  await db.close();
});

test("the transaction is refused and the next one gets a new connection", async () => {
  const options = { leaseMs: 1000, batch: 1, maxAttempts: 1, backoffMs: 1 };
  const ob = new Outbox(pool, systemClock, "w-dropped", {}, options);
  /** @param {pg.PoolClient} c */
  const pid = async (c) => {
    /** @type {pg.QueryResult<{ pid: number }>} */
    const r = await c.query("select pg_backend_pid() as pid");
    return Number(r.rows[0]?.pid);
  };
  let first = 0;
  const cut = ob.tx("test.cut", async (c) => {
    first = await pid(c);
    assert.doesNotThrow(() => c.emit("error", new Error("connection dropped")));
    await db.admin("select pg_terminate_backend($1)", [first]);
    return pid(c);
  });
  await assert.rejects(cut, (e) => !(e instanceof assert.AssertionError));
  assert.notEqual(await ob.tx("test.next", pid), first);
});
