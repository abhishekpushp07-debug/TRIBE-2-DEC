// VD-307: a hidden, held or replaced episode moves its files and is refused at the edge within 60 s.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  edgeHandlers,
  openPurge,
  openEdge,
  seed,
  asCreator,
  events,
  packages,
  hour,
  status,
  engine,
  refusedAfter,
  stepped,
} from "../../../db/test/purge-lab.ts";
import {
  FILES,
  SUPPLIERS,
  edgeEnv,
  openDouble,
  store,
  putFiles,
} from "../../../db/test/edge-lab.ts";
import { worker, admin, asWorker, newAccount } from "../../../db/test/drama-lab.ts";
import { newDrama, wait, rowsOf } from "../../../db/test/drama-lab.ts";

const STOP =
  "update app.channels c set state = $2 from app.dramas d where d.id = $1 and c.id = d.channel_id";
/** @param {any} x @param {string} state */
const stopped = (x, state) => asWorker(STOP, [x.id, state]);
const FIRST = [0, 1];
const LAST = [5, 6];
const ALL = [0, 6];
/** Whose files move, of six episodes. @type {[string, number[], (x: any) => Promise<unknown>][]} */
const ways = [
  [
    "the creator hides an episode", // one of the first five only after the later ones (TR003)
    LAST,
    (x) => asCreator("update app.episodes set state = 'hidden' where id = $1", [x.episodes[5].id]),
  ],
  [
    "the platform holds an episode",
    FIRST,
    (x) => admin.query("update app.episodes set held = true where id = $1", [x.episodes[0].id]),
  ],
  [
    "the platform removes an episode",
    FIRST,
    (x) =>
      admin.query("update app.episodes set state = 'removed' where id = $1", [x.episodes[0].id]),
  ],
  [
    "the file is judged again and blocked",
    FIRST,
    (x) =>
      admin.query(
        "update app.media_assets set state = 'rejected', reason = 'NUDITY' where package = $1",
        [x.episodes[0].package],
      ),
  ],
  [
    "the creator hides the drama",
    ALL,
    (x) => asCreator("update app.dramas set state = 'hidden' where id = $1", [x.id]),
  ],
  [
    "the platform holds the drama",
    ALL,
    (x) => admin.query("update app.dramas set held = true where id = $1", [x.id]),
  ],
  ["the channel is suspended", ALL, (x) => stopped(x, "suspended")],
  ["the channel is closed", ALL, (x) => stopped(x, "closed")],
];
/** @param {any[]} episodes */
const names = (episodes) => episodes.map((e) => String(e.package));

test("every way out of the public state gives the files a new address and one event, in the same transaction", async () => {
  for (const [name, [from, to], leave] of ways) {
    const own = name.startsWith("the channel"); // the others are dramas of one creator
    const x = await (own ? newDrama((await newAccount()).id) : seed());
    await leave(x);
    const now = await packages(x.id);
    const [old, moved] = [names(x.episodes.slice(from, to)), now.slice(from, to)];
    const [event, ...more] = await events(x.id);
    assert.equal(more.length, 0, name);
    assert.deepEqual(
      event.payload.moves,
      Object.fromEntries(old.map((p, i) => [p, moved[i]])),
      name,
    );
    for (const p of moved) {
      assert.match(p, /^[0-9a-f]{32}$/u, name);
      assert.ok(!old.includes(p), name);
    }
    const rest = (/** @type {string[]} */ all) =>
      all.filter((_, i) => i < Number(from) || i >= Number(to));
    assert.deepEqual(rest(now), rest(names(x.episodes)), name);
  }
});

test("a new package on a released episode deletes the old one; other edits and drafts make no event", async () => {
  const x = await seed({ drafts: 1 });
  const [one] = x.episodes;
  await admin.query("update app.media_assets set package = $2 where package = $1", [
    one.package,
    "f".repeat(32),
  ]);
  assert.deepEqual(
    (await events(x.id)).map((/** @type {any} */ e) => e.payload.moves),
    [{ [one.package]: null }],
  );
  await asCreator("update app.episodes set title = 'x' where drama_id = $1", [x.id]);
  await asCreator(
    "update app.episodes set season = 2, state = 'scheduled', release_at = now() + interval '1 day' where drama_id = $1 and number = 7",
    [x.id],
  );
  await asCreator("update app.dramas set title = 'x', completed = true where id = $1", [x.id]);
  assert.equal((await events(x.id)).length, 1);
  await admin.query("begin");
  await admin.query("update app.dramas set state = 'hidden' where id = $1", [x.id]);
  assert.equal((await events(x.id)).length, 2);
  await admin.query("rollback");
  assert.equal((await events(x.id)).length, 1, "a rolled back hide leaves nothing");
});

test("an episode hidden inside a drama that nobody can see moves nothing; a removal by the platform always does", async () => {
  const x = await seed();
  await asCreator("update app.dramas set state = 'hidden' where id = $1", [x.id]);
  const before = await packages(x.id);
  await asCreator("update app.episodes set state = 'hidden' where id = $1", [x.episodes[5].id]);
  assert.deepEqual(await packages(x.id), before);
  assert.equal((await events(x.id)).length, 1, "the drama's own takedown");
  await admin.query("update app.episodes set held = true where id = $1", [x.episodes[4].id]);
  assert.equal((await events(x.id)).length, 2);
  assert.notEqual((await packages(x.id))[4], before[4]);
});

test("the API's login cannot move an address, write a purge or touch the block list by hand", async () => {
  const x = await seed();
  /** @type {[string, string[]][]} */
  const tries = [
    ["update app.media_assets set package = null where drama_id = $1", [x.id]],
    ["select app.reseal($1, null)", [x.id]],
    [
      "insert into app.outbox_events (topic, op_key) values ('edge.purge', 'edge.purge:by-hand')",
      [],
    ],
    ["insert into app.pass_blocks (viewer_id, case_ref, reason) values ($1, 'C', 'SPITE')", [x.id]],
    ["update app.pass_blocks set until = now()", []],
    ["delete from app.pass_blocks", []],
    ["insert into app.edge_blocks (kind, name, until) values ('drama', $1, now())", [x.id]],
    ["select * from app.edge_blocks", []],
  ];
  for (const [sql, args] of tries)
    await assert.rejects(asCreator(sql, args), { code: "42501" }, sql);
});

test("commit to refused: a warm playlist and segment stop at both suppliers, and the files wait at the new address", async () => {
  for (const supplier of SUPPLIERS) {
    const env = await edgeEnv(supplier);
    const edge = await openDouble(env);
    const x = await seed();
    await putFiles(x);
    const signed = openEdge(env)(`p/${String(x.id)}/`, hour());
    const old = FILES.map((f) => `${String(x.episodes[5].package)}/${f}`);
    assert.deepEqual(
      await Promise.all(old.map((f) => status(signed, f))),
      old.map(() => 200),
      supplier,
    );
    const stop = engine(edgeHandlers({ purge: openPurge(env), store, pool: worker }));
    await asCreator("update app.dramas set state = 'hidden' where id = $1", [x.id]);
    const took = await refusedAfter(async () =>
      (await Promise.all(old.map((f) => status(signed, f)))).every((s) => s !== 200),
    );
    console.log(JSON.stringify({ evidence: "VD-307", supplier, commit_to_refused_ms: took }));
    await wait(200);
    await stop();
    const now = (await packages(x.id))[5];
    assert.equal(
      await status(signed, `${String(now)}/master.m3u8`),
      200,
      "the owner's copy lives on at its new address",
    );
    const [first, second] = await rowsOf(
      "select state, run_after > now() + interval '20 seconds' as later, payload from app.outbox_events where topic = 'edge.purge' and subject_id = $1 order by created_at",
      [x.id],
    );
    assert.equal(first.state, "done");
    assert.equal(second.later, true, "one more sweep, for a file on its way into the cache");
    assert.ok(Object.values(second.payload.moves).every((to) => to === null));
    await edge.close();
  }
});

/** The first episode's files lie where the database says, and nowhere else. @param {any} x */
const firstMoved = async (x) => {
  const [now] = await packages(x.id);
  assert.equal((await store.list(`p/${String(x.id)}/${String(now)}/`)).length, FILES.length);
  assert.equal((await store.list(`p/${String(x.id)}/${String(x.episodes[0].package)}/`)).length, 0);
};

test("a purge is retried until it is done, and nothing is lost on the way", async () => {
  const env = await edgeEnv("cloudfront");
  const x = await seed();
  await putFiles(x);
  await admin.query("update app.outbox_events set state = 'done' where state = 'queued'");
  await admin.query("update app.episodes set held = true where id = $1", [x.episodes[0].id]);
  await admin.query("update app.outbox_events set state = 'done' where topic = 'edge.block'");
  const handlers = edgeHandlers({ purge: openPurge(env), store, pool: worker });
  const { outbox, clock } = stepped(handlers, { batch: 5, maxAttempts: 2 });
  for (let i = 0; i < 9; i++) {
    const [job] = await outbox.claim();
    assert.notEqual(job, undefined, `attempt ${i + 1}: never more than a minute and a half apart`);
    assert.equal(
      await outbox.process(job),
      "retry",
      "an edge that is down never makes the job dead",
    );
    clock.advance(90_000);
  }
  const edge = await openDouble(env);
  const [job] = await outbox.claim();
  assert.equal(await outbox.process(job), "done");
  assert.equal(edge.stats.purges, 1);
  await edge.close();
  await firstMoved(x);
});

test("two takedowns in a row, worked in the wrong order: the files end where the database says", async () => {
  const env = await edgeEnv("cloudfront");
  const edge = await openDouble(env);
  const x = await seed();
  await putFiles(x);
  await admin.query("update app.outbox_events set state = 'done' where state = 'queued'");
  for (const state of ["hidden", "published", "hidden"])
    await admin.query("update app.dramas set state = $2 where id = $1", [x.id, state]);
  await admin.query("update app.outbox_events set state = 'done' where topic = 'edge.block'");
  const handlers = edgeHandlers({ purge: openPurge(env), store, pool: worker });
  const { outbox, clock } = stepped(handlers, { batch: 5, maxAttempts: 5 });
  const jobs = await outbox.claim();
  const old = String(x.episodes[0].package);
  const first = jobs.find((/** @type {any} */ job) => old in job.payload.moves);
  const second = jobs.find((/** @type {any} */ job) => job !== first);
  assert.equal(await outbox.process(second), "retry", "its files have not arrived yet");
  assert.equal(await outbox.process(first), "done");
  clock.advance(90_000);
  const again = (await outbox.claim()).find((/** @type {any} */ job) => job.id === second.id);
  assert.equal(await outbox.process(again), "done");
  for (const name of await packages(x.id))
    assert.equal((await store.list(`p/${String(x.id)}/${String(name)}/`)).length, FILES.length);
  await edge.close();
});

test("with a store and no edge yet, a takedown still moves the files", async () => {
  const x = await seed();
  await putFiles(x);
  await admin.query("update app.outbox_events set state = 'done' where state = 'queued'");
  await admin.query("update app.dramas set held = true where id = $1", [x.id]);
  const handlers = edgeHandlers({ purge: null, store, pool: worker });
  const { outbox } = stepped(handlers, { batch: 5, maxAttempts: 5 });
  for (const job of await outbox.claim()) assert.equal(await outbox.process(job), "done");
  await firstMoved(x);
});
