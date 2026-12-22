// VD-122: a one-time code leaves through one adapter, once, and only while it can still be used.
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { after, test } from "node:test";
import pg from "pg";
import * as policy from "@tribe/policy";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { a02Handlers } from "../dist/src/a02.js";
import { Outbox } from "../dist/src/outbox.js";

await ensureTemplate();
const db = await cloneDb("sms");
const user = new pg.Pool({ connectionString: db.urls.app_user, max: 2 });
const pool = new pg.Pool({ connectionString: db.urls.app_worker, max: 2 });
after(async () => {
  await Promise.all([user.end(), pool.end()]);
  await db.drop();
});
const PEPPER = "synthetic-pepper-for-tests-only-0000";
const given = { to: "+919000000002", code: "135790" };
/** @type {import("../dist/src/sms/api.js").Message[]} */
const sent = [];
const sender = {
  send: (/** @type {import("../dist/src/sms/api.js").Message} */ message) => {
    sent.push(message);
    return Promise.resolve();
  },
};
const options = { leaseMs: 30_000, batch: 30, maxAttempts: 3, backoffMs: 1000 };
/** @param {typeof sender} [through] */
const outbox = (through = sender, name = "sms-test", more = {}) => {
  const handlers = a02Handlers(through, PEPPER);
  assert.ok(handlers["number.changed"], "the worker tells the old number");
  return new Outbox(pool, policy.systemClock, name, handlers, { ...options, ...more });
};
const hash = () => createHash("sha256").update(randomBytes(16)).digest();
async function ask() {
  const [id, device, code] = [randomUUID(), hash(), hash()];
  const sealed = policy.seal(PEPPER, "sms", JSON.stringify(given));
  await user.query(
    "select app.code_start($1,1,array[$2::bytea],'sealed number of a phone',$3,$4,'pin_reset',$5,1000000)",
    [id, hash(), device, code, sealed],
  );
  return { id, device, code, sealed };
}
/** @param {InstanceType<typeof Outbox>} engine @param {unknown} id */
async function run(engine, id) {
  const job = (await engine.claim()).find((one) => one.subject_id === id);
  assert.ok(job);
  return engine.process(job);
}
/** @param {string} sql @param {unknown} id */
const read = (sql, id) =>
  outbox().tx("code.send", async (c) => {
    /** @type {pg.QueryResult<Record<string, unknown>>} */
    const { rows } = await c.query(sql, [id]);
    return rows[0];
  });

test("a code is sent once; afterwards neither the queue nor the audit holds the number", async () => {
  outbox();
  const { id, sealed } = await ask();
  assert.equal(sealed.includes(given.to), false);
  assert.equal(await run(outbox(), id), "done");
  assert.deepEqual(sent.splice(0), [{ id: "code.send:" + id, kind: "code", ...given }]);
  const row = await read("select payload from app.outbox_events where subject_id = $1", id);
  assert.deepEqual(row, { payload: {} });
  const audit = await read("select detail::text from app.audit_log where subject = $1::text", id);
  assert.equal(String(audit?.detail).includes(given.to.slice(3)), false);
});

test("a code that was used before its turn is not sent", async () => {
  outbox();
  const { id, device, code } = await ask();
  await user.query("select app.code_verify($1,$2,array[$3::bytea],'home')", [id, device, code]);
  assert.equal(await run(outbox(), id), "skipped_stale");
  assert.equal(sent.length, 0);
});

test("a supplier that fails is tried again, and its error names nobody", async () => {
  outbox();
  const { id } = await ask();
  const failing = { send: () => Promise.reject(new Error("refused " + given.to)) };
  assert.equal(await run(outbox(failing), id), "retry");
  const row = await read("select last_error from app.outbox_events where subject_id = $1", id);
  assert.deepEqual(row, { last_error: "SMS_FAILED" });
});

/** What is left of a code that was given up: its payload, and what the audit says. @param {string} id */
async function remains(id) {
  const row = await read("select payload from app.outbox_events where subject_id = $1", id);
  const audit = await read(
    "select action, detail - 'op_key' as detail from app.audit_log where subject = $1::text",
    id,
  );
  return { ...row, ...audit };
}
const failing = { send: () => Promise.reject(new Error("refused")) };
for (const tries of [0, 1])
  test(`a code that is skipped after ${String(tries)} tries leaves no number and no code, and an audit row`, async () => {
    outbox();
    const { id, device, code } = await ask();
    if (tries > 0)
      assert.equal(await run(outbox(failing, "sms-tried", { backoffMs: 1 }), id), "retry");
    await user.query("select app.code_verify($1,$2,array[$3::bytea],'home')", [id, device, code]);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(await run(outbox(), id), "skipped_stale");
    assert.deepEqual(await remains(id), {
      payload: {},
      action: "code.dropped",
      detail: { why: "skipped_stale", attempts: tries + 1 },
    });
    assert.equal(sent.length, 0);
  });

test("a code whose last try failed leaves no number and no code, and an audit row", async () => {
  outbox();
  const { id } = await ask();
  assert.equal(await run(outbox(failing, "sms-dead", { maxAttempts: 1 }), id), "dead");
  assert.deepEqual(await remains(id), {
    payload: {},
    action: "code.dropped",
    detail: { why: "dead", attempts: 1 },
  });
});

test("a worker that stops after the supplier took the code: the next one sends it again, under the same id", async () => {
  outbox();
  const { id } = await ask();
  /** @type {PromiseWithResolvers<void>} */
  const stopped = Promise.withResolvers();
  const taking = {
    send: async (/** @type {import("../dist/src/sms/api.js").Message} */ message) => {
      sent.push(message);
      await stopped.promise;
    },
  };
  const first = outbox(taking, "sms-stopped");
  const lost = run(first, id);
  while (sent.length === 0) await new Promise((resolve) => setTimeout(resolve, 10));
  // What the other workers see once its lease is over.
  await outbox().tx("code.send", (c) =>
    c.query(
      "update app.outbox_events set lease_until = now() - interval '1 second' where subject_id = $1",
      [id],
    ),
  );
  assert.equal(await run(outbox(), id), "done");
  stopped.resolve();
  assert.equal(await lost, "lost", "it no longer owns the message");
  // Accepted until a supplier is chosen (OA-09): one that drops an id it already has makes these two one.
  assert.deepEqual(
    sent.splice(0).map((one) => one.id),
    ["code.send:" + id, "code.send:" + id],
  );
});

test("the old number gets one notice that it was changed, with no code in it", async () => {
  const engine = outbox();
  const account = randomBytes(32);
  /** @type {pg.QueryResult<{ account_id: string }>} */
  const { rows } = await user.query(
    "select account_id from app.sign_in('https://issuer.test',$1,null,$2,false,3600)",
    [randomUUID(), account],
  );
  const id = rows[0]?.account_id;
  const key = "number.changed:" + randomUUID();
  const sealed = policy.seal(PEPPER, "phone", given.to);
  await engine.tx("number.changed", (c) =>
    c.query(
      `insert into app.outbox_events (topic, payload, op_key, actor_id, subject_id)
         values ('number.changed', jsonb_build_object('sealed', $1::text), $2, $3, $3)`,
      [sealed, key, id],
    ),
  );
  const [job] = await engine.claim(1, undefined, ["number.changed"]);
  assert.ok(job);
  assert.equal(job.op_key, key);
  assert.equal(await engine.process(job), "done");
  assert.deepEqual(sent.splice(0), [{ id: key, kind: "number_changed", to: given.to }]);
  const left = await read("select payload from app.outbox_events where op_key = $1", key);
  assert.deepEqual(left, { payload: {} });
});

test("a notice to an account that is no longer there leaves no number; one that failed keeps it for a replay", async () => {
  const sealed = policy.seal(PEPPER, "phone", given.to);
  const [nobody, key] = [randomUUID(), "number.changed:" + randomUUID()];
  const insert = `insert into app.outbox_events (topic, payload, op_key, actor_id, subject_id)
    values ('number.changed', jsonb_build_object('sealed', $1::text), $2, $3, $3)`;
  await outbox().tx("number.changed", (c) => c.query(insert, [sealed, key, nobody]));
  const engine = outbox(sender, "sms-notice", { maxAttempts: 1 });
  const [job] = await engine.claim(1, undefined, ["number.changed"]);
  assert.ok(job);
  assert.equal(await engine.process(job), "skipped_stale");
  const payload = "select payload from app.outbox_events where op_key = $1";
  assert.deepEqual(await read(payload, key), { payload: {} });
  await outbox().tx("number.changed", (c) => c.query(insert, [sealed, key + ":2", nobody]));
  const [next] = await engine.claim(1, undefined, ["number.changed"]);
  assert.ok(next);
  assert.equal(await engine.fail(next, "SMS_FAILED"), "dead");
  assert.deepEqual(await read(payload, key + ":2"), { payload: { sealed } });
  assert.equal(sent.length, 0);
});

test("six thousand new PINs, two workers, one of them killed: one code and one message each", async () => {
  const EACH = 6000;
  const other = { ...given, to: "+919000000003" };
  const sealed = policy.seal(PEPPER, "sms", JSON.stringify(other));
  for (let from = 1; from <= EACH; from += 500) {
    await user.query(
      `select count(*) from generate_series($2::integer, $2 + 499) i, lateral app.code_start(gen_random_uuid(), 1,
         array[sha256(convert_to('n' || i, 'UTF8'))], 'sealed number of a phone', sha256(convert_to('d' || i, 'UTF8')),
         sha256('c'), 'pin_reset', $1, 1000000)`,
      [sealed, from],
    );
  }
  sent.length = 0;
  const lease = { leaseMs: 1500 };
  let alive = true;
  const work = async (/** @type {InstanceType<typeof Outbox>} */ engine, until = () => true) => {
    let idle = 0;
    while (idle < 20 && until()) {
      const jobs = await engine.claim();
      idle = jobs.length === 0 ? idle + 1 : 0;
      for (const job of jobs) if (until()) await engine.process(job);
      if (jobs.length === 0) await new Promise((resolve) => setTimeout(resolve, 100));
    }
  };
  const started = performance.now();
  setTimeout(() => {
    alive = false;
  }, 2000);
  await Promise.all([
    work(outbox(sender, "sms-first", lease)),
    work(outbox(sender, "sms-killed", lease), () => alive),
  ]);
  const perSecond = Math.round(EACH / ((performance.now() - started) / 1000));
  const mine = sent.filter((one) => one.to === other.to);
  const ids = new Set(mine.map((one) => one.id));
  const line = { messages: mine.length, doubles: mine.length - ids.size, perSecond };
  console.log(JSON.stringify({ evidence: "6,000 codes, 2 workers, 1 killed", ...line }));
  assert.deepEqual([mine.length, ids.size], [EACH, EACH]);
});
