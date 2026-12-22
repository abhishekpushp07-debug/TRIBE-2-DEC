// VD-401.12 (plan 07): what the lists of a large catalogue cost. 2,000 dramas by default; SCALE_DRAMAS=1000000 is the measured
// size.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Stage, only } from "./drama.ts";
import { fillCatalogue, p95, scans, startBuilder, timing, wholeReads } from "./feed-scale.ts";
import { channels, force, plant, times } from "./feed-world.ts";
import { calm, startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";
import { FRESH, SCORED } from "../../apps/worker/dist/src/feed/sources.js";

const DRAMAS = Number(process.env.SCALE_DRAMAS ?? 2000);
/** The measured size: the limits of the line are for it. */
const LARGE = DRAMAS >= 1_000_000;
const LANGUAGES = "hi en bn te mr ta ur gu kn or ml pa as bho".split(" ");
const GENRES =
  "romance family revenge thriller crime mystery comedy horror fantasy action youth history devotional social".split(
    " ",
  );
/** @type {Stage} */
let s;
/** @type {string[]} */
let homes;
before(async () => {
  s = await Stage.open("feed_scale");
  await fillCatalogue(s, DRAMAS);
  // One drama in five was watched, one in twenty is watched today, and one in ten is finished.
  await force(
    s,
    `insert into app.rank_inputs (drama_id, language, episodes, viewers_7, went_on_7, shares_7, hearts_7, hides_7, viewers_28,
       went_on_28, shares_28, hearts_28, hides_28, shows_28, day_viewers, seen_on, formula, score, trend)
     select id, language, 5, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 1000, 1, (now() at time zone 'Asia/Kolkata')::date, 1, random(),
       case when random() < 0.25 then random() else 0 end from app.dramas where random() < 0.2`,
  );
  await force(
    s,
    "update app.dramas set completed = true, planned_episodes = 5 where random() < 0.1",
  );
  await s.seed("vacuum analyze app.rank_inputs, app.dramas");
  homes = await channels(s, 100);
});
after(() => s.close());

test("VD-401.12 every list is built without reading a table of episodes or files from end to end", async (t) => {
  const start = performance.now();
  const written = await buildFeed({ pool: s.worker, worker: "w-1" }, new Date());
  const took = performance.now() - start;
  t.diagnostic(`${written} lists of ${DRAMAS} dramas: ${timing([took])}`);
  assert.equal(written, 14 * 34);
  assert.ok(took < 60_000);
  for (const sql of [FRESH, SCORED]) {
    const cursor = `declare c cursor for ${sql.replaceAll("$1", "'hi'")}`;
    /** @type {{ "QUERY PLAN": [{ Plan: import("./feed-scale.ts").Node }] }[]} */
    const found = (await s.admin.query(`explain (format json) ${cursor}`)).rows;
    const whole = scans(only(found)["QUERY PLAN"][0].Plan);
    assert.deepEqual(
      whole.filter((table) => table !== "channels"),
      [],
    );
  }
});

/** One new drama in each language and genre, so that a build finds something new in every list. */
const news = () =>
  plant(
    s,
    times(LANGUAGES.length * GENRES.length, (i) => ({
      channel: homes[i % 100] ?? "",
      language: LANGUAGES[i % 14] ?? "",
      genres: [GENRES[Math.floor(i / 14)] ?? ""],
      minutes: 0,
    })),
  );
/** Reads pages of the feed that no process holds a copy of, and times each. @param {string} url */
function reader(url) {
  let asked = 0;
  return async () => {
    const list = Math.floor(asked / 50);
    const query = new URLSearchParams({
      language: LANGUAGES[Math.floor(list / 14) % 14] ?? "",
      genre: GENRES[list % 14] ?? "",
      version: "1",
      page: String(1 + (asked % 50)),
    });
    asked += 1;
    const start = performance.now();
    const answer = await fetch(`${url}/api/v1/public/feed?${query.toString()}`);
    await answer.text();
    assert.equal(answer.status, 200);
    return performance.now() - start;
  };
}

test("VD-401.12 readers while the lists are built, measured", async (t) => {
  const api = await startApi({ DATABASE_URL: s.url, RATE_LIMIT_IP_PER_MIN: "1000000" });
  const { build, stop } = startBuilder(String(s.worker.options.connectionString));
  t.after(async () => {
    stop();
    await api.stop();
  });
  const read = reader(api.url);
  for (let i = 0; i < 100; i += 1) await read();
  const large = ["episodes", "media_assets"];
  const before = await wholeReads(s, large);
  /** @type {{ quiet: number[], busy: number[], builds: number[] }} */
  const { quiet, busy, builds } = { quiet: [], busy: [], builds: [] };
  for (let round = 1; round <= 5; round += 1) {
    await news();
    for (let i = 0; i < 300; i += 1) quiet.push(await read());
    const state = { building: true };
    const built = build(round * 10).then((took) => {
      state.building = false;
      builds.push(took);
    });
    while (state.building) busy.push(await read());
    await built;
  }
  const more = p95(busy) / p95(quiet) - 1;
  const whole = (await wholeReads(s, large)) - before;
  t.diagnostic(`a cold page of ${DRAMAS} dramas alone: ${timing(quiet)}`);
  t.diagnostic(`beside the builder, ${(more * 100).toFixed(1)}% more: ${timing(busy)}`);
  t.diagnostic(
    `the slowest build ${Math.round(Math.max(...builds))} ms; ${whole} reads of all episodes or files`,
  );
  assert.equal(whole, 0);
  assert.ok(p95(busy) < 100);
  if (!LARGE) return;
  assert.ok(Math.max(...builds) < 60_000);
  if (calm(t)) assert.ok(more < 0.1, `${more}`);
});
