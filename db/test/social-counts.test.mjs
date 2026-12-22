// VD-508, VD-509: counts never touch a hot row, are folded exactly once and repaired at night.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { loadavg } from "node:os";
import { after, before, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { adminClient } from "../testdb.mjs";
import { items, word, World } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Person} Person */
/** @typedef {import("../../apps/worker/dist/src/social/counts.js")} Counts */
/** @type {World} */
let w;
/** @type {Counts} */
let counts;
/** @type {Person} */
let creator;

before(async () => {
  w = await World.open("soccounts", "app.marks");
  counts = await import("../../apps/worker/dist/src/social/counts.js");
  creator = await w.person();
});
after(async () => {
  await w.close();
});

/** The public numbers of one target. @param {string} id */
const shown = async (id) => (await w.call(`GET /api/v1/public/counts?ids=${id}`)).body;

/** 50 random likes, follows and their opposites by one account. @param {Person} me @param {string[]} dramas @param {Map<string, Set<string>>} model */
async function randomMoves(me, dramas, model) {
  for (let move = 0; move < 50; move += 1) {
    const kind = Math.random() < 0.5 ? "like" : "follow";
    const key = `${dramas[Math.floor(Math.random() * dramas.length)] ?? ""}/${kind}`;
    const on = Math.random() < 0.6;
    const done = await w.call(`${on ? "PUT" : "DELETE"} /api/v1/me/dramas/${key}`, me);
    assert.equal(done.status, 200);
    const who = model.get(key) ?? new Set();
    model.set(key, who);
    if (on) who.add(me.id);
    else who.delete(me.id);
  }
}
/** Folds until told to stop, as the worker does. @param {AbortSignal} signal */
async function keepFolding(signal) {
  while (!signal.aborted) {
    await counts.foldCounts(w.work);
    await sleep(50);
  }
}

test("counts and lists agree after 1,000 random moves while the folder runs", async () => {
  /** @type {string[]} */
  const dramas = [];
  for (let n = 0; n < 5; n += 1) dramas.push((await w.drama(creator, 0)).id);
  const people = await Promise.all(Array.from({ length: 20 }, () => w.person()));
  /** @type {Map<string, Set<string>>} */
  const model = new Map();
  const moved = new AbortController();
  const folding = keepFolding(moved.signal);
  await Promise.all(people.map((me) => randomMoves(me, dramas, model)));
  moved.abort();
  await folding;
  await counts.foldCounts(w.work);
  for (const id of dramas) {
    const [likes, follows] = [
      model.get(`${id}/like`)?.size ?? 0,
      model.get(`${id}/follow`)?.size ?? 0,
    ];
    assert.partialDeepStrictEqual(items(await shown(id)), [{ likes, follows }]);
  }
  const [first] = people;
  assert.ok(first);
  const list = await w.call("GET /api/v1/me/follows", first);
  const expected = dramas.filter((id) => model.get(`${id}/follow`)?.has(first.id) === true);
  assert.deepEqual(
    items(list.body)
      .map((x) => word(x, "id"))
      .sort(),
    expected.sort(),
  );
  assert.equal(await counts.recount(w.work), 0, "the recount finds nothing to correct");
});

test("the nightly recount repairs a wrong number and keeps changes that are not folded yet", async () => {
  const [a, b, drama] = [await w.person(), await w.person(), await w.drama(creator, 0)];
  await w.call(`PUT /api/v1/me/dramas/${drama.id}/like`, a);
  await counts.foldCounts(w.work);
  await w.admin.query("update app.target_counts set n = 40 where target_id = $1", [drama.id]);
  await w.call(`PUT /api/v1/me/dramas/${drama.id}/like`, b);
  assert.equal(await counts.recount(w.work), 1);
  await counts.foldCounts(w.work);
  assert.partialDeepStrictEqual(items(await shown(drama.id)), [{ likes: 2 }]);
});

/** Folds without a pause and goes on after a killed connection. @param {AbortSignal} signal */
async function foldThroughKills(signal) {
  while (!signal.aborted) await counts.foldCounts(w.work).catch(() => sleep(5));
}

/** 100,000 changes in 100 steps; every fifth step kills one worker connection. Returns the kills. @param {string[]} targets */
async function addAndKill(targets) {
  let kills = 0;
  for (let n = 0; n < 100; n += 1) {
    await w.admin.query(
      "insert into app.count_deltas select t, 'shares', 1 from unnest($1::uuid[]) t, generate_series(1, 20)",
      [targets],
    );
    if (n % 5 !== 0) continue;
    // A login may end its own sessions; this one spares itself.
    const killed = await w
      .work((c) =>
        c.query(`select pg_terminate_backend(pid) from (select pid from pg_stat_activity
          where datname = current_database() and usename = current_user and pid <> pg_backend_pid() order by random() limit 1) x`),
      )
      .catch(() => ({ rowCount: 0 }));
    kills += killed.rowCount ?? 0;
  }
  return kills;
}

test("two folders and 20 hard kills: every change is counted exactly once, without a deadlock", async () => {
  const targets = Array.from({ length: 50 }, () => randomUUID());
  const done = new AbortController();
  const folders = [foldThroughKills(done.signal), foldThroughKills(done.signal)];
  const kills = await addAndKill(targets).finally(() => {
    done.abort();
  });
  await Promise.all(folders);
  await counts.foldCounts(w.work);
  /** @type {import("pg").QueryResult<{ n: number }>} */
  const totals = await w.admin.query(
    "select distinct n::int as n from app.target_counts where metric = 'shares' and target_id = any ($1)",
    [targets],
  );
  assert.deepEqual(totals.rows, [{ n: 2000 }]);
  assert.ok(kills >= 15, `${kills} kills hit a folder`);
  assert.equal(
    await w.count("select deadlocks n from pg_stat_database where datname = current_database()"),
    0,
  );
});

test("20,000 likes a second on one drama: no writer waits 50 ms for a lock", async () => {
  const drama = await w.drama(creator, 0);
  /** @type {import("pg").QueryResult<{ id: string }>} */
  const made = await w.admin.query(
    "insert into app.accounts (issuer, subject) select 'https://bulk.test', n::text from generate_series(1, 60000) n returning id",
  );
  const ids = made.rows.map((r) => r.id);
  const writers = await Promise.all(Array.from({ length: 4 }, () => writer()));
  const written = new AbortController();
  const folding = keepFolding(written.signal);
  const groups = Array.from({ length: 52 }, () => ids.splice(0, 1000));
  const singles = ids.map((id) => [id]);
  const [singles_per_s, batches_per_s] = await rate(writers, drama.id, singles)
    .then(async (first) => [first, await rate(writers, drama.id, groups)])
    .finally(async () => {
      written.abort();
      await Promise.all(writers.map((c) => c.end()));
    });
  await folding;
  await counts.foldCounts(w.work);
  console.log(
    JSON.stringify({
      evidence: "VD-508",
      batches_per_s,
      singles_per_s,
      writers: 4,
      load: loadavg()[0],
    }),
  );
  const folded = "select n from app.target_counts where target_id = $1 and metric = 'likes'";
  assert.equal(await w.count(folded, [drama.id]), 60000);
});

/** Likes a second: every writer takes the next group of accounts until none is left. @param {import("pg").Client[]} writers @param {string} drama @param {string[][]} groups */
async function rate(writers, drama, groups) {
  const total = groups.flat().length;
  const start = performance.now();
  await Promise.all(
    writers.map(async (c) => {
      for (let group = groups.pop(); group; group = groups.pop()) {
        await c.query(
          "insert into app.marks (account_id, target_id, kind) select x, $1, 'like' from unnest($2::uuid[]) x on conflict do nothing",
          [drama, group],
        );
      }
    }),
  );
  return Math.round((total / (performance.now() - start)) * 1000);
}
/** An administrator's connection that gives up after 50 ms on any lock, so one wait that long fails the test. */
async function writer() {
  const c = await adminClient(w.name);
  await c.query("set lock_timeout = '50ms'");
  return c;
}

test("while one folder holds changes, another one takes nothing and states no newer time", async () => {
  await counts.foldCounts(w.work);
  const id = randomUUID();
  await w.admin.query(
    "insert into app.count_deltas select $1, 'shares', 1 from generate_series(1, 1000)",
    [id],
  );
  const passed = async () =>
    (await w.admin.query("select passed_at from app.count_passes where name = 'fold'")).rows[0];
  const stated = await passed();
  const [ready, go] = [Promise.withResolvers(), Promise.withResolvers()];
  const dying = counts.foldCounts((fn) =>
    w.work(async (c) => {
      await fn(c);
      ready.resolve(null);
      await go.promise;
      throw new Error("killed");
    }),
  );
  await ready.promise;
  try {
    assert.equal(await counts.foldCounts(w.work), 0);
    assert.deepEqual(await passed(), stated);
  } finally {
    go.resolve(null);
    await assert.rejects(dying, /killed/u);
  }
  assert.equal(await counts.foldCounts(w.work), 1000);
});
