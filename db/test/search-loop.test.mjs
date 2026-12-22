// VD-418.07, VD-419.05 (plan 07): what the worker does for the searches in its own time, seen by a clock that moves on.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { HOUR, MINUTE, times } from "./feed-world.ts";
import { openWords } from "./search-jobs.ts";
import { trending, trendingWords, until } from "./search-lists.ts";
import { startLoop } from "./search-loop.ts";
import { Own, member, typed } from "./search-marks.ts";
import { release } from "./search-world.ts";

const { app } = await openWords("search_loop");
after(() => app.close());
const DAY = 24 * HOUR;

/** The time so many months away from another, as the database counts months. @param {number} from @param {number} months */
const moved = async (from, months) => {
  const sql = "select $1::timestamptz + make_interval(months => $2) as published_at";
  return Number((await app.s.seed(sql, [new Date(from), months]))[0]?.published_at);
};
/** When each search of this account was made, the oldest first. @param {string} id */
const made = async (id) => {
  const sql = "select at as published_at from app.searches where account_id = $1 order by at";
  return (await app.s.seed(sql, [id])).map((row) => Number(row.published_at));
};
/** A member with one search in each of the last 160 hours. @param {number | null} months */
async function searcher(months) {
  const who = await member(app.s);
  const own = new Own(app, who);
  if (months !== null) await own.set({ months });
  await own.send(times(160, (n) => ({ word: `din ${n}`, ago: n * 3600 })));
  return { id: who.id, sent: await made(who.id) };
}

test("VD-418.07 a day after its date no search older than the chosen 3, 18 or 36 months is left, and every newer one is", async (t) => {
  const never = await searcher(null);
  const chosen = await Promise.all(
    [3, 18, 36].map(async (months) => ({ months, ...(await searcher(months)) })),
  );
  const start = Date.now();
  const loop = await startLoop(t, app.s, new Date(start));
  let clock = start;
  const pass = async (/** @type {number} */ ms) => {
    clock += ms;
    await loop.pass(ms);
  };
  for (const { months, id, sent } of chosen) {
    assert.deepEqual(await made(id), sent, `all of them are there before ${months} months`);
    // To the day on which the first ones fall due, and two days on in quarters of a day.
    await pass((await moved(start, months)) - 5 * DAY - clock);
    for (let hour = 0; hour < 48; hour += 6) await pass(6 * HOUR);
    const [late, due] = [await moved(clock - DAY, -months), await moved(clock, -months)];
    const left = await made(id);
    assert.ok(Number(left[0]) >= late, `none due for a day is there after ${months} months`);
    const young = sent.filter((at) => at >= due);
    assert.ok(young.length > 48 && young.length < 112, `${young.length} are younger`);
    assert.deepEqual(left.slice(-young.length), young, "none is erased before its date");
  }
  assert.deepEqual(await made(never.id), never.sent, "without a choice nothing is erased");
});

/** The words of a trending list as the worker wrote it. @param {string} language */
const written = async (language) => {
  const rows = await app.s.seed(
    "select x ->> 'text' as word from app.word_lists, jsonb_array_elements(lines) x where kind = 'trending' and language = $1",
    [language],
  );
  return rows.map(({ word }) => word);
};
const RISE = "அன்பு";
test("VD-419.05 the worker's own loop shows a rise of 10:00 by 10:20, in the Tamil list alone, and the list says its time", async (t) => {
  await release(
    app.s,
    [RISE, "raaz"].flatMap((word) =>
      ["ta", "ta", "ta", "hi", "hi", "hi"].map((language, n) => ({
        title: `${word} ${n}`,
        language,
      })),
    ),
  );
  await typed(app.s, [
    { text: "raaz", people: 300, language: "ta" },
    { text: "raaz", people: 400, language: "ta", days: 1 },
    { text: "raaz", people: 300, language: "hi" },
  ]);
  const today = new Date(Date.now() + 5.5 * HOUR).toISOString().slice(0, 10);
  const loop = await startLoop(t, app.s, new Date(`${today}T09:30:00+05:30`));
  for (let minute = 0; minute < 30; minute += 1) await loop.pass(MINUTE);
  assert.deepEqual([await written("ta"), await written("hi")], [["raaz"], ["raaz"]]);
  await typed(app.s, [{ text: RISE, people: 900, language: "ta" }]);
  let minutes = 0;
  for (; !(await written("ta")).includes(RISE) && minutes < 20; minutes += 1)
    await loop.pass(MINUTE);
  t.diagnostic(`written ${minutes} minutes after the rise`);
  assert.ok(minutes < 20, "the copies of the API, the edge and the phone live for 55 s more");
  await until(10_000, async () => (await trendingWords(app, "ta")).length === 2);
  const { made_at, words } = await trending(app, "ta");
  assert.deepEqual(
    words.map(({ text, rising }) => [text, rising]),
    [
      [RISE, true],
      ["raaz", false],
    ],
  );
  const age = Date.parse(String(made_at)) - Date.parse(`${today}T10:00:00+05:30`);
  assert.ok(age > 0 && age <= minutes * MINUTE, "the time of the list is that of its making");
  assert.deepEqual(await trendingWords(app, "hi"), ["raaz"]);
});
