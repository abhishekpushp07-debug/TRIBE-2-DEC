// VD-615.04, VD-615.09 (plan 07): what the live page keeps to itself when fewer than ten people stand behind a number, and what it
// says when a closed day has another number than it had live.
import assert from "node:assert/strict";
import { test } from "node:test";
import { HOUR, admin, rowOf } from "./drama-lab.ts";
import {
  MINUTE,
  another,
  bars,
  crowd,
  episodesOf,
  foldAll,
  now,
  page,
  plant,
  said,
  some,
} from "./live-lab.ts";
import { rollAll } from "./roll-lab.ts";

/** @typedef {import("./live-lab.ts").Live} Live */
const minutesAgo = (/** @type {number} */ n) => Math.floor(now.ms / MINUTE - n) * MINUTE;

test("VD-615.09 four viewers in an hour: no bar at all, and the day is right; ten viewers: bars", async () => {
  const [one = "", two = ""] = episodesOf(now.drama);
  const at = minutesAgo(20);
  await plant([...crowd(one, some(4), [at, MINUTE]), ...crowd(two, some(10), [at, MINUTE])]);
  await rollAll();
  const small = await page({ drama: now.drama.id, episode: one });
  for (const span of [small.minutes, small.hours]) {
    assert.ok(
      [...span.views, ...span.watched_ms].every((n) => n === null),
      "no bar and no zero",
    );
    assert.deepEqual([span.state, span.total.views, span.best], ["few", 0, []]);
    assert.match(said(span.note), /fewer than 10 viewers.*10 से कम दर्शक/iu);
  }
  const day = await rowOf(
    "select sum(views)::int as views, sum(watched_ms)::int as ms from app.episode_days where episode_id = $1",
    [one],
  );
  const days = small.days.map(({ views, watched_ms: ms }) => ({ views, ms }));
  assert.ok(days.some(({ views, ms }) => views === day.views && ms === day.ms));
  assert.equal(day.views, 3, "one of the four stayed under three seconds");

  const { minutes, hours } = await page({ drama: now.drama.id, episode: two });
  assert.deepEqual([bars(minutes), bars(hours)], [[9], [9]]);
  assert.deepEqual([minutes.state, minutes.note, minutes.best[0]?.episode_id], ["told", null, two]);
});

/** Every number of a page about watch time, the sums a creator can add up himself among them. @param {Live} live */
function numbers({ minutes, hours, days }) {
  const sum = (/** @type {(number | null)[]} */ list) =>
    list.reduce((all, n) => Number(all) + Number(n), 0);
  const lists = [minutes.watched_ms, hours.watched_ms, days.map((day) => day.watched_ms)];
  return [...lists.flat(), ...lists.map(sum), minutes.total.watched_ms, hours.total.watched_ms].map(
    Number,
  );
}
/** Whether `wanted` is one of the numbers, or what is left of one after another one or two are taken away. @param {number[]} said @param {number} wanted */
function found(said, wanted) {
  const all = new Set(said);
  const sums = new Set([0, ...said, ...said.flatMap((a) => said.map((b) => a + b))]);
  return [...sums].some((sum) => all.has(sum + wanted));
}

test("VD-615.09 no total minus its parts tells what nine viewers watched, at any level; from the tenth on it is there", async () => {
  const other = await another();
  const [one = "", two = ""] = episodesOf(now.drama);
  const [away = ""] = episodesOf(other);
  const at = minutesAgo(8);
  const nine = some(9);
  await plant([
    ...[1, 2, 3].flatMap((n) => crowd(one, some(20 + n), [at - n * 25 * MINUTE, MINUTE])),
    ...crowd(two, some(30), [at, MINUTE]),
    ...crowd(away, some(15), [at, MINUTE]),
    ...crowd(one, nine, [at, MINUTE]),
  ]);
  await rollAll();
  const scopes = [
    {},
    { drama: now.drama.id },
    { drama: other.id },
    ...[one, two].map((episode) => ({ drama: now.drama.id, episode })),
  ];
  const pages = [];
  for (const scope of scopes) pages.push(await page(scope));
  const { n: hidden } = await rowOf(
    "select sum(watched_ms)::int as n from app.watch_viewers where viewer_id = any ($1) and kind = 'play'",
    [nine],
  );
  assert.equal(found(pages.flatMap(numbers), hidden), false);
  await plant(crowd(one, some(1), [at, MINUTE]));
  await rollAll();
  const { minutes } = await page({ drama: now.drama.id, episode: one });
  assert.ok(
    minutes.watched_ms.includes(Number(hidden) + 2000),
    "with the tenth viewer the bar stands",
  );
});

/** One day of twelve hours with 480 plays, and three of a phone that was offline until the hour was closed. */
async function day(
  /** @type {string} */ episode,
  /** @type {number} */ noon,
  /** @type {boolean} */ offline,
) {
  const hours = Array.from({ length: 12 }, (_, h) => noon + h * 0.75 * HOUR);
  const seen = hours.flatMap((at) => crowd(episode, some(40), [at, 40 * MINUTE]));
  const late = crowd(episode, some(offline ? 3 : 0), [noon, MINUTE]).map((one) => ({
    ...one,
    took: 5 * HOUR,
  }));
  await plant([...seen, ...late].map((one) => ({ ...one, watched: one.watched + 3000 })));
}

/** Which reason the line of a day gives, after a look at how far its two numbers are apart. @param {Live["days"][number] | undefined} day */
function reason(day) {
  assert.ok(day);
  const { views, live_views: live, note } = day;
  const apart = Math.abs(views - live) / views;
  assert.ok(apart > 0 && apart < 0.01, `${views} now, ${live} live`);
  if (/came in later.*बाद में आए/u.test(said(note))) return "late";
  return /removed.*हटाए गए/u.test(said(note)) ? "removed" : "no reason";
}

test("VD-615.04 seven closed days whose live number was another one: seven lines say late or removed, and the difference stays under 1%", async () => {
  // Hour rows live three days, so the seven days are those of seven dramas, some of yesterday and some of the day before.
  const midnight = Math.floor((now.ms + 5.5 * HOUR) / (24 * HOUR)) * 24 * HOUR - 5.5 * HOUR;
  const kinds = ["late", "late", "removed", "late", "removed", "removed", "late"];
  const dramas = [];
  for (const [i, kind] of kinds.entries()) {
    const drama = await another(1);
    dramas.push(drama);
    await day(
      episodesOf(drama)[0] ?? "",
      midnight - (1 + (i % 2)) * 24 * HOUR + (9 + i) * HOUR,
      kind === "late",
    );
  }
  await rollAll(75);
  await foldAll();
  // What the check for real views takes out of days that are closed.
  const removed = dramas.filter((_, i) => kinds[i] === "removed").map(({ id }) => id);
  const take =
    "update app.episode_days set views = views - 4, removed = removed + 4 where drama_id = any ($1)";
  await admin.query(take, [removed]);
  const lines = [];
  for (const [i, { id }] of dramas.entries()) {
    const { days } = await page({ drama: id });
    lines.push(reason(days[1 + (i % 2)]));
  }
  assert.deepEqual(lines, kinds);
});
