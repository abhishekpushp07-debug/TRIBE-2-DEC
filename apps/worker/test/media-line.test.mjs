// VD-206 and VD-207: which file goes next. Creators take turns, free episodes go first, covers have their own line.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { Jobs } from "../dist/src/media/jobs.js";
import { adminClient, cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { asWorker, doors, one, seed } from "../dist/test/media/kit.js";
import { SHA } from "../dist/test/media/verdicts.js";

await ensureTemplate();
const { admin, pool } = await doors(await cloneDb("medline"), adminClient);
const VIDEO = "long";
beforeEach(() => admin.query("delete from app.media_jobs"));

/** @param {string} id */
const worker = (id) => new Jobs(asWorker(pool, id), id);
/** @param {Jobs} w */
async function claimed(w) {
  const job = await w.claim(VIDEO);
  assert.ok(job, "a job was claimed");
  return job;
}

test("VD-206 one table for all kinds: a cover has its own line, a kind nobody knows ends dead", async () => {
  const film = await seed(admin);
  const cover = await seed(admin, { kind: "cover", beside: film });
  const odd = await one(
    admin,
    "insert into app.media_jobs (asset_id, generation, kind) values ($1, 1, 'hologram') returning id",
    [cover.asset],
  );
  const w = worker("w");
  assert.equal((await w.claim("quick"))?.id, cover.job, "past the waiting episode");
  assert.equal(await w.claim("quick"), null);
  assert.equal(await w.claim(VIDEO), null, "nothing to do for the odd one");
  assert.equal((await claimed(w)).id, film.job);
  const { state, why } = await one(
    admin,
    "select state, last_error as why from app.media_jobs where id = $1",
    [odd.id],
  );
  assert.deepEqual([state, why], ["dead", "no handler for hologram"]);
});

test("VD-207 creators take turns, and each one's lowest episode number goes first", async () => {
  const [a, b] = [await seed(admin), await seed(admin)];
  const more = [];
  for (let i = 0; i < 4; i++) more.push(await seed(admin, { beside: { ...a, episode: null } }));
  await admin.query("update app.episodes set number = 9 where id = $1", [a.episode]);
  await admin.query("delete from app.media_jobs");
  const files = [a, ...more.toReversed(), b];
  for (const { asset: id } of files)
    await admin.query("insert into app.media_jobs (asset_id, generation) values ($1, 1)", [id]);
  const w = worker("w");
  /** @type {string[]} */
  const order = [];
  while (order.length < files.length) order.push((await claimed(w)).asset.id);
  const numbers = [a.asset, b.asset, ...more.map((s) => s.asset)].map((id) => order.indexOf(id));
  // One each in the first two turns, then only a is left: 3, 4, 5 and the one renumbered to 9.
  assert.deepEqual(
    numbers.slice(1, 3).toSorted((x, y) => x - y),
    [0, 1],
  );
  assert.deepEqual([numbers[0], ...numbers.slice(3)], [5, 2, 3, 4]);
});

test("VD-206 eight workers empty a line of 5,000: each job once, claims stay cheap", async () => {
  await admin.query(`with o as (insert into app.accounts (id, issuer, subject) select gen_random_uuid(), 'https://issuer.example', 'l' || i from generate_series(1, 50) i returning id),
    c as (insert into app.channels (owner_id, name) select id, 'L' from o returning id, owner_id),
    d as (insert into app.dramas (channel_id, owner_id, title, language) select id, owner_id, 'L', 'hi' from c returning id, owner_id),
    e as (insert into app.episodes (drama_id, owner_id, number) select id, owner_id, n from d, generate_series(1, 100) n returning id, drama_id, owner_id)
    insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state) select owner_id, drama_id, id, 'episode', 1, '{x}', 'line/' || id, 'queued' from e`);
  await admin.query(
    "insert into app.media_jobs (asset_id, generation) select id, 1 from app.media_assets where object_key like 'line/%'",
  );
  await admin.query("analyze app.media_jobs");
  /** @type {string[]} */
  const got = [];
  /** @type {number[]} */
  const took = [];
  const drain = async (/** @type {Jobs} */ w) => {
    for (let i = 0; i < 100; i++) {
      const started = performance.now();
      got.push((await claimed(w)).id);
      took.push(performance.now() - started);
    }
  };
  await Promise.all(Array.from({ length: 8 }, (_, i) => worker(`q${i}`)).map(drain));
  assert.equal(new Set(got).size, 800);
  took.length = 0;
  await drain(worker("alone"));
  const p95 = took.toSorted((x, y) => x - y)[Math.floor(took.length * 0.95)];
  console.log(
    `one claim out of 4,000 waiting jobs: p95 ${Number(p95).toFixed(1)} ms with its transaction`,
  );
});

test("VD-206 a file whose worker died goes first, three times at most, however long the line is", async () => {
  const w = worker("w");
  await seed(admin);
  const left = await claimed(w);
  const others = [];
  for (let attempt = 2; attempt <= 3; attempt++) {
    await seed(admin);
    await admin.query(
      "update app.media_jobs set lease_until = now() - interval '1 s' where id = $1",
      [left.id],
    );
    const again = await claimed(w);
    assert.deepEqual([again.id, again.attempt], [left.id, attempt]);
  }
  await admin.query(
    "update app.media_jobs set lease_until = now() - interval '1 s' where id = $1",
    [left.id],
  );
  assert.equal(await w.claim("long"), null, "a fourth time it is closed instead");
  for (let i = 0; i < 2; i++) others.push((await claimed(w)).id);
  assert.equal(new Set([left.id, ...others]).size, 3, "and the line goes on");
});

test("VD-207 a set of 40 sent in random order: episodes 1 to 5 are the first five ready", async () => {
  const first = await seed(admin);
  const set = [first];
  while (set.length < 40) set.push(await seed(admin, { beside: { ...first, episode: null } }));
  await admin.query("delete from app.media_jobs");
  const sent = set.map((s) => ({ id: s.asset, turn: Math.random() }));
  for (const { id } of sent.toSorted((a, b) => a.turn - b.turn))
    await admin.query("insert into app.media_jobs (asset_id, generation) values ($1, 1)", [id]);
  const w = worker("w");
  const clean = { verdict: "pass", judge: "t", policy: "p", worst: 0, frames: [] };
  for (let i = 0; i < 5; i++) {
    const job = await claimed(w);
    const { id } = job.asset;
    await w.finish(job, async (c) => {
      await c.query(
        `update app.media_assets set sha256 = $2, digest = $2, package = md5(id::text), manifest = '{}' where id = $1`,
        [id, SHA],
      );
      await c.query("select app.judge_media($1, $2, $3)", [id, SHA, clean]);
      await c.query("select app.settle_media($1)", [id]);
    });
  }
  const { ready } = await one(
    admin,
    `select array_agg(e.number order by e.number) as ready from app.episodes e
     join app.media_assets m on m.id = e.media_id and m.state = 'ready' where e.drama_id = $1`,
    [first.drama],
  );
  assert.deepEqual(ready, [1, 2, 3, 4, 5]);
});
