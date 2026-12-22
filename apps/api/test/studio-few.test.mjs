// VD-612 and VD-613, checks 106.2 and 149.2: a group of fewer than ten people is not shown and cannot be worked out.
import assert from "node:assert/strict";
import { test } from "node:test";
import { crowd, page, signals, walkAll } from "../../../db/test/walk-lab.ts";

/** So many people watch one episode, some of them the next one too, `back` days ago; each group is one of its own. */
const step = (
  /** @type {{ who: string, episode: number, people: number, further?: number, back?: number }} */ group,
) => {
  const { who, episode, people, further = 0, back = 0 } = group;
  return crowd(`select md5('${who}${String(back)}' || i)::uuid, ${String(episode)} + n, ${String(back * 1440 + 100)} - n, 'feed', 'feed', 5000
    from generate_series(1, ${String(people)}) i, generate_series(0, case when i <= ${String(further)} then 1 else 0 end) n`);
};

test("one to nine people are never shown, and no difference of two numbers tells how many they were", async () => {
  // Three weeks: episode 1 by many in each, episode 3 by nine in one of them, episode 4 by six in one and by seven in another.
  for (const back of [14, 7, 0])
    await step({ who: "a", episode: 1, people: 100, further: 60, back });
  await step({ who: "b", episode: 3, people: 9, back: 7 });
  await step({ who: "c", episode: 4, people: 6, back: 14 });
  await step({ who: "c", episode: 4, people: 7, back: 7 });
  await step({ who: "d", episode: 5, people: 50 });
  await signals(
    "select md5('d0' || i)::uuid, 'wall_tapped', case when i <= 30 then 6 else 5 end, 90 from generate_series(1, 39) i",
  );
  for (const back of [14, 7, 0]) await walkAll(back * 24 + 3);
  const all = await page("walk");
  const people = (/** @type {any} */ answer) =>
    answer.episodes.map((/** @type {any} */ e) => e.people);
  const weeks = [];
  for (const week of all.weeks) weeks.push(people(await page(`walk?week=${String(week)}`)));
  // Nine alone are left out of the sum too, or the sum less the weeks would tell them. Six and seven are thirteen together.
  assert.deepEqual(people(all), [300, 180, null, 13, 50, null]);
  assert.deepEqual(weeks, [
    [100, 60, null, null, null, null],
    [100, 60, null, null, null, null],
    [100, 60, null, null, 50, null],
  ]);
  const day = (await page("interest?days=7")).days[0];
  assert.deepEqual(
    [day.asked, day.episodes],
    [null, [{ number: 6, people: 30, of_100: null }]],
    "39 asked: less the 30, nine are left",
  );
});

test("when all but a few go on, the page says so and not how many, and the loss is told no finer than the groups are", async () => {
  await step({ who: "a", episode: 1, people: 200, further: 193 });
  await step({ who: "b", episode: 3, people: 100, further: 50 });
  await step({ who: "c", episode: 3, people: 100, further: 95, back: 7 });
  for (const back of [7, 0]) await walkAll(back * 24 + 3);
  const { episodes, loss } = await page("walk");
  assert.deepEqual(episodes[0], { number: 1, people: 200, went_on: null, few: "stayed" });
  // Of the first week it says that nearly all went on, so the five who stayed count here as gone on: 150, not 145.
  assert.deepEqual(episodes[2], { number: 3, people: 200, went_on: 150, few: null });
  // Nobody of the 193 went on: the page knows fewer than ten, so at least 95 of 100 stopped.
  assert.deepEqual(loss, { episode: 2, of_100: 95 });
});
