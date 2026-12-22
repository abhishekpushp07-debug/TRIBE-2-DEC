// VD-501: many phones share one commit; what was acknowledged is stored, also when the API process is killed; and the bounds.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ticket, beacon, send, state } from "../../../db/test/beacon-lab.ts";
import { adminOf, boot, wait, uuid, rowOf, rowsOf, built } from "../../../db/test/drama-lab.ts";

test("the phone gets its answer only after the commit, and many phones share one", async (t) => {
  const lock = await adminOf();
  t.after(() => lock.end());
  await lock.query("begin");
  await lock.query("lock table app.watch_events in share mode");
  const viewers = Array.from({ length: 60 }, () => uuid());
  /** @type {number[]} */
  const answered = [];
  const all = viewers.map((v) =>
    send(ticket(v), [beacon()]).then((r) => {
      answered.push(r.status);
      return r.status;
    }),
  );
  await wait(400);
  assert.deepEqual(answered, [], "nothing is acknowledged while the write waits");
  await lock.query("commit");
  assert.ok((await Promise.all(all)).every((s) => s === 200));
  const { n, commits } = await rowOf(
    "select count(*)::int n, count(distinct at)::int commits from app.watch_events where viewer_id = any($1)",
    [viewers],
  );
  assert.equal(n, 60);
  assert.ok(commits <= 10, `${String(commits)} commits for 60 phones`);
});

test("a database that does not answer gives 503 with a wait, and the resend counts once", async (t) => {
  const lock = await adminOf();
  t.after(() => lock.end());
  await lock.query("begin");
  await lock.query("lock table app.watch_events in access exclusive mode");
  const viewer = uuid();
  const one = beacon();
  const r = await send(ticket(viewer), [one]);
  assert.equal(r.status, 503);
  const later = Number(r.headers.get("retry-after"));
  assert.ok(later >= 5 && later <= 30);
  await lock.query("rollback");
  assert.equal((await send(ticket(viewer), [one])).status, 200);
  assert.deepEqual(await state(viewer), [{ position_ms: 5000, finished: false }]);
});

/** A buffer whose writes end when the test says so. */
async function buffer(patience = 4000) {
  const { Intake } = await built("apps/api/dist/src/drama/watch/intake.js");
  /** @type {{ rows: number, ok: () => void }[]} */
  const writes = [];
  const count = { open: 0, most: 0 };
  /** @param {any} batch */
  const write = async (batch) => {
    count.most = Math.max(count.most, ++count.open);
    await new Promise((/** @type {(end?: unknown) => void} */ ok) => {
      writes.push({ rows: batch.beacons.length, ok });
    });
    count.open--;
  };
  const intake = new Intake(write, patience);
  const row = Object.freeze({});
  /** @type {(n: number) => Promise<unknown>} */
  const add = (n) => intake.add({ beacons: Array(n).fill(row), signals: [], cards: [] });
  return { writes, count, add };
}

test("the buffer writes after 100 ms or 1,000 rows, two writes at once and never more", async () => {
  const { writes, count, add } = await buffer();
  const from = performance.now();
  const first = add(1);
  while (writes.length === 0) await wait(5);
  const waited = performance.now() - from;
  assert.ok(waited >= 90 && waited < 400, `${waited} ms`);
  writes[0]?.ok();
  await first;
  const many = Array.from({ length: 200 }, () => add(20));
  await wait(150);
  assert.equal(count.most, 2);
  for (const { rows } of writes.slice(1)) assert.ok(rows >= 1000 && rows <= 1020, `${rows} rows`);
  const pump = setInterval(() => {
    for (const w of writes) w.ok();
  }, 5);
  await Promise.all(many);
  clearInterval(pump);
  assert.equal(count.most, 2);
});

test("above its bound the buffer turns calls away and the phone keeps its records; a failed write is said to be failed", async () => {
  const { writes, add } = await buffer();
  const calls = Array.from({ length: 600 }, () => add(20));
  const pump = setInterval(() => {
    for (const w of writes) w.ok();
  }, 5);
  const ends = (await Promise.allSettled(calls)).map((end) => end.status);
  clearInterval(pump);
  const taken = ends.filter((status) => status === "fulfilled").length;
  assert.ok(taken * 20 >= 8000 && taken < 600, `${taken} of 600 calls taken`);
  const { Intake } = await built("apps/api/dist/src/drama/watch/intake.js");
  const broken = new Intake(() => Promise.reject(new Error("down")));
  await assert.rejects(broken.add({ beacons: [{}], signals: [], cards: [] }));
});

test("one ticket may send 120 records a minute; other phones behind the same address go on", async () => {
  const text = ticket();
  const twenty = () => Array.from({ length: 20 }, () => beacon());
  /** @type {number[]} */
  const codes = [];
  for (let i = 0; i < 8; i++) codes.push((await send(text, twenty())).status);
  assert.deepEqual(codes, [200, 200, 200, 200, 200, 200, 429, 429]);
  const r = await send(text, [beacon()]);
  assert.ok(
    Number(r.headers.get("retry-after")) >= 1 && Number(r.headers.get("retry-after")) <= 60,
  );
  assert.equal((await send(ticket(), twenty())).status, 200);
  const small = ticket(uuid(), { beacons: 3 });
  assert.equal((await send(small, [beacon(), beacon()])).status, 200);
  assert.equal(
    (await send(small, [beacon(), beacon()])).status,
    429,
    "the day limit is in the ticket",
  );
});

test("nobody waits in the buffer without end: a call that is too old is turned away and never written", async () => {
  const { writes, add } = await buffer(100);
  const full = [add(1000), add(1000)];
  const late = add(20).then(
    () => "written",
    (/** @type {unknown} */ error) => String(error),
  );
  await wait(150);
  for (const w of writes) w.ok();
  assert.match(await late, /PLAYBACK_UNAVAILABLE/u);
  await Promise.all(full);
  assert.equal(writes.length, 2);
});

/** @param {string} share */
const stored = async (share) =>
  (await rowsOf("select id from app.watch_events where share = $1", [share])).map(
    (/** @type {any} */ r) => String(r.id),
  );

test("SIGTERM: 900 waiting records are written and answered before the process ends", async () => {
  const soft = await boot();
  const twenty = () => Array.from({ length: 20 }, () => beacon({ share: "soft" }));
  const sent = Array.from({ length: 45 }, () => send(ticket(), twenty(), { at: soft }));
  const ends = Promise.allSettled(sent);
  await wait(60);
  soft.proc.kill("SIGTERM");
  const answered = (await ends).filter((end) => end.status === "fulfilled" && end.value.ok).length;
  assert.equal(await soft.exited, 0);
  assert.ok(answered > 0);
  assert.equal((await stored("soft")).length, answered * 20);
});

test("a hard kill loses nothing that was acknowledged", async () => {
  /** @type {string[]} */
  const acknowledged = [];
  /** @param {Awaited<ReturnType<typeof boot>>} at */
  const phone = async (at) => {
    for (;;) {
      const mine = [beacon({ share: "hard" }), beacon({ share: "hard" })];
      const [end] = await Promise.allSettled([send(ticket(), mine, { at })]);
      if (end.status === "rejected") return;
      if (end.value.ok) acknowledged.push(...mine.map((b) => String(b.id)));
    }
  };
  for (let round = 0; round < 5; round++) {
    const hard = await boot();
    const phones = Array.from({ length: 10 }, () => phone(hard));
    await wait(200 + Math.random() * 300);
    hard.proc.kill("SIGKILL");
    await Promise.all(phones);
  }
  const all = new Set(await stored("hard"));
  assert.ok(acknowledged.length > 50, `${acknowledged.length} acknowledged`);
  assert.equal(acknowledged.filter((id) => !all.has(id)).length, 0);
});
