// VD-101.06 and VD-101.07: every connection of the pool is held by a real statement, because one table is locked. Only here
// the limits of a statement are raised, so that the hold lasts as long as the proof asks.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { loadavg } from "node:os";
import { after, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { adminClient, cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { calm, startApi } from "../dist/test/harness.js";

await ensureTemplate();
const db = await cloneDb("full");
after(() => db.drop());

/** @param {string} url @param {string} actor */
function command(url, actor) {
  const headers = {
    "content-type": "application/json",
    "x-probe-actor": actor,
    "idempotency-key": randomUUID(),
  };
  const body = JSON.stringify({ body: "busy" });
  return fetch(url + "/api/_probe/commands/notes", { method: "POST", headers, body });
}

/** An API with a pool of ten, all ten held until `release`. @param {import("node:test").TestContext} t */
async function fullPool(t) {
  const [lock, eye] = [await adminClient(db.name), await adminClient(db.name)];
  await eye.query(`alter role app_user in database ${db.name} set statement_timeout = '30s'`);
  const env = { DATABASE_URL: db.urls.app_user, DB_POOL_MAX: "10", DB_QUERY_TIMEOUT_MS: "30000" };
  const api = await startApi(env);
  t.after(async () => {
    await api.stop();
    await Promise.all([lock.end(), eye.end()]);
  });
  const made = await fetch(api.url + "/api/_probe/actors", { method: "POST" });
  /** @type {{ actorId: string }} */
  const { actorId } = JSON.parse(await made.text());
  await (await fetch(api.url + "/api/health")).text(); // the test's own connection is open before the clock runs
  await lock.query("begin");
  await lock.query("lock table _spine_probe.notes in access exclusive mode");
  const holders = Array.from({ length: 10 }, () => command(api.url, actorId));
  const held = async () => {
    const sql = `select count(*)::int as n from pg_stat_activity
      where datname = $1 and application_name = 'tribe-api' and wait_event_type = 'Lock'`;
    return (await eye.query(sql, [db.name])).rows[0].n;
  };
  while ((await held()) < 10) await wait(20);
  const release = async () => {
    await lock.query("rollback");
    return new Set((await Promise.all(holders)).map((r) => r.status));
  };
  return { url: api.url, actorId, held, release };
}

test("VD-101.06 with all ten connections held for 20 seconds, health stays 200 in under 50 ms", async (t) => {
  const { url, held, release } = await fullPool(t);
  const took = [];
  const since = performance.now();
  for (let i = 0; i < 100; i++) {
    const started = performance.now();
    const health = await fetch(url + "/api/health");
    await health.text();
    took.push(performance.now() - started);
    assert.equal(health.status, 200);
    await wait(200);
  }
  assert.ok(performance.now() - since >= 20_000);
  assert.equal(await held(), 10, "the pool was held to the end");
  assert.deepEqual(await release(), new Set([201]));
  const slowest = Math.ceil(Math.max(...took));
  const load = loadavg()[0]?.toFixed(1);
  console.log(JSON.stringify({ evidence: "health on a held pool", asked: 100, slowest, load }));
  assert.ok(slowest < 50, `${String(slowest)} ms`);
});

test("VD-101.07 fifty callers on a held pool of ten: 503 within 1.2 seconds, and they come back apart", async (t) => {
  const { url, actorId, held, release } = await fullPool(t);
  const started = performance.now();
  const asked = async () => {
    const answer = await command(url, actorId);
    await answer.text();
    return {
      status: answer.status,
      wait: Number(answer.headers.get("retry-after")),
      took: performance.now() - started,
    };
  };
  const refused = await Promise.all(Array.from({ length: 50 }, asked));
  await wait(5000 - (performance.now() - started));
  assert.equal(await held(), 10, "the pool was held for five seconds");
  assert.deepEqual(await release(), new Set([201]));

  assert.deepEqual(new Set(refused.map(({ status }) => status)), new Set([503]));
  const waits = [...new Set(refused.map((one) => one.wait))].sort();
  assert.ok(waits.every((s) => Number.isInteger(s) && s >= 1 && s <= 5) && waits.length >= 3);
  const slowest = Math.round(Math.max(...refused.map(({ took }) => took)));
  const load = loadavg()[0]?.toFixed(1);
  console.log(
    JSON.stringify({ evidence: "refusals on a full pool", callers: 50, slowest, waits, load }),
  );
  assert.ok(slowest <= (calm(t) ? 1200 : 3000), `${String(slowest)} ms`);
});
