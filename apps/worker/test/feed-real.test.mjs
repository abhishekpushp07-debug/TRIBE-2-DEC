// VD-403 (plan 07): the ranking on the tables people really write: watch records through the rollup, likes, follows and shares,
// and who is left out of them.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { Stage, only } from "../../../db/test/drama.ts";
import { channels, force, plant, times } from "../../../db/test/feed-world.ts";
import { refreshInputs } from "../dist/src/feed/inputs.js";

const s = await Stage.open("feed_real");
after(() => s.close());
const many = await channels(s, 60);
const DAY = "(now() at time zone 'Asia/Kolkata')::date";
const desk = { pool: s.worker, worker: "w-1" };
/** Dramas of 60 channels, released ten days ago. @param {number} count */
const dramas = (count) =>
  plant(
    s,
    times(count, (i) => ({ channel: many[i % 60] ?? "", minutes: 14_400 + i })),
  );
/** People number `first` and after: they have accounts. @param {number} first @param {number} count */
const people = (first, count) =>
  times(count, (i) => `00000000-0000-4000-8000-${String(first + i).padStart(12, "0")}`);
await force(s, "insert into app.accounts (id) select unnest($1::uuid[])", [people(1, 20_000)]);
/** These people watched episode 1 for a minute, so many days ago. @param {string} drama @param {readonly string[]} who */
const watched = (drama, who, day = 0) =>
  s.seed(
    `insert into app.watch_viewers (day, viewer_id, subject_id, kind, n, watched_ms, played_ms)
     select ${DAY} - $3::int, v, e.id, 'play', 1, 60000, 60000 from unnest($2::uuid[]) v, app.episodes e where e.drama_id = $1 and e.number = 1`,
    [drama, who, day],
  );
/** @param {string} kind @param {string} target @param {readonly string[]} who */
const marks = (kind, target, who) =>
  force(
    s,
    "insert into app.marks (account_id, target_id, kind, alerts) select v, $2, $1, case $1 when 'follow' then 'some' end from unnest($3::uuid[]) v",
    [kind, target, who],
  );
const refresh = () => refreshInputs(desk, new Date());
const inputs = async (/** @type {string} */ drama) =>
  only(await s.seed("select * from app.rank_inputs where drama_id = $1", [drama]));

test("VD-403.09 10,000 likes and 5,000 follows of people who never watched it move nothing; 100 from its viewers lift it", async () => {
  const [one = "", other = ""] = await dramas(2);
  for (const drama of [one, other]) await watched(drama, people(1, 400), 1);
  await refresh();
  const before = await inputs(one);
  await marks("like", one, people(5001, 10_000));
  await marks("follow", one, people(5001, 5000));
  await refresh();
  assert.deepEqual(await inputs(one), before);
  await marks("like", one, people(1, 50));
  await marks("follow", one, people(51, 50));
  await refresh();
  const { score, hearts_7: hearts } = await inputs(one);
  assert.ok(Number(score) > Number(before.score), "the score rises");
  assert.equal(Number(hearts), 100);
  assert.equal((await inputs(other)).score, before.score, "the drama beside it stays");
});
