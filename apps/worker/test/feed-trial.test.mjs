// VD-404 (plan 07): the first shows of a new drama: who is in the pool, and what counts.
import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { RankKit } from "../../../db/test/feed-rank-kit.ts";
import { force, plant, times } from "../../../db/test/feed-world.ts";
import { buildFeed } from "../dist/src/feed/build.js";
import { refreshInputs } from "../dist/src/feed/inputs.js";

const kit = await RankKit.open("feed_trial", { refreshInputs, buildFeed });
after(() => kit.s.close());
beforeEach(() => kit.clear());

/** Shows of a drama to so many viewers. @param {string} drama @param {number} viewers */
const shows = (drama, viewers) =>
  kit.s.seed(
    `insert into app.stand_shows select (now() at time zone 'Asia/Kolkata')::date, md5('v' || v)::uuid, $1 from generate_series(1, $2::int) v`,
    [drama, viewers],
  );

test("VD-404.02, VD-404.03 the pool holds what has under 500 shows, each viewer counted once a day", async () => {
  const [full, half, none, old] = [...(await kit.dramas(3, 1)), ...(await kit.dramas(1, 40))].map(
    String,
  );
  assert.equal((await kit.order("trial")).length, 3); // whose turn it is depends on the size of the pool
  await shows(full ?? "", 500);
  for (let sent = 0; sent < 3; sent += 1) await shows(half ?? "", 499);
  await kit.refresh();
  assert.deepEqual(await kit.order("trial"), [none, half], ["without", full, old].join(" "));
  const counted = await kit.s.seed(
    "select shows_28 as n from app.rank_inputs where drama_id = $1",
    [half],
  );
  assert.equal(Number(counted[0]?.n), 499);
});

test("VD-404.07, VD-404.08 a channel runs five trials at a time, in the order of release, and the same file gets no second one", async () => {
  const bulk = await plant(
    kit.s,
    times(100, (i) => ({ channel: kit.channel(0), minutes: 1000 - i })),
  );
  const [other] = await plant(kit.s, [{ channel: kit.channel(1), minutes: 5 }]);
  assert.deepEqual(await kit.order("trial"), [...bulk.slice(0, 5), other]);
  const again = await plant(
    kit.s,
    times(50, (i) => ({ channel: kit.channel(2 + i), minutes: 4 })),
  );
  await force(
    kit.s,
    `update app.media_assets m set sha256 = (select sha256 from app.media_assets f where f.drama_id = $1 and f.kind = 'episode')
     where kind = 'episode' and drama_id = any ($2)`,
    [bulk[0], again],
  );
  assert.deepEqual(await kit.order("trial"), [...bulk.slice(0, 5), other]);
  await shows(bulk[0] ?? "", 500);
  await kit.refresh();
  assert.deepEqual(await kit.order("trial"), [...bulk.slice(1, 6), other], "the next one moves up");
});

test("VD-404.09 rows one viewer makes up move a trial by at most one, and only where he had a place", async () => {
  const ids = await kit.dramas(600, 1);
  await kit.refresh();
  assert.equal((await kit.order("trial")).length, 600);
  await kit.s.seed(
    `insert into app.stand_shows select (now() at time zone 'Asia/Kolkata')::date, md5('one')::uuid, d
     from unnest($1::uuid[]) d, generate_series(1, 20)`,
    [ids],
  );
  await kit.refresh();
  const rows = await kit.s.seed("select shows_28 as n from app.rank_inputs");
  assert.ok(rows.every((row) => row.n <= 1));
  const moved = rows.filter((row) => row.n === 1).length;
  assert.ok(moved > 30 && moved < 130, `${moved} of 600 dramas were his to see`);
});
