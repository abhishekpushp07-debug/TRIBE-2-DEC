// VD-615 (plan 07): the last hours of a channel, a drama and an episode, as their creator sees them.
import assert from "node:assert/strict";
import { test } from "node:test";
import { foldCounts } from "../../apps/worker/dist/src/social/counts.js";
import { asWorker } from "../../apps/worker/dist/src/watch/tx.js";
import { HOUR, admin, ask, newAccount, newDrama, rowOf, uuid, worker } from "./drama-lab.ts";
import {
  MINUTE,
  another,
  api,
  bars,
  channelOf,
  creator,
  crowd,
  episodesOf,
  foldAll,
  live,
  now,
  outSince,
  page,
  plant,
  recount,
  said,
  some,
} from "./live-lab.ts";
import { rollAll } from "./roll-lab.ts";

/** @typedef {import("./live-lab.ts").Record} Record */
/** @typedef {import("./live-lab.ts").Span} Span */

/** Three episodes in two dramas of the channel, and what to ask for to see all, two or one of them. */
async function three() {
  const [one = "", two = ""] = episodesOf(now.drama);
  const [away = ""] = episodesOf(await another());
  /** @type {[{ drama?: string, episode?: string }, string[]][]} */
  const levels = [
    [{}, [one, two, away]],
    [{ drama: now.drama.id }, [one, two]],
    [{ drama: now.drama.id, episode: one }, [one]],
  ];
  return { one, all: [one, two, away], levels };
}
/**
 * Compares what the page says at each level with what the raw records say, and answers how many numbers were equal.
 * @param {Record[]} raw @param {Awaited<ReturnType<typeof three>>["levels"]} levels @param {"minutes" | "hours"} kind
 */
async function compare(raw, levels, kind) {
  const step = kind === "minutes" ? MINUTE : HOUR;
  let equal = 0;
  for (const [scope, episodes] of levels) {
    const { [kind]: span, ends_at: ends } = await page(scope);
    const arrived = raw.filter((record) => record.at + record.took < Date.parse(ends));
    const count = span.views.length;
    const { views, watched_ms: watched } = recount(arrived, episodes, [
      Date.parse(span.from),
      step,
      count,
    ]);
    assert.deepEqual([span.views, span.watched_ms], [views, watched]);
    equal += 2 * count;
  }
  return equal;
}

test("VD-615.01 one seeded hour, minute by minute, equals its raw records for the channel, the drama and the episode; a release is a mark on it", async () => {
  const { one, all, levels } = await three();
  const start = Math.floor(now.ms / MINUTE - 66) * MINUTE;
  const minutes = Array.from({ length: 70 }, (_, m) => start + m * MINUTE);
  const records = minutes.flatMap((at) => all.flatMap((id) => crowd(id, some(12), [at, MINUTE])));
  // Plays that go on from one minute into the next: the view belongs to the minute in which the third second was watched.
  const long = minutes.slice(0, 60).flatMap((at, m) =>
    [2000, 700, 9000].map((watched, i) => ({
      episode: one,
      viewer: uuid(),
      play: 1e6 + m,
      watched,
      at: at + i * MINUTE,
    })),
  );
  const people = Object.fromEntries(long.map(({ play, viewer }) => [play, viewer]));
  const raw = await plant([
    ...records,
    ...long.map((seen) => ({ ...seen, viewer: people[seen.play] ?? "" })),
  ]);
  await rollAll();
  assert.equal(await compare(raw, levels, "minutes"), 360);

  const newest = await outSince(await newDrama(creator.id, { released: 5 }), 20 * MINUTE);
  const { releases, minutes: line } = await page();
  assert.deepEqual(
    releases.map(({ drama_id: id, from, to }) => [id, from, to]),
    [[newest.id, 1, 5]],
  );
  const mark = Date.parse(releases[0]?.at ?? "");
  assert.ok(mark > Date.parse(line.from) && mark < now.ms - 19 * MINUTE, "it stands on the line");
});

test("VD-615.01 forty-eight hours, hour by hour, equal the raw records at the three levels, folded or not", async () => {
  const { all, levels } = await three();
  // An hour of India begins at half past an hour of UTC.
  const start = Math.floor((now.ms + HOUR / 2) / HOUR - 50) * HOUR - HOUR / 2;
  const hours = Array.from({ length: 51 }, (_, h) => start + h * HOUR);
  const raw = await plant(
    hours.flatMap((at) =>
      all.flatMap((id) => crowd(id, some(11), [at, Math.min(HOUR, now.ms - at)])),
    ),
  );
  await rollAll(53);
  const before = await page();
  await foldAll();
  const kept = await rowOf(
    "select min(at) < now() - interval '4 hours' as old from app.live_minutes",
  );
  assert.equal(kept.old, false, "the folded minutes are gone");
  assert.deepEqual((await page()).hours, before.hours, "folding changes no number");
  assert.equal(await compare(raw, levels, "hours"), 288);
});

test("VD-615.05 while counting stands still the last good minute stays, the page says so in both languages and draws no zero; then the gap fills", async () => {
  const [one = ""] = episodesOf(now.drama);
  const start = Math.floor(now.ms / MINUTE - 75) * MINUTE;
  const minutes = Array.from({ length: 75 }, (_, m) => start + m * MINUTE);
  await plant(
    minutes.flatMap((at) =>
      crowd(one, some(11), [at, MINUTE]).map((seen) => ({ ...seen, took: 0 })),
    ),
  );
  await rollAll();
  const still = "date_trunc('minute', now()) - interval '10 minutes'";
  await admin.query(`update app.watch_rolls set done_to = ${still}`);
  const behind = await page({ drama: now.drama.id });
  const ends = Date.parse(behind.ends_at);
  assert.ok(Date.now() - ends >= 10 * MINUTE, "the page ends at the last good minute");
  assert.equal(behind.state, "late");
  assert.match(said(behind.line), /numbers are late.*देर से/iu);
  assert.equal(Date.parse(behind.minutes.from), ends - 60 * MINUTE);
  assert.ok(
    bars(behind.minutes).length === 60 && !behind.minutes.views.includes(0),
    "no zero is drawn, no minute is missing",
  );

  const from = performance.now();
  await rollAll();
  const after = await page({ drama: now.drama.id });
  const took = performance.now() - from;
  assert.equal(after.state, "counted");
  assert.ok(Date.now() - Date.parse(after.ends_at) < 2 * MINUTE);
  console.log(`the gap of 10 minutes was filled in ${(took / 1000).toFixed(1)} s`);
  assert.ok(took < 5 * MINUTE);
});

test("VD-615.06 an episode that has just come out, and one without a view for an hour: two different lines, and only the second draws zeros", async () => {
  await rollAll();
  await outSince(now.drama, 0);
  const fresh = await page({ drama: now.drama.id });
  assert.equal(fresh.state, "waiting");
  assert.match(said(fresh.line), /just released.*अभी रिलीज़/iu);
  assert.deepEqual(
    [bars(fresh.minutes), bars(fresh.hours), fresh.minutes.note],
    [[], [], null],
    "nothing is counted, so nothing is drawn",
  );
  await outSince(now.drama, 72 * HOUR);
  const quiet = await page({ drama: now.drama.id });
  assert.equal(quiet.state, "counted");
  assert.deepEqual(
    quiet.minutes.views,
    Array.from({ length: 60 }, () => 0),
  );
  assert.match(said(quiet.minutes.note), /no views in the last 60 minutes.*60 मिनट/iu);
});

test("VD-615.10 both lists of the ten most watched episodes stand in the order of the raw records, ties by episode number", async () => {
  now.drama = await another(40);
  const episodes = episodesOf(now.drama);
  const at = Math.floor(now.ms / MINUTE - 30) * MINUTE;
  const watched = 5000;
  const late = episodes.flatMap((id, i) => crowd(id, some(10 + ((i * 7) % 13)), [at, MINUTE]));
  const early = episodes
    .slice(0, 12)
    .flatMap((id, i) => crowd(id, some(30 + (i % 3)), [at - 5 * HOUR, MINUTE]));
  const raw = await plant([...late, ...early].map((seen) => ({ ...seen, watched })));
  await rollAll(9);
  await foldAll();
  const views = (/** @type {string} */ id, /** @type {number} */ from) =>
    raw.filter((record) => record.episode === id && record.at >= from).length;
  // A sort keeps equal ones in the order they had: by episode number.
  const order = (/** @type {number} */ from) =>
    episodes
      .map((id, i) => [views(id, from), i + 1])
      .toSorted(([a = 0], [b = 0]) => b - a)
      .slice(0, 10);
  const { minutes, hours } = await page();
  const list = (/** @type {Span} */ { best }) => best.map((one) => [one.views, one.number]);
  assert.deepEqual([list(minutes), list(hours)], [order(at), order(0)]);
  assert.deepEqual(
    [minutes.best[0]?.title, minutes.best[0]?.drama_id],
    ["Test drama", now.drama.id],
  );
});

test("VD-615.10 a hundred follows and twenty taken back move the follower count by 80; an hour without a view says so instead of an empty list", async () => {
  const { count } = (await page()).followers;
  const fans = [];
  for (let i = 0; i < 100; i++) fans.push(await newAccount());
  const from = performance.now();
  const follow = `/api/v1/me/channels/${await channelOf(creator)}/follow`;
  const tap = async (/** @type {string} */ line, /** @type {typeof fans} */ who) => {
    for (const fan of who) assert.equal((await ask(api, line, { who: fan })).ok, true, line);
  };
  await tap(`PUT ${follow}`, fans);
  await tap(`DELETE ${follow}`, fans.slice(0, 20));
  await foldCounts((work) => asWorker(worker, "w-counts", work));
  const { followers, minutes } = await page();
  assert.equal(followers.count, count + 80);
  assert.ok(performance.now() - from < 5 * MINUTE);
  assert.ok(Date.parse(followers.as_of) > now.ms - MINUTE);
  assert.deepEqual([minutes.best, minutes.state], [[], "quiet"]);
  assert.match(said(minutes.note), /no views/iu);
});

test("VD-615 the numbers of a channel belong to its team: 404 for another creator and for another channel's drama, 401 without a session", async () => {
  const stranger = await newAccount();
  const foreign = await newDrama(stranger.id, { released: 1 });
  assert.equal((await live({}, { who: stranger })).status, 404);
  assert.equal((await live({}, {})).status, 401);
  const [own = ""] = episodesOf(now.drama);
  const [theirs = ""] = episodesOf(foreign);
  const nowhere = [
    { drama: foreign.id },
    { drama: uuid() },
    { drama: "x" },
    { drama: now.drama.id, episode: theirs },
    { episode: own },
  ];
  for (const scope of nowhere) assert.equal((await live(scope)).status, 404, JSON.stringify(scope));
  assert.equal(
    (await ask(api, "GET /api/v1/studio/channels/x/live", { who: creator })).status,
    404,
  );
  await admin.query("update app.sessions set revoked_at = now() where account_id = $1", [
    stranger.id,
  ]);
  assert.equal((await live({}, { who: stranger })).status, 401);
  const size = Buffer.byteLength(await (await live()).text());
  assert.ok(size < 20_480, `${size} bytes`);
});
