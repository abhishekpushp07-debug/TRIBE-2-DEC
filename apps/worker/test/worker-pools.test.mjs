// The real worker with its real settings: slow topics may use up its connections, but not those of a takedown.
import assert from "node:assert/strict";
import { loadavg } from "node:os";
import { after, before, test } from "node:test";
import { lab, pause, startWorker, until } from "../../../db/test/outbox-kit.ts";

/** @type {import("../../../db/test/outbox-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("pools");
});
after(() => db.close());

/** How long a purge that is committed now waits until the worker is done with it. @param {string} key */
async function purged(key) {
  await db.sql("insert into app.outbox_events (topic, op_key) values ('edge.purge', $1)", [key]);
  const begun = performance.now();
  await until(async () => {
    const [row] = await db.sql("select state from app.outbox_events where op_key = $1", [key]);
    return row?.state === "done";
  });
  return Math.round(performance.now() - begun);
}

test("three topics that are slow in the database hold back no purge", async (t) => {
  await db.sql(
    `insert into app.outbox_events (topic, op_key)
     select 'probe.slow.' || topic, 'slow-job:' || topic || n from generate_series(1, 200) n, unnest(array['a', 'b', 'c']) topic`,
  );
  const w = startWorker(t, db.url);
  let connections = 0;
  const count = async () => {
    const [row] = await db.sql(
      "select count(*)::int as n from pg_stat_activity where datname = current_database() and application_name = 'tribe-worker'",
    );
    connections = Math.max(connections, Number(row?.n));
  };
  await pause(2000);
  /** @type {number[]} */
  const waits = [];
  for (let i = 0; i < 12; i++) {
    waits.push(await purged(`purge-pools:${String(i)}`));
    await count();
    await pause(400);
  }
  await db.sql(
    "insert into app.outbox_events (topic, op_key) select 'edge.purge', 'purge-burst:' || n from generate_series(1, 3000) n",
  );
  // The most it ever holds: both pools in full use.
  await until(async () => {
    await count();
    return connections >= 13;
  }, 10_000);
  await pause(300);
  await count();
  const worst = Math.max(...waits);
  console.log("purges beside three slow topics, ms", waits.join(" "), "load", loadavg()[0]);
  console.log(`one worker process holds at most ${String(connections)} connections`);
  assert.ok(worst < 1000, `the worst purge waited ${String(worst)} ms; ${w.out().slice(-300)}`);
  assert.equal(connections, 13);
});
