// VD-617.03, VD-617.05: dramas and episodes side by side from the moment each came out.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DAY, HOUR, admin, uuid } from "./drama-lab.ts";
import {
  byHand,
  clockTime,
  count,
  counted,
  dayOf,
  dice,
  get,
  plant,
  play,
  released,
  total,
} from "./compare-lab.ts";

/** @typedef {import("./compare-lab.ts").Out} Out */
/** @typedef {import("./compare-lab.ts").Raw} Raw */
/** @typedef {import("./compare-lab.ts").Numbers} Numbers */

const evening = clockTime(90, "20:00");
const morning = clockTime(30, "10:25");
// Two episodes of each come out later than the drama, so that its hours are not theirs.
const old = await released(evening, { episodes: 8, each: (n) => evening + (n > 6 ? DAY : 0) });
const late = await released(morning, {
  episodes: 8,
  each: (n) => morning + (n > 6 ? 30 * HOUR : 0),
});

const roll = dice(617);
/** 3,000 plays of a drama by 900 people, most of them in the first day and some after the 28th.
 * @param {Out} drama @returns {Raw[]} */
function crowd(drama) {
  const people = Array.from({ length: 900 }, () => uuid());
  const latest = Math.min(29.9 * DAY, Date.now() - 2 * HOUR - drama.at);
  return Array.from({ length: 3000 }, () => {
    const at = drama.at + roll() * (roll() < 0.6 ? DAY : latest);
    const open = drama.episodes.filter((e) => e.at <= at);
    const episode = open[Math.floor(roll() * open.length)];
    const seconds = Math.round(roll() * 100_000) / 1000;
    return play({
      viewer: people[Math.floor(roll() * 900)] ?? "",
      episode: episode?.id ?? "",
      at,
      seconds,
      finished: seconds > 85,
    });
  }).flat();
}
const records = [...crowd(old), ...crowd(late)];
await plant(records);
await count();

/** The numbers by hand of one thing since its release, by hours or by days of 24 hours.
 * @param {{ id: string, at: number }} thing @param {number} step @returns {Map<string, Numbers>} */
const sinceRelease = (thing, step) =>
  byHand(records, ({ at, episode }) => {
    const mine = thing.id === episode || dramaOf(episode)?.id === thing.id;
    return mine ? [String(Math.floor((at - thing.at) / step) + 1)] : [];
  });
/** @param {string} episode */
const dramaOf = (episode) => [old, late].find((d) => d.episodes.some((e) => e.id === episode));
/** @param {Map<string, Numbers>} all @param {number} units */
const upTo = (all, units) =>
  Array.from({ length: units }, (_, i) => all.get(String(i + 1)) ?? total([]));
/** @param {any} item */
const lineOf = (item) =>
  item.line.map((/** @type {any} */ u) => ({ views: u.views, played_ms: u.watched_ms }));
/** @param {Numbers[]} units */
const shown = (units) => units.map(({ views, played_ms }) => ({ views, played_ms }));

/** @type {["24h" | "7d" | "28d", number, number][]} */
const PERIODS = [
  ["24h", HOUR, 24],
  ["7d", DAY, 7],
  ["28d", DAY, 28],
];

test("VD-617.03 two dramas released 60 days apart, one at 8 pm: every hour and day since the release equals the count by hand", async () => {
  assert.equal(Math.round((late.at - old.at) / DAY), 60);
  for (const [first, step, units] of PERIODS) {
    const { status, body } = await get(`compare?dramas=${old.id},${late.id}&first=${first}`);
    assert.equal(status, 200, JSON.stringify(body));
    assert.deepEqual([body.unit, body.units], [first === "24h" ? "hour" : "day", units]);
    for (const [i, drama] of [old, late].entries()) {
      const key = upTo(sinceRelease(drama, step), units);
      const all = total(key);
      const item = body.items[i];
      assert.deepEqual([item.id, item.complete, item.line.length], [drama.id, true, units]);
      assert.deepEqual(lineOf(item), shown(key), `${first} of drama ${String(i)}`);
      assert.deepEqual([item.views, item.watched_ms], [all.views, all.played_ms]);
      assert.equal(item.finish_share, all.finishes / all.starts);
      assert.ok(all.views > 1000, "the crowd is there");
    }
  }
});

test("VD-617.03 an episode counts from its own release and not from that of its drama", async () => {
  const [seventh, first] = [late.episodes[6], late.episodes[0]];
  assert.ok(seventh && first && seventh.at > first.at);
  const { status, body } = await get(`compare?episodes=${first.id},${seventh.id}&first=28d`);
  assert.equal(status, 200, JSON.stringify(body));
  for (const [i, episode] of [first, seventh].entries())
    assert.deepEqual(lineOf(body.items[i]), shown(upTo(sinceRelease(episode, DAY), 28)));
  assert.deepEqual(
    body.items.map((/** @type {any} */ x) => x.number),
    [1, 7],
  );
});

test("VD-617.03 the steps since the release add up to the day numbers of every page", async () => {
  const [row] = await counted(
    `select sum(starts)::int as starts, sum(views)::int as views, sum(played_ms)::float8 as played_ms, sum(finishes)::int as finishes
       from app.episode_days where drama_id = $1 and day < $2`,
    [old.id, dayOf(old.at + 28 * DAY)],
  );
  const hand = byHand(records, ({ day, episode }) =>
    dramaOf(episode)?.id === old.id && day < dayOf(old.at + 28 * DAY) ? ["all"] : [],
  );
  assert.deepEqual(row, hand.get("all"));
  const [ages] = await counted(
    `select sum(starts)::int as starts, sum(views)::int as views, sum(played_ms)::float8 as played_ms, sum(finishes)::int as finishes
       from app.age_counts where subject_id = $1 and day < $2`,
    [old.id, dayOf(old.at + 28 * DAY)],
  );
  assert.deepEqual(ages, row);
});

test("VD-617.03 the first 24 hours stay exact after every raw, minute and hour row is gone", async () => {
  const path = `compare?dramas=${old.id},${late.id}&first=24h`;
  const before = await get(path);
  const gone = await counted(
    `select c.relname from pg_class c where c.relnamespace = 'app'::regnamespace and c.relkind in ('r', 'p') and not c.relispartition
       and (c.relname in ('watch_events', 'watch_viewers') or c.relname ~ '(minute|hour)')`,
  );
  assert.ok(gone.length >= 2);
  for (const { relname } of gone) await admin.query(`truncate app.${String(relname)}`);
  await count();
  const after = await get(path);
  assert.deepEqual(after.body.items, before.body.items);
  assert.equal(after.body.items[0].line.length, 24);
});

test("VD-617.05 a 2-day-old drama beside one of 30 days over 7 days: marked, no winner, and its 2 days are shown", async () => {
  const young = await released(Date.now() - 2 * DAY - 3 * HOUR);
  const few = Array.from({ length: 60 }, (_, i) =>
    play({ episode: young.episodes[i % 6]?.id ?? "", at: young.at + i * HOUR * 0.8, seconds: 40 }),
  ).flat();
  await plant(few);
  await count();
  const own = byHand(few, ({ at }) => [String(Math.floor((at - young.at) / DAY) + 1)]);
  const { status, body } = await get(`compare?dramas=${young.id},${late.id}&first=7d`);
  assert.equal(status, 200, JSON.stringify(body));
  const [mine, other] = body.items;
  assert.deepEqual([mine.complete, other.complete], [false, true]);
  assert.deepEqual(
    lineOf(mine),
    shown(upTo(own, 2)),
    "its two whole days, and no third that is not over",
  );
  assert.equal(other.line.length, 7);
  assert.ok(other.views > mine.views, "by its numbers alone it would be the loser");
  assert.deepEqual(body.best, {
    views: null,
    watched_ms: null,
    finish_share: null,
    next_share: null,
  });

  const [from, to] = [dayOf(Date.now() - 7 * DAY), dayOf(Date.now() - DAY)];
  const same = await get(`compare?dramas=${young.id},${late.id}&from=${from}&to=${to}`);
  assert.equal(same.status, 200, JSON.stringify(same.body));
  assert.deepEqual(
    same.body.items.map((/** @type {any} */ x) => x.complete),
    [false, true],
    "the same seven days of the calendar: it was not out for all of them",
  );
  assert.equal(same.body.best.views, null);
  assert.ok(same.body.items[0].views > 0);
});

test("VD-617.03 an hour that fewer than ten people watched is left out, and the total does not give it away", async () => {
  const [big, small] = [
    await released(clockTime(33, "08:00")),
    await released(clockTime(33, "09:00")),
  ];
  /** So many people in each of the first hours. @param {Out} drama @param {number[]} people */
  const hours = (drama, people) =>
    people.flatMap((n, hour) =>
      Array.from({ length: n }, () =>
        play({
          episode: drama.episodes[0]?.id ?? "",
          at: drama.at + (hour + 0.2) * HOUR,
          seconds: 10,
        }),
      ).flat(),
    );
  await plant([...hours(big, [30, 12, 9, 0, 40, 10]), ...hours(small, [4, 7, 0, 25])]);
  await count();
  const { body } = await get(`compare?dramas=${big.id},${small.id}&first=24h`);
  const views = body.items.map((/** @type {any} */ item) =>
    item.line.slice(0, 7).map((/** @type {any} */ u) => u.views),
  );
  assert.deepEqual(views[0], [30, 12, null, 0, 40, null, 0], "the 9 alone would be 101 less 92");
  assert.deepEqual(
    views[1],
    [null, null, 0, 25, 0, 0, 0],
    "11 people together: nobody else needs to go",
  );
  assert.deepEqual(
    body.items.map((/** @type {any} */ item) => [item.views, item.average]),
    [
      [101, null],
      [36, null],
    ],
  );
  for (const item of body.items)
    for (const u of item.line) assert.equal(u.views === null, u.watched_ms === null);
});
