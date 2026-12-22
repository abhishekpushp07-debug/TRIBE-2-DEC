// Two and four worker processes on one outbox: one of them is killed in the middle, and no job is lost or done twice.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { loadavg } from "node:os";
import { after, before, test } from "node:test";
import { providerDouble } from "@tribe/fixtures";
import { lab, pause, startWorker, until } from "../../../db/test/outbox-kit.ts";

/** @type {import("../../../db/test/outbox-kit.ts").Lab} */
let db;
const owner = randomUUID();
before(async () => {
  db = await lab("many");
  await db.sql("insert into _spine_probe.accounts (id) values ($1)", [owner]);
});
after(() => db.close());

/** Notes to deliver, each with its event, in one transaction. @param {number} count */
const seed = (count) =>
  db.sql(
    `with n as (insert into _spine_probe.notes (owner_id, body) select $1, 'n' from generate_series(1, $2) returning id)
     insert into app.outbox_events (topic, op_key, subject_id) select 'probe.deliver', 'many:' || id, id from n`,
    [owner, count],
  );
const states = async () =>
  (
    await db.sql(
      "select state, count(*)::int as n from app.outbox_events where topic = 'probe.deliver' group by 1",
    )
  ).map((r) => `${Number(r.n)} ${String(r.state)}`);

const JOBS = 1000;
/** The worker with the most jobs in hand: a lease is signed with the process id. @param {import("../../../db/test/outbox-kit.ts").Running[]} workers */
async function busiest(workers) {
  const [most] = await db.sql(
    "select leased_by from app.outbox_events where state = 'leased' group by 1 order by count(*) desc limit 1",
  );
  const found = workers.find((w) => String(most?.leased_by).endsWith(`-${String(w.child.pid)}`));
  assert.ok(found, "a worker has jobs in hand");
  return found;
}
/** Forty events to idle workers: from each commit to the start of its effect, both on the database's clock, in ms. */
async function idleWaits() {
  for (let i = 0; i < 40; i++) {
    await seed(1);
    await pause(50 + Math.random() * 100);
  }
  assert.equal(await until(async () => (await states()).join() === `${JOBS + 40} done`), true);
  const rows = await db.sql(
    `select extract(epoch from e.created_at - o.created_at) * 1000 as ms from app.outbox_events o
     join _spine_probe.effects e using (op_key) order by o.created_at desc limit 40`,
  );
  const ms = rows.map((r) => Math.round(Number(r.ms))).sort((x, y) => x - y);
  return { median: ms[20], p95: ms[37], worst: ms[39] };
}
for (const count of [2, 4])
  test(`${count} workers, one killed in the middle: ${JOBS} jobs, each delivered exactly once`, async (t) => {
    await db.sql("delete from app.outbox_events");
    await db.sql("delete from _spine_probe.effects");
    const provider = await providerDouble({ delayMs: 20 });
    t.after(() => provider.close());
    await seed(JOBS);
    const begun = performance.now();
    const workers = Array.from({ length: count }, () =>
      startWorker(t, db.url, { PROBE_PROVIDER_URL: provider.url, OUTBOX_LEASE_MS: "2000" }),
    );
    assert.equal(await until(() => Promise.resolve(provider.posts() > JOBS / 3)), true);
    const victim = await busiest(workers);
    victim.child.kill("SIGKILL");
    const all = await until(async () => (await states()).join() === `${JOBS} done`, 40_000);
    const seconds = (performance.now() - begun) / 1000;
    assert.equal(all, true, (await states()).join());
    assert.equal(provider.posts(), JOBS, "calls to the supplier");
    const [seen] = await db.sql(
      `select (select count(*)::int from _spine_probe.effects) as effects,
        count(*) filter (where attempts > 1)::int as again from app.outbox_events`,
    );
    assert.equal(seen?.effects, JOBS);
    assert.ok(Number(seen.again) > 0, "the kill left jobs in hand");

    console.log(`${count} workers`, {
      jobsPerSecond: Math.round(JOBS / seconds),
      takenAgain: seen.again,
      idleWaitMs: await idleWaits(),
      load: loadavg()[0],
    });
    for (const w of workers) if (w !== victim) assert.equal(await w.stop(), 0);
  });
