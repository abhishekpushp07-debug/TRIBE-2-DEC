// VD-402.07 (plan 07, ruling 4): the views on a card are people who saw three seconds, once for each episode and day; never
// starts, and never more than a minute behind the counts.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { cardsIn, openCards, shared } from "./card-lab.ts";
import { only } from "./drama.ts";
import { plant, times } from "./feed-world.ts";
import { EdgeMinute } from "./edge-minute.ts";
import { foldCounts, recount } from "../../apps/worker/dist/src/social/counts.js";
import { roll } from "../../apps/worker/dist/src/watch/rollup.js";

const { app, apis } = await openCards("card_views", {});
after(() => app.close());
/** The worker folds the counts this often. */
const FOLD_S = 3;
/** @type {import("./card-lab.ts").Known} */
let known;
before(async () => {
  const [id = "", beside = ""] = await plant(
    app.s,
    times(12, (i) => ({ channel: app.channel(i), minutes: 90 + i })),
  );
  const title = "Neel Mahal";
  await app.s.seed("update app.dramas set title = $2 where id = $1", [id, title]);
  const { handle } = only(
    await app.s.seed("select handle from app.handles where channel_id = $1", [app.channel(0)]),
  );
  known = { id, title, handle, beside };
  await app.build(0);
});

/** One transaction of the worker. @type {import("../../apps/worker/dist/src/social/counts.js").Work} */
async function work(fn) {
  const c = await app.s.worker.connect();
  try {
    await c.query("begin; select set_config('try.worker_id', 'w-1', true)");
    const value = await fn(c);
    await c.query("commit");
    return value;
  } finally {
    c.release();
  }
}
/** The people `from` to `to` each start episode 1 of the drama once more, an hour ago, and stay for this many milliseconds. */
const start = (/** @type {number[]} */ [from, to], /** @type {number} */ watched) =>
  app.s.seed(
    `insert into app.watch_events (day, happened, at, id, viewer_id, episode_id, play, watched_ms, played_ms, from_ms, to_ms, start_ms, stall_ms, source, first, outcome)
     select ((now() - interval '1 hour') at time zone 'Asia/Kolkata')::date, now() - interval '1 hour', now() - interval '1 hour', gen_random_uuid(), md5('v' || n)::uuid, e.id,
       $4::int, $4::int, $4::int, 0, $4::int, 400, 0, 'feed', 'feed', 'left'
     from generate_series($2::int, $3::int) n, app.episodes e where e.drama_id = $1 and e.number = 1`,
    [known.id, from, to, watched],
  );
/** Counts what has come in, from three hours ago. */
async function count() {
  await app.s.seed(
    "update app.watch_rolls set done_to = now() - interval '3 hours', span_s = 1800",
  );
  while (await roll(app.s.worker, "w-1"));
}
const views = (/** @type {string} */ text) =>
  cardsIn(text)
    .filter(({ id }) => id === known.id)
    .map((card) => card.views);

test("VD-402.07 10,000 starts with 4,000 views: every card says 4,000 within 60 seconds of the count, as a recount does", async (t) => {
  const paths = Object.values(shared(known));
  const edge = new EdgeMinute(apis[0]?.url ?? "");
  await edge.warm(paths);
  await start([1, 4000], 5000);
  await start([1, 4000], 1000); // the same people once more
  await start([4001, 6000], 2999);
  await count();
  const day = only(
    await app.s.seed(
      "select sum(starts)::int as number, sum(views)::int as n from app.episode_days where drama_id = $1",
      [known.id],
    ),
  );
  assert.deepEqual([day.number, day.n], [10_000, 4000]);
  await foldCounts(work);
  const { last, texts } = await edge.minuteAfter(paths, (text) =>
    views(text).some((n) => n !== 4000),
  );
  t.diagnostic(
    `another number was last seen after ${last} s, and the worker waits up to ${FOLD_S} s`,
  );
  assert.ok(last + FOLD_S < 60);
  assert.deepEqual(texts.flatMap(views), Array(paths.length).fill(4000));
  assert.equal(await recount(work), 0, "nothing to repair");
});

test("VD-402.07 a view is added once: not for the same person on the same day, and a wrong number is put right in the night", async () => {
  await start([1, 4000], 9000);
  await start([5001, 5010], 3000);
  await count();
  await foldCounts(work);
  const said = async () => {
    const read = "select n::int from app.target_counts where target_id = $1 and metric = 'views'";
    return only(await app.s.as(null, read, [known.id])).n;
  };
  assert.equal(await said(), 4010);
  await app.s.seed("update app.target_counts set n = 9999 where target_id = $1", [known.id]);
  assert.equal(await recount(work), 1);
  assert.equal(await said(), 4010);
});
