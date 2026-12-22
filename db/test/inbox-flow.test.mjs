// P004 A.N/O. Isolated database and per-run test provider. No routes, secrets or real orders.
import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { receive, recover } from "../../apps/api/dist/src/receipts/intake.js";
import { after, before, test } from "node:test";
import pg from "pg";
import { withoutActor } from "../../apps/api/dist/src/db.js";
import { emptyDb, migrate } from "../testdb.mjs";

const db = await emptyDb("projection");
const owner = new pg.Client({ connectionString: db.urls.migrator });
// The migration role cannot inspect supplier rows. Use the isolated fixture observer.
const observer = new pg.Client({ connectionString: db.urls.provisioner });
const pool = new pg.Pool({ connectionString: db.urls.app_user, max: 3 });
const service = { pool, withoutActor };
const key = randomBytes(32);

before(async () => {
  migrate(db.name, ["up"]);
  await Promise.all([owner.connect(), observer.connect()]);
  await owner.query(`create table app.targets(value int primary key);
 insert into app.targets values(1);
 create table app.local_effects(
   event_id text not null, resource text not null, valid int default 1
   references app.targets(value) deferrable initially deferred);
 grant insert on app.local_effects to app_user`);
});
after(async () => {
  await Promise.allSettled([owner.end(), observer.end(), pool.end()]);
  await db.drop();
});

/** @param {Uint8Array} raw */
function sign(raw) {
  return createHmac("sha256", key).update(raw).digest("hex");
}
function sample() {
  const event = {
    merchant: randomUUID(),
    eventId: randomUUID(),
    kind: "asset.changed",
    ref: "asset_1",
  };
  const source = {
    channel: "probe",
    merchant: event.merchant,
    authenticate: (/** @type {Uint8Array} */ raw, /** @type {string} */ sig) => sign(raw) === sig,
    decode: (/** @type {unknown} */ value) => value,
  };
  const wire = (ref = event.ref) => {
    const bytes = Buffer.from(JSON.stringify({ ...event, ref }));
    return { bytes, signature: sign(bytes) };
  };
  /** @param {pg.PoolClient} c @param {{eventId:string,ref:string}} fact */
  async function project(c, fact) {
    await c.query("insert into app.local_effects(event_id,resource) values ($1,$2)", [
      fact.eventId,
      fact.ref,
    ]);
  }
  const receipts = () =>
    observer.query(
      `select state,pending_since is not null as pending
 from app.provider_inbox where event_id=$1 order by state`,
      [event.eventId],
    );
  const effects = () =>
    owner.query("select resource from app.local_effects where event_id=$1", [event.eventId]);
  return { event, source, project, wire, receipts, effects };
}

test("N accepted applies once and review cannot change the first result", async () => {
  const record = sample();
  const send = (ref = "asset_1") => receive(service, record, record.wire(ref));
  assert.deepEqual(await send(), { status: 200, result: "accepted" });
  assert.deepEqual(await send(), { status: 200, result: "duplicate" });
  assert.deepEqual(await send("asset_2"), { status: 200, result: "review" });
  assert.deepEqual(await send("asset_2"), { status: 200, result: "review" });
  assert.equal(await recover(service, record), "empty");
  assert.deepEqual((await record.effects()).rows, [{ resource: "asset_1" }]);
  assert.deepEqual((await record.receipts()).rows, [
    { state: "applied", pending: false },
    { state: "review", pending: false },
  ]);
});

test("N failed projection leaves durable evidence and no partial changes", async () => {
  const record = sample();
  const broken = {
    ...record,
    project: async (/** @type {pg.PoolClient} */ c) => {
      await record.project(c, record.event);
      await c.query("select 1/0");
    },
  };
  assert.deepEqual(await receive(service, broken, record.wire()), {
    status: 200,
    result: "accepted",
  });
  assert.deepEqual((await record.receipts()).rows, [{ state: "accepted", pending: true }]);
  assert.equal((await record.effects()).rowCount, 0);
  assert.equal((await receive(service, record, record.wire())).result, "duplicate");
  assert.equal(await recover(service, broken), "pending");
  assert.equal((await record.effects()).rowCount, 0);
  assert.equal(await recover(service, record), "applied");
  assert.equal(await recover(service, record), "empty");
  assert.deepEqual((await record.effects()).rows, [{ resource: "asset_1" }]);
});

test("N no success on intake error or failed commit", async () => {
  const record = sample();
  const unavailable = { status: 503, result: "retry" };
  const deferred = {
    ...record,
    project: async (/** @type {pg.PoolClient} */ c) => {
      await c.query("insert into app.local_effects values($1,'bad',2)", [record.event.eventId]);
    },
  };
  assert.deepEqual(await receive(service, deferred, record.wire()), unavailable);
  assert.equal((await record.receipts()).rowCount, 0);
  assert.equal((await record.effects()).rowCount, 0);
  const grant =
    "on function app.record_delivery(text,text,text,text,text,text),app.pending_delivery(text,text)";
  await owner.query("revoke execute " + grant + " from app_user");
  try {
    assert.deepEqual(await receive(service, record, record.wire()), unavailable);
    assert.equal(await recover(service, record), "retry");
  } finally {
    await owner.query("grant execute " + grant + " to app_user");
  }
  assert.equal((await record.receipts()).rowCount, 0);
  assert.equal((await receive(service, record, record.wire())).result, "accepted");
});

test("N recovery holds its row until its projection commits", async () => {
  const record = sample();
  const broken = { ...record, project: () => Promise.reject(new Error("local failure")) };
  await receive(service, broken, record.wire());
  /** @type {string[]} */
  const states = [];
  const active = {
    ...record,
    project: async (/** @type {pg.PoolClient} */ c) => {
      states.push(await recover(service, record));
      await record.project(c, record.event);
    },
  };
  assert.equal(await recover(service, active), "applied");
  assert.deepEqual(states, ["empty"]);
  assert.equal((await record.effects()).rowCount, 1);
});

test("O no forged or mismatched event can reach local effects", async () => {
  const record = sample();
  const body = record.wire();
  assert.equal((await receive(service, record, body)).result, "accepted");
  for (let i = 0; i < 100; i++) {
    const delivery = record.wire("changed_" + String(i));
    const forged = { ...delivery, signature: body.signature };
    assert.deepEqual(await receive(service, record, forged), { status: 400, result: "invalid" });
    assert.deepEqual(await receive(service, record, delivery), { status: 200, result: "review" });
  }
  assert.equal((await record.receipts()).rowCount, 101);
  assert.deepEqual((await record.effects()).rows, [{ resource: "asset_1" }]);
  console.log("Q-1304. 100 invalid signatures and 100 changed digests. Zero additional effects.");
});

test("N competing deliveries leave one effect and one review per digest", async () => {
  const record = sample();
  const send = (ref = "asset_1") => receive(service, record, record.wire(ref));
  const repeated = await Promise.all([send(), send(), send()]);
  assert.deepEqual(repeated.map((row) => row.result).sort(), [
    "accepted",
    "duplicate",
    "duplicate",
  ]);
  const changes = await Promise.all([send("update"), send("update"), send("update")]);
  assert.deepEqual(
    changes.map((row) => row.result),
    ["review", "review", "review"],
  );
  assert.equal((await record.receipts()).rowCount, 2);
  assert.equal((await record.effects()).rowCount, 1);
});

test("N a missing finish rolls back local changes before retry", async () => {
  const record = sample();
  await owner.query(`create function app.ignore_finish() returns trigger language plpgsql as $$
   begin return null; end $$;
   create trigger ignore_finish before update on app.provider_inbox
   for each row when (new.state='applied') execute function app.ignore_finish()`);
  try {
    assert.equal((await receive(service, record, record.wire())).result, "accepted");
    assert.deepEqual((await record.receipts()).rows, [{ state: "accepted", pending: true }]);
    assert.equal((await record.effects()).rowCount, 0);
  } finally {
    await owner.query(
      "drop trigger ignore_finish on app.provider_inbox;drop function app.ignore_finish()",
    );
  }
  assert.equal(await recover(service, record), "applied");
  assert.equal((await record.effects()).rowCount, 1);
});
