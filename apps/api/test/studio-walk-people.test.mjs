// VD-612.05, .06, .07, .09, .10, .11: the steps from episode to episode, the wall at each place it stood, the week people began.
import assert from "node:assert/strict";
import { test } from "node:test";
import { crowd, page, resend, signals, walkAll } from "../../../db/test/walk-lab.ts";
import { creator, now } from "../../../db/test/roll-lab.ts";
import { admin, asActor, newDrama, rowOf } from "../../../db/test/drama-lab.ts";

const range = (/** @type {number} */ n) => Array.from({ length: n }, (_, i) => i + 1);
const person = "md5('p' || i)::uuid";
/** Everybody watches the episodes from the first to his last one, a minute each. `last` is his last one by his number i. */
const walkers = (/** @type {number} */ people, /** @type {string} */ last, back = 0) =>
  crowd(
    `select ${person}, n, ${String(back * 1440 + 150)} - n, case n when 1 then 'feed' else 'next' end, 'feed', 5000 from generate_series(1, ${String(people)}) i, generate_series(1, ${last}) n`,
  );
const at = (/** @type {any} */ answer) =>
  answer.episodes.map((/** @type {any} */ e) => [e.people, e.went_on]);

test("10,000 viewers with known stops over 60 episodes: 60 of 60 counts and 59 of 59 steps are exact, resent records add nothing", async () => {
  now.drama = await newDrama(creator.id, { released: 60, durationMs: 40_000 });
  await walkers(10_000, "least(60, 1 + (i * i % 4096) / 64)");
  await resend();
  await walkAll();
  const stops = range(10_000).map((i) => Math.min(60, 1 + Math.floor(((i * i) % 4096) / 64)));
  const past = (/** @type {number} */ n) => stops.filter((stop) => stop >= n).length;
  const { episodes } = await page("walk");
  assert.deepEqual(
    episodes.map((/** @type {any} */ e) => [e.number, e.people]),
    range(60).map((n) => [n, past(n)]),
  );
  assert.deepEqual(
    episodes.slice(0, 59).map((/** @type {any} */ e) => e.went_on),
    range(59).map((n) => past(n + 1)),
  );
});

test("the wall in order: 5,000 finish the last free episode, 3,000 see the lock, 900 tap, 120 open, 20 of them by a code without a tap", async () => {
  await crowd(`select ${person}, 5, 100, 'feed', 'feed', 40000 from generate_series(1, 5000) i
    union all select ${person}, 6, 90, 'next', 'feed', 5000 from generate_series(801, 920) i`);
  await signals(`select ${person}, 'wall_seen', 6, 98 from generate_series(1, 3000) i
    union all select ${person}, 'wall_tapped', 6, 97 from generate_series(1, 900) i`);
  await resend();
  await walkAll();
  const { walls } = await page("walk");
  assert.equal(walls.length, 1);
  const { after, finished, saw, tapped, opened } = walls[0];
  assert.deepEqual([after, finished, saw, tapped, opened], [5, 5000, 3000, 900, 120]);
});

/** Lets days pass over the drama, its episodes and its walls. */
async function later(/** @type {string} */ time) {
  await admin.query("begin");
  await admin.query("set local session_replication_role = replica"); // the guards keep the day of a release
  for (const [table, column, drama] of [
    ["dramas", "published_at", "id"],
    ["episodes", "published_at", "drama_id"],
    ["wall_places", "since", "drama_id"],
  ])
    await admin.query(
      `update app.${String(table)} set ${String(column)} = ${String(column)} - $2::interval where ${String(drama)} = $1`,
      [now.drama.id, time],
    );
  await admin.query("commit");
}
test("after 5 for 10 days, then after 8: two rows with their dates, 1,000 and 600 finishers, and people of both count once in each", async () => {
  now.drama = await newDrama(creator.id, { released: 9, durationMs: 40_000 });
  await later("10 days 4 hours");
  await crowd(
    `select ${person}, 5, (i % 10 + 1) * 1440 + 60, 'feed', 'feed', 40000 from generate_series(1, 1000) i`,
  );
  for (const day of range(10).toReversed()) await walkAll(day * 24 + 3);
  await asActor(creator.id, "update app.dramas set free_episodes = 8 where id = $1", [
    now.drama.id,
  ]);
  await later("90 minutes");
  // 400 are new, 200 were at the first wall too; these finish both episodes again, and that is nobody new.
  await crowd(`select ${person}, 8, 80, 'feed', 'feed', 40000 from generate_series(801, 1400) i
    union all select ${person}, n, 60, 'feed', 'feed', 40000 from generate_series(801, 1000) i, unnest('{5,8}'::int[]) n`);
  await walkAll();
  const { walls } = await page("walk");
  const { released, moved } = await rowOf(
    "select d.published_at as released, p.since as moved from app.dramas d join app.wall_places p on p.drama_id = d.id and p.nth = 2 where d.id = $1",
    [now.drama.id],
  );
  assert.deepEqual(
    walls.map((/** @type {any} */ w) => [w.after, w.since, w.until, w.finished]),
    [
      [5, released.toISOString(), moved.toISOString(), 1000],
      [8, moved.toISOString(), null, 600],
    ],
  );
  assert.equal(Math.round((moved - released) / 86_400_000), 10);
});

test("300 people watch episodes 1, 3, 2: each counts 300, both steps count 300, whichever record arrives first", async () => {
  // Watched 100, 90 and 80 minutes ago; the record of the first episode arrives last, in a step of its own.
  for (const [number, minutes] of [
    [3, 90],
    [2, 80],
    [1, 100],
  ]) {
    await crowd(
      `select ${person}, ${String(number)}, ${String(minutes)}, 'feed', 'feed', 5000 from generate_series(1, 300) i`,
    );
    await walkAll();
  }
  const answer = await page("walk");
  assert.deepEqual(at(answer).slice(0, 3), [
    [300, 300],
    [300, 300],
    [300, null],
  ]);
  for (const [people, further] of at(answer))
    assert.ok(Number(further) <= Number(people), "no step over 100%");
});

test("two weeks of starters of whom 60% and 30% go on: 60 and 30, all time 45, and a week with nine starters shows no numbers", async () => {
  await walkers(9, "2", 21);
  await crowd(
    `select md5('a' || i)::uuid, n, 14 * 1440 + 100 - n, 'feed', 'feed', 5000 from generate_series(1, 200) i, generate_series(1, case when i <= 120 then 2 else 1 end) n`,
  );
  await crowd(
    `select md5('b' || i)::uuid, n, 7 * 1440 + 100 - n, 'feed', 'feed', 5000 from generate_series(1, 200) i, generate_series(1, case when i <= 60 then 2 else 1 end) n`,
  );
  for (const back of [21, 14, 7]) await walkAll(back * 24 + 3);
  const all = await page("walk");
  assert.equal(all.weeks.length, 2, "a week that is too small has no name either");
  const part = (/** @type {any} */ answer) =>
    (100 * answer.episodes[0].went_on) / answer.episodes[0].people;
  const [first, second] = [
    await page(`walk?week=${String(all.weeks[0])}`),
    await page(`walk?week=${String(all.weeks[1])}`),
  ];
  assert.deepEqual([part(first), part(second), part(all)], [60, 30, 45]);
  const { week } = await rowOf(
    "select min(week)::text as week from app.walk_weeks where drama_id = $1",
    [now.drama.id],
  );
  assert.equal(all.weeks.includes(week), false);
  const small = await page(`walk?week=${String(week)}`);
  assert.deepEqual([small.episodes, small.loss], [[], null]);
});

/** `counts[n]` people watch episode n + 1, the same ones as long as there are enough. */
const funnel = (/** @type {number[]} */ counts) =>
  crowd(`select ${person}, n, 100 - n, 'feed', 'feed', 5000
    from unnest('{${counts.join(",")}}'::int[]) with ordinality as x (people, n), generate_series(1, people) i`);

test("20 dramas: the page names the episode after which the most of 100 stop, and by how many; under 100 people it names none", async () => {
  const seeded = [];
  for (const k of range(20)) {
    now.drama = await newDrama(creator.id, { released: 8, durationMs: 40_000 });
    // One of twenty stops everywhere, more after one episode. At the wall most stop, and that is no fault of the episode before it.
    const where = [1, 2, 3, 4, 6, 7][k % 6] ?? 0;
    /** @type {Record<number, number>} */
    const lost = { 5: 0.6, [where]: (20 + k) / 100 };
    const counts = [600];
    for (const n of range(7))
      counts.push(Math.round(Number(counts[n - 1]) * (1 - (lost[n] ?? 0.05))));
    await funnel(counts);
    const [here, next] = counts.slice(where - 1).map(Number);
    const of_100 = Math.round(100 - (100 * Number(next)) / Number(here));
    seeded.push({ drama: now.drama, loss: { episode: where, of_100 } });
  }
  await walkAll();
  for (const { drama, loss } of seeded) {
    now.drama = drama;
    assert.deepEqual((await page("walk")).loss, loss);
  }
  now.drama = await newDrama(creator.id, { released: 6, durationMs: 40_000 });
  await funnel([99, 40]);
  await walkAll();
  assert.equal((await page("walk")).loss, null, "99 people are too few for a sentence");
});

test("an episode that came out this week is not why people stop before it", async () => {
  now.drama = await newDrama(creator.id, { released: 3, drafts: 1, durationMs: 40_000 });
  await later("10 days");
  await admin.query(
    "update app.episodes set state = 'published', published_at = now() where drama_id = $1 and number = 4",
    [now.drama.id],
  );
  await funnel([400, 300, 280, 20]);
  await walkAll();
  assert.deepEqual((await page("walk")).loss, { episode: 1, of_100: 25 });
});
