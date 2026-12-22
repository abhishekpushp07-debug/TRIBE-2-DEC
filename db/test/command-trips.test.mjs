// The command runner's cost and its way to say no.
import assert from "node:assert/strict";
import { after, before, mock, test } from "node:test";
import pg from "pg";
import { resolveContext, withActor } from "../../apps/api/dist/src/db.js";
import { Refused } from "../../apps/api/dist/src/problem.js";
import { runLocal } from "../../apps/api/dist/src/receipts/api.js";
import { member } from "../../apps/api/dist/test/harness.js";
import { cloneDb, ensureTemplate } from "../testdb.mjs";

await ensureTemplate();
const db = await cloneDb("trips");
const pool = new pg.Pool({ connectionString: db.urls.app_user, max: 1 });
const sent = mock.method(pg.Client.prototype, "query");
/** @type {ReturnType<typeof resolveContext>} */
let actor;
before(async () => {
  actor = resolveContext({ actorId: (await member(pool)).accountId, sessionEpoch: 1 });
});
after(async () => {
  await pool.end();
  await db.drop();
});

const session = () => ({ pool, actor, withActor });
const request = () => ({ operation: "trips.make", key: crypto.randomUUID(), body: undefined });

/** One write, one outbox row and one read again: the shape of a creator command. */
const action = {
  /** @param {pg.PoolClient} c */
  effect: async (c) => {
    const id = crypto.randomUUID();
    await c.query("select 1");
    await c.query(
      "insert into app.outbox_events (topic, op_key, actor_id) values ('trips.made', $1, $2)",
      ["trips:" + id, actor.actorId],
    );
    return { status: 201, ref: { id } };
  },
  /** @param {pg.PoolClient} c */
  render: async (c) => {
    await c.query("select 1");
    return { ok: true };
  },
};

test("a command with one write, one outbox row and one read takes seven round trips", async () => {
  await pool.query("select 1");
  const earlier = sent.mock.callCount();
  const out = await runLocal(session(), { ...request(), body: {} }, action);
  assert.equal(out.status, 201);
  const trips = sent.mock.callCount() - earlier;
  console.log(JSON.stringify({ evidence: "round trips per command", trips }));
  assert.equal(trips, 7);
});

test("a command without a body runs, and replays the same as an empty one", async () => {
  const ask = request();
  await assert.doesNotReject(async () => {
    const first = await runLocal(session(), ask, action);
    assert.equal(first.replayed, false);
    const again = await runLocal(session(), { ...ask, body: {} }, action);
    assert.equal(again.replayed, true);
  });
});

test("a refusal thrown in the effect rolls the command back and frees its key", async () => {
  const ask = request();
  let id = "";
  const refusing = {
    ...action,
    effect: async (/** @type {pg.PoolClient} */ c) => {
      ({
        ref: { id },
      } = await action.effect(c));
      throw new Refused("HANDLE_TAKEN");
    },
  };
  await assert.rejects(runLocal(session(), ask, refusing), Refused);
  const kept = await withActor(pool, actor, (c) =>
    c.query("select from app.outbox_events where op_key = $1", ["trips:" + id]),
  );
  assert.equal(kept.rowCount, 0);
  assert.equal((await runLocal(session(), ask, action)).replayed, false);
});
