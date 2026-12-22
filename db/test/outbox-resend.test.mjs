// An event may be sent again after its outbox row is gone (a week). The sender's own row still knows it: no second effect.
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { enqueue } from "../../apps/api/dist/src/commands.js";
import { resolveContext, withActor, withoutActor } from "../../apps/api/dist/src/db.js";
import { runLocal } from "../../apps/api/dist/src/receipts/api.js";
import { receive } from "../../apps/api/dist/src/receipts/intake.js";
import { lab } from "./outbox-kit.ts";

/** @type {import("./outbox-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("resend");
});
after(() => db.close());

/** The one event of a topic finishes, and its row is swept. @param {string} topic */
async function outlived(topic) {
  const gone = await db.sql("delete from app.outbox_events where topic = $1 returning 1", [topic]);
  assert.equal(gone.length, 1);
}
/** @param {string} topic */
const events = async (topic) =>
  (await db.sql("select 1 from app.outbox_events where topic = $1", [topic])).length;

test("a supplier's event sent again after its row is gone is known by the inbox and queues nothing", async () => {
  /** @param {Uint8Array} raw */
  const sign = (raw) => createHmac("sha256", "test only").update(raw).digest("hex");
  const event = { merchant: "m-1", eventId: randomUUID(), kind: "late.paid", ref: "ref_1" };
  const source = {
    channel: "probe",
    merchant: "m-1",
    /** @param {Uint8Array} raw @param {string} sig */
    authenticate: (raw, sig) => sign(raw) === sig,
    /** @param {unknown} value */
    decode: (value) => value,
  };
  /** @param {import("pg").PoolClient} c @param {{ eventId: string }} e */
  const project = async (c, e) => {
    await c.query("select set_config('try.channel', 'probe', true)");
    await enqueue(c, { topic: "late.paid", opKey: `inbox:probe:m-1:${e.eventId}` });
  };
  const bytes = Buffer.from(JSON.stringify(event));
  const send = () =>
    receive(
      { pool: db.user, withoutActor },
      { source, project },
      { bytes, signature: sign(bytes) },
    );
  assert.equal((await send()).status, 200);
  await outlived("late.paid");
  assert.equal((await send()).status, 200);
  assert.equal(await events("late.paid"), 0);
});

test("a command sent again inside its own day is answered from its receipt and queues nothing", async () => {
  const actorId = randomUUID();
  await db.sql("insert into app.session_epochs (actor_id) values ($1)", [actorId]);
  const actor = resolveContext({ actorId, sessionEpoch: 1 });
  const id = randomUUID();
  const request = { operation: "late.make", key: `key_${id}`, body: { a: 1 } };
  const send = () =>
    runLocal({ pool: db.user, actor, withActor }, request, {
      effect: async (c) => {
        await enqueue(c, { topic: "late.made", opKey: `late:${id}`, actorId, subjectId: id });
        return { status: 201, ref: { id } };
      },
      render: (_c, ref) => Promise.resolve(ref),
    });
  assert.equal((await send()).status, 201);
  await outlived("late.made");
  assert.equal((await send()).status, 201);
  assert.equal(await events("late.made"), 0);
});
