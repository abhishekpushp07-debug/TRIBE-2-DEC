// VD-404 (plan 07): the first shows of a new drama: who is in the pool, for how many, and who had his trial already.
import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { RankKit } from "../../../db/test/feed-rank-kit.ts";
import { force, listsOf, plant, times } from "../../../db/test/feed-world.ts";
import { look, printsOf } from "../../../db/test/prints.ts";
import { buildFeed } from "../dist/src/feed/build.js";
import { refreshInputs } from "../dist/src/feed/inputs.js";
import { runTrials } from "../dist/src/feed/trial.js";

const kit = await RankKit.open("feed_trial", { refreshInputs, buildFeed });
after(() => kit.s.close());
beforeEach(() => kit.clear());

/** The rollup has counted these shows. @param {string} drama @param {number} n */
const shown = (drama, n) =>
  kit.s.seed(
    `insert into app.day_counts as c (day, drama_id, kind, n, viewers) values ((now() at time zone 'Asia/Kolkata')::date, $1, 'trial', $2, $2)
     on conflict (day, drama_id, kind, key) do update set n = c.n + excluded.n`,
    [drama, n],
  );
/** One minute later, with `behind` minutes of records not counted yet. */
async function round(behind = 0) {
  await kit.s.seed("update app.rank_runs set counted_to = counted_to - interval '1 minute'");
  await kit.s.seed("update app.watch_rolls set done_to = now() - $1 * interval '1 minute'", [
    behind,
  ]);
  await runTrials({ pool: kit.s.worker, worker: "w-1" }, new Date());
}
/** The Hindi pool after one more round. */
async function pool() {
  await round();
  return (
    (await listsOf(kit.s)).findLast((l) => l.kind === "trial" && l.language === "hi")?.dramas ?? []
  );
}
/** @param {readonly string[]} ids */
const states = async (ids) => {
  const rows = await kit.s.seed(
    "select state as word, count(*)::int as n from app.trials where drama_id = any ($1) group by 1",
    [ids],
  );
  return Object.fromEntries(rows.map(({ word, n }) => [word, n]));
};

test("VD-404.02, VD-404.03 the pool holds the released dramas with under 500 shows, the oldest first", async () => {
  const [young = "", half = "", full = "", old = ""] = [
    ...(await kit.dramas(3, 1)),
    ...(await kit.dramas(1, 40)),
  ];
  assert.deepEqual(
    await pool(),
    [full, half, young],
    `without ${old}, which is older than four weeks`,
  );
  await shown(full, 500);
  await shown(half, 499);
  assert.deepEqual(await pool(), [half, young]);
  await force(kit.s, "update app.dramas set held = true where id = $1", [half]);
  assert.deepEqual(await pool(), [young], "what may not be shown waits");
  await force(kit.s, "update app.dramas set held = false where id = $1", [half]);
  assert.deepEqual(await pool(), [half, young], "and goes on");
  assert.deepEqual(await states([full, half, young]), { done: 1, open: 2 });
});

test("VD-404.08 a channel runs five trials at a time, in the order of release, and holds up no other", async () => {
  const bulk = await plant(
    kit.s,
    times(100, (i) => ({ channel: kit.channel(0), minutes: 1000 - i })),
  );
  const [other] = await plant(kit.s, [{ channel: kit.channel(1), minutes: 5 }]);
  assert.deepEqual(await pool(), [...bulk.slice(0, 5), other]);
  await shown(bulk[0] ?? "", 500);
  assert.deepEqual(await pool(), [...bulk.slice(1, 6), other], "the next one moves up");
});

test("VD-404.10 while the rollup stands still the pool is empty, and it starts small again", async () => {
  const ids = await kit.dramas(3, 1);
  assert.equal((await pool()).length, 3);
  await round(6);
  assert.deepEqual((await listsOf(kit.s)).findLast((l) => l.kind === "trial")?.dramas, []);
  assert.equal((await pool()).length, 3);
  const [row] = await kit.s.seed(
    "select max(share)::float as n from app.trials where drama_id = any ($1)",
    [ids],
  );
  assert.ok(Number(row?.n) < 0.001);
});

test("VD-404.07 fifty uploads of one file and twenty changed copies get no show, whoever posts them and whenever", async () => {
  const [first = "", second = "", honest = ""] = await kit.dramas(3, 2);
  const films = await Promise.all([1, 2, 3].map(printsOf));
  for (const [i, drama] of [first, second, honest].entries())
    await look(kit.s, drama, films[i]?.[0]);
  assert.equal((await pool()).length, 3);
  // The first is taken down by its creator before the copies come.
  await force(kit.s, "update app.dramas set state = 'removed' where id = $1", [first]);
  const same = await kit.dramas(50, 1);
  await force(
    kit.s,
    `update app.media_assets m set sha256 = (select f.sha256 from app.episodes e join app.media_assets f on f.id = e.media_id where e.drama_id = $1 and e.number = 1)
     from app.episodes e where e.media_id = m.id and e.number = 1 and e.drama_id = any ($2)`,
    [first, same],
  );
  const changed = await kit.dramas(20, 1);
  const copies = films.slice(0, 2).flatMap((prints) => prints.slice(1));
  for (const [i, drama] of changed.entries()) await look(kit.s, drama, copies[i]);
  assert.deepEqual(new Set(await pool()), new Set([second, honest]));
  assert.deepEqual(await states([...same, ...changed]), { copy: 70 });
});
