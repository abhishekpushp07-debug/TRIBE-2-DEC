// VD-617.04: does an episode do better or worse than usual for its drama, and what is usual there.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DAY, HOUR, admin, asActor, newAccount, uuid } from "./drama-lab.ts";
import { clockTime, count, creator, get, plant, play, released } from "./compare-lab.ts";

/** @typedef {import("./compare-lab.ts").Out} Out */
/** So many people see this episode, spread over some hours after a moment.
 * @param {string} episode @param {number} people @param {{ at: number, hours: number }} when */
const seen = (episode, people, { at, hours }) =>
  Array.from({ length: people }, (_, i) =>
    play({ episode, at: at + ((i + 0.5) / people) * hours * HOUR, seconds: 10 }),
  ).flat();
/** @param {Out} drama */
const usual = async (drama, who = creator) => get(`dramas/${drama.id}/usual`, who);

/** The rule a second time: the middle half of the ten episodes nearest in number, wider by its own width, or by what chance alone
 * moves a count. @param {number[]} views @param {number} at */
function range(views, at) {
  const near = views
    .map((v, i) => ({ v, away: Math.abs(i - at) }))
    .filter((x) => x.away > 0)
    .sort((a, b) => a.away - b.away) // of two that are equally far the earlier one stays first
    .slice(0, 10)
    .map((x) => x.v)
    .sort((a, b) => a - b);
  /** @param {number} part */
  const cut = (part) => {
    const place = (near.length - 1) * part;
    const low = near[Math.floor(place)] ?? 0;
    return low + ((near[Math.ceil(place)] ?? 0) - low) * (place % 1);
  };
  const wide = Math.max(cut(0.75) - cut(0.25), 2 * Math.sqrt(cut(0.5)));
  return { from: Math.max(0, Math.ceil(cut(0.25) - wide)), to: Math.floor(cut(0.75) + wide) };
}

test("VD-617.04 20 episodes with planted highs and lows: 20 right marks, each with its usual range", async () => {
  const drama = await released(clockTime(40, "20:00"), { episodes: 20 });
  const planted = { better: 210, worse: 40 };
  const markOf = (/** @type {number} */ number) => {
    if ([4, 11, 17].includes(number)) return "better";
    return [7, 14].includes(number) ? "worse" : "usual";
  };
  const views = drama.episodes.map(({ number }) => {
    const mark = markOf(number);
    return mark === "usual" ? 96 + ((number * 7) % 9) : planted[mark];
  });
  await plant(
    drama.episodes.flatMap((e, i) => [
      ...seen(e.id, views[i] ?? 0, { at: e.at, hours: 27 * 24 }),
      // After the 28th day nothing counts here: else episode 9 would look like the best of all.
      ...(e.number === 9 ? seen(e.id, 300, { at: e.at + 29 * DAY, hours: 24 }) : []),
    ]),
  );
  await count();
  const { status, body } = await usual(drama);
  assert.equal(status, 200, JSON.stringify(body));
  assert.equal(body.episodes.length, 20);
  for (const [i, episode] of drama.episodes.entries())
    assert.deepEqual(
      body.episodes[i],
      {
        id: episode.id,
        number: i + 1,
        title: `Episode ${String(i + 1)}`,
        hours: 28 * 24,
        views: views[i],
        usual: range(views, i),
        mark: markOf(i + 1),
        why: null,
      },
      `episode ${String(i + 1)}`,
    );
});

test("VD-617.04 with 4 episodes no mark and a line that says why; with 5 there are marks", async () => {
  const [four, five] = [
    await released(clockTime(35, "20:00"), { episodes: 4 }),
    await released(clockTime(35, "20:00"), { episodes: 5 }),
  ];
  await plant(
    [four, five].flatMap((d) =>
      d.episodes.flatMap((e) => seen(e.id, e.number === 2 ? 90 : 30, { at: e.at, hours: 48 })),
    ),
  );
  await count();
  const few = (await usual(four)).body.episodes;
  assert.deepEqual(
    few.map((/** @type {any} */ e) => [e.views, e.usual, e.mark, e.why]),
    [30, 90, 30, 30].map((v) => [v, null, null, "few_episodes"]),
  );
  assert.deepEqual(
    (await usual(five)).body.episodes.map((/** @type {any} */ e) => [e.mark, e.why]),
    ["usual", "better", "usual", "usual", "usual"].map((mark) => [mark, null]),
  );
});

test("VD-617.04 an episode of five hours is measured against the first five hours of the others, never against their whole life", async () => {
  const start = Date.now() - 12 * DAY - 5.5 * HOUR;
  const drama = await released(start, { episodes: 12, each: (n) => start + n * DAY });
  const newest = drama.episodes[11];
  assert.ok(newest);
  await plant(
    drama.episodes.flatMap((e) => [
      ...seen(e.id, e.number === 12 ? 60 : 20, { at: e.at, hours: 5 }),
      ...(e.number < 12 ? seen(e.id, 200, { at: e.at + 6 * HOUR, hours: 17 }) : []),
    ]),
  );
  await count();
  const last = (await usual(drama)).body.episodes[11];
  assert.deepEqual([last.hours, last.views, last.mark, last.why], [5, 60, "better", null]);
  assert.ok(last.usual.to < 60, "the 220 of their first days are not in it");
});

/** Its third episode was hidden after three days and out again six days later: the first five stay up while a later one is.
 * @param {Out} drama */
async function hideThird(drama) {
  const [, , third] = drama.episodes;
  assert.ok(third);
  /** @type {[string, number, number][]} */
  const moves = [
    ["hidden", 6, 9],
    ["hidden", 3, 3],
    ["published", 3, 3],
    ["published", 6, 9],
  ];
  for (const move of moves)
    await asActor(
      creator.id,
      "update app.episodes set state = $2 where drama_id = $1 and number between $3 and $4",
      [drama.id, ...move],
    );
  await admin.query("delete from app.closed_times where subject_id <> $1", [third.id]);
  await admin.query(
    "update app.closed_times set closed_at = $2, opened_at = $3 where subject_id = $1",
    [third.id, new Date(third.at + 3 * DAY), new Date(third.at + 9 * DAY)],
  );
}

test("VD-617.04 one that was hidden is measured up to that moment, and one that is an hour old not yet", async () => {
  const start = Date.now() - 10 * DAY - 0.5 * HOUR;
  const drama = await released(start, {
    episodes: 9,
    each: (n) => (n === 9 ? start + 10 * DAY : start),
  });
  await plant(
    drama.episodes
      .slice(0, 8)
      .flatMap((e) => [
        ...seen(e.id, 30, { at: e.at, hours: 48 }),
        ...(e.number === 3 ? [] : seen(e.id, 300, { at: e.at + 3 * DAY, hours: 72 })),
      ]),
  );
  await count();
  assert.equal((await usual(drama)).body.episodes[2].mark, "worse", "it has not come back yet");
  await hideThird(drama);
  const { episodes } = (await usual(drama)).body;
  assert.deepEqual(
    [episodes[2].hours, episodes[2].views, episodes[2].mark],
    [72, 30, "usual"],
    "three days against the first three days of the others",
  );
  assert.deepEqual([episodes[8].hours, episodes[8].mark, episodes[8].why], [0, null, "too_new"]);
});

test("VD-617.04 the marks are for those who may see the numbers", async () => {
  const drama = await released(clockTime(35, "20:00"), { episodes: 5 });
  const stranger = await newAccount();
  assert.equal((await usual(drama, stranger)).status, 404);
  assert.equal((await get(`dramas/${uuid()}/usual`)).status, 404);
  assert.equal((await get("dramas/x/usual")).status, 404);
  assert.equal((await get(`dramas/${drama.id}/usual`, null)).status, 401);
});
