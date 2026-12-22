// VD-704: from the decision to the purge event, measured; the file stays sealed for 180 days, longer under a legal hold.
import assert from "node:assert/strict";
import { loadavg } from "node:os";
import { after, before, test } from "node:test";
import { TestClock, systemClock } from "@tribe/policy";
import { lab } from "../../../db/test/safety-kit.ts";
import { Outbox } from "../dist/src/outbox.js";
import * as safety from "../dist/src/safety/index.js";

/** @type {import("../../../db/test/safety-kit.ts").Lab} */
let db;
const OPTIONS = { leaseMs: 30_000, batch: 50, maxAttempts: 1, backoffMs: 1 };
// The play lane's trigger (0024) writes the purge event. Until it is in this tree, a stand-in of the same shape does.
const STAND_IN = `create function app.drama_left() returns trigger language plpgsql security definer set search_path = '' as $$
  begin insert into app.outbox_events (topic, op_key, subject_id) values ('edge.purge', 'edge.purge:' || gen_random_uuid(), old.id); return null; end $$;
  create trigger drama_left after update of state, held on app.dramas for each row
    when (old.state = 'published' and not old.held and new.held) execute function app.drama_left()`;
before(async () => {
  db = await lab("takedown");
  assert.equal(await db.has("app.restrictions"), true, "the restrictions table exists");
  const [r] = await db.admin("select to_regproc('app.drama_left') is null as missing");
  if (r?.missing === true) await db.admin(STAND_IN);
});
after(() => db.close());
/** @param {string} id @param {string} [effect] */
const restrict = async (id, effect = "removal") =>
  (
    await db.worker("select app.restrict('drama', $1, $2, 'match', 'copyright', null) as id", [
      id,
      effect,
    ])
  )[0]?.id;

test("a takedown makes one purge event, and a worker holds it within a second of the commit", async () => {
  // An Outbox takes only the topics it has handlers for.
  const handlers = { "edge.purge": { apply: () => Promise.resolve() } };
  const ob = new Outbox(db.workers, systemClock, "w-purge", handlers, OPTIONS);
  const waits = [];
  for (let i = 0; i < 20; i++) {
    const d = await db.drama();
    await restrict(d.id, "hold");
    const committed = performance.now();
    let jobs = await ob.claim();
    while (jobs.length === 0) {
      await new Promise((ok) => setTimeout(ok, 100)); // the worker's own poll (OUTBOX_POLL_MS)
      jobs = await ob.claim();
    }
    waits.push(performance.now() - committed);
    await restrict(d.id, "hold"); // a second reason on a hidden drama
    const all = await db.admin(
      "select 1 from app.outbox_events where topic = 'edge.purge' and subject_id = $1",
      [d.id],
    );
    assert.deepEqual([jobs.length, jobs[0]?.topic, all.length], [1, "edge.purge", 1]);
  }
  const sorted = waits.sort((a, b) => a - b).map((ms) => Math.round(ms));
  console.log("takedown, commit to event in a worker's hands, ms", {
    median: sorted[10],
    worst: sorted[19],
    load: loadavg()[0],
  });
  assert.ok(Number(sorted[19]) < 1000);
});

test("sealed files go after 180 days, not a day sooner, never under a legal hold, never after a lift", async () => {
  const [gone, kept, back, onHold] = [
    await db.drama(),
    await db.drama(),
    await db.drama(),
    await db.drama(),
  ];
  for (const d of [gone, kept]) await restrict(d.id);
  await db.worker("select app.lift($1, 'TEST')", [await restrict(back.id)]);
  await restrict(onHold.id, "hold");
  const boss = await db.staff("admin");
  const [h] = await db.as(
    boss.id,
    "select app.legal_hold('drama', $1, 'court file', current_date + 90) as id",
    [kept.id],
  );
  /** @type {string[]} */
  const removed = [];
  /** @param {string} prefix */
  const remove = (prefix) => Promise.resolve(void removed.push(prefix));
  /** @param {number} days */
  const at = async (days) => {
    const clock = new TestClock(new Date(Date.now() + days * 86_400_000));
    const ob = new Outbox(db.workers, clock, "w-seal", {}, OPTIONS);
    await safety.eraseSealed(ob, clock, remove);
    const rows = await db.admin(
      "select drama_id from app.media_assets where state = 'expired' group by 1",
    );
    return rows.map((r) => r.drama_id);
  };
  assert.deepEqual(await at(179), []);
  assert.deepEqual(await at(181), [gone.id]);
  // The master and the package of each of the six episodes, and nothing of another drama.
  assert.equal(removed.length, 12);
  assert.equal(removed.filter((p) => p.startsWith(`p/${gone.id}/`)).length, 6);
  await at(181);
  assert.equal(removed.length, 12, "a second round removes nothing again");
  await db.as(boss.id, "select app.legal_hold_end($1)", [h?.id]);
  assert.deepEqual((await at(181)).sort(), [gone.id, kept.id].sort());
});

test("a store that fails leaves the row for the next round", async () => {
  const d = await db.drama();
  await restrict(d.id);
  const clock = new TestClock(new Date(Date.now() + 181 * 86_400_000));
  const ob = new Outbox(db.workers, clock, "w-fail", {}, OPTIONS);
  await assert.rejects(
    safety.eraseSealed(ob, clock, () => Promise.reject(new Error("store down"))),
  );
  const rows = await db.admin(
    "select 1 from app.media_assets where drama_id = $1 and state = 'ready'",
    [d.id],
  );
  assert.equal(rows.length, 6);
});
