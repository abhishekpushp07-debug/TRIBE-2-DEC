// VD-617.01, VD-617.02, VD-617.08: two to five dramas or episodes of one channel on the same days, by one rule.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DAY, HOUR, admin, asActor, asWorker, newAccount, uuid } from "./drama-lab.ts";
import {
  byHand,
  count,
  creator,
  dayOf,
  dice,
  get,
  plant,
  play,
  released,
  total,
} from "./compare-lab.ts";

/** @typedef {import("./compare-lab.ts").Out} Out */

const roll = dice(109);
const day = (/** @type {number} */ back) => dayOf(Date.now() - back * DAY);
/** Midnight in India so many days ago. @param {number} back */
const midnight = (back) => Date.parse(`${day(back)}T00:00:00+05:30`);
/** @type {Out[]} */
const five = [];
for (const back of [40, 60, 80, 100, 120])
  five.push(await released(midnight(back), { episodes: 7 }));
/** 400 plays of 90 people in the last twenty days, a different share of them to the end. */
const records = five.flatMap((drama, d) => {
  const people = Array.from({ length: 90 }, () => uuid());
  return Array.from({ length: 400 }, () => {
    const seconds = Math.round(roll() * (60 + d * 12) * 1000) / 1000;
    return play({
      viewer: people[Math.floor(roll() * 90)] ?? "",
      episode: drama.episodes[Math.floor(roll() * 7)]?.id ?? "",
      at: midnight(20) + roll() * 20 * DAY,
      seconds,
      finished: seconds > 55,
    });
  }).flat();
});
await plant(records);
await count();

/** @type {[string, ...string[]]} */
const ids = [five[0]?.id ?? "", ...five.slice(1).map((d) => d.id)];
const range = `from=${day(14)}&to=${day(1)}`;
/** @param {string} word @param {string[]} of */
const ask = (word, of) => get(`compare?${word}=${of.join(",")}&${range}`);
/** The 35 episodes, drama after drama. */
const parts = five.flatMap((d) => d.episodes.map((e) => e.id));
/** By hand: what these episodes brought in on the 14 days. @param {string[]} episodes */
const hand = (episodes) =>
  total(
    byHand(records, ({ day: on, episode }) => {
      const inside = on >= day(14) && on <= day(1);
      return inside && episodes.includes(episode) ? [on] : [];
    }).values(),
  );

test("VD-617.01 five dramas on the same 14 days: views, watch time and share finished equal the count by hand", async () => {
  const { status, body } = await ask("dramas", ids);
  assert.equal(status, 200, JSON.stringify(body));
  assert.deepEqual(
    body.items.map((/** @type {any} */ x) => x.id),
    ids,
    "in the order they were asked for",
  );
  for (const [i, drama] of five.entries()) {
    const want = hand(drama.episodes.map((e) => e.id));
    const got = body.items[i];
    assert.deepEqual(
      [got.views, got.watched_ms, got.finish_share],
      [want.views, want.played_ms, want.finishes / want.starts],
    );
    assert.equal(got.line.length, 14);
  }
  const most = body.items.toSorted(
    (/** @type {any} */ a, /** @type {any} */ b) => b.views - a.views,
  );
  assert.equal(body.best.views, most[0].id);
});

test("VD-617.01 episodes of one drama, or of several, are compared by the same rule", async () => {
  const some = [...parts.slice(0, 2), ...parts.slice(27, 28)];
  const { status, body } = await ask("episodes", some);
  assert.equal(status, 200, JSON.stringify(body));
  for (const [i, id] of some.entries()) {
    const want = hand([id]);
    assert.deepEqual(
      [body.items[i].views, body.items[i].watched_ms, body.items[i].finish_share],
      [want.views, want.played_ms, want.finishes / want.starts],
    );
  }
});

test("VD-617.01 one item, six, the same twice, both kinds, no kind and days that are no days: 400 with the field's name", async () => {
  const all = `dramas=${ids.join(",")}`;
  const [one] = ids;
  /** @type {[string, string][]} */
  const wrong = [
    [`dramas=${one}&${range}`, "dramas"],
    [`${all},${uuid()}&${range}`, "dramas"],
    [`episodes=${parts.slice(0, 1).join(",")}&${range}`, "episodes"],
    [`episodes=${parts.slice(0, 6).join(",")}&${range}`, "episodes"],
    [`dramas=${one},${one}&${range}`, "dramas"],
    [`dramas=${one},x&${range}`, "dramas.1"],
    [`${all}&episodes=${parts.slice(0, 2).join(",")}&${range}`, "episodes"],
    [range, "dramas"],
    [all, "first"],
    [`${all}&${range}&first=7d`, "first"],
    [`${all}&first=3d`, "first"],
    [`${all}&from=${day(1)}`, "to"],
    [`${all}&from=${day(1)}&to=${day(5)}`, "to"],
    [`${all}&from=${day(5)}&to=${day(0)}`, "to"],
    [`${all}&from=${day(367)}&to=${day(1)}`, "from"],
    [`${all}&from=2026-02-30&to=${day(1)}`, "from"],
  ];
  for (const [query, field] of wrong) {
    const { status, body } = await get(`compare?${query}`);
    assert.deepEqual(
      [status, body.code, body.issues[0].path],
      [400, "VALIDATION_FAILED", field],
      query,
    );
  }
});

/** What an answer says, without the number of this one request. @param {any} body */
const said = (body) =>
  Object.fromEntries(Object.entries(body).filter(([name]) => name !== "correlationId"));

test("VD-617.02 an own and a foreign id: the same 404 as for one that never was; signed out and an ended session: 401", async () => {
  const stranger = await newAccount();
  const foreign = await released(midnight(30), { owner: stranger.id });
  const [mine] = ids;
  const unknown = said((await ask("dramas", [mine, uuid()])).body);
  assert.equal(unknown.status, 404);
  /** @type {[string, string[], import("@tribe/fixtures").SeededAccount][]} */
  const closed = [
    ["dramas", [mine, foreign.id], creator],
    ["dramas", [foreign.id, mine], creator],
    ["episodes", [...parts.slice(0, 1), ...foreign.episodes.slice(0, 1).map((e) => e.id)], creator],
    ["dramas", ids, stranger],
    ["episodes", parts.slice(0, 5), stranger],
  ];
  for (const [word, of, who] of closed) {
    const { status, body } = await get(`compare?${word}=${of.join(",")}&${range}`, who);
    assert.equal(status, 404);
    assert.deepEqual(said(body), unknown, "not a word about which one, or why");
  }
  const five14 = `compare?dramas=${ids.join(",")}&${range}`;
  assert.equal((await get(five14, null)).status, 401);
  const ended = await newAccount();
  await admin.query("update app.sessions set revoked_at = now() where account_id = $1", [ended.id]);
  assert.equal((await get(five14, ended)).status, 401);
});

test("VD-617.02 by plain SQL a stranger reads no number of the comparison either", async () => {
  const stranger = await newAccount();
  const [{ channel_id: channel }] = (
    await admin.query("select channel_id from app.dramas where id = $1", [ids[0]])
  ).rows;
  /** @param {string} who */
  const read = async (who) => {
    const rows = await asActor(
      who,
      `select (select count(*)::int from app.studio_days($1, $2, $3, $4)) as days, (select count(*)::int from app.studio_ages($1, $2)) as ages`,
      [channel, ids, day(14), day(1)],
    );
    return [rows[0]?.days > 0, rows[0]?.ages > 0];
  };
  assert.deepEqual(await read(creator.id), [true, true]);
  assert.deepEqual(await read(stranger.id), [false, false]);
  await assert.rejects(asActor(creator.id, "select * from app.age_counts"), { code: "42501" });
});

/** 12 people and one more for each day back watch 20 s of its second episode at noon. @param {Out} drama @param {number} back */
const noon = (drama, back) =>
  Array.from({ length: 12 + back }, () =>
    play({ episode: drama.episodes[1]?.id ?? "", at: midnight(back) + 12 * HOUR, seconds: 20 }),
  ).flat();

test("VD-617.08 a drama hidden on days 4 and 5 of 7: both are closed, the average is that of 5 days, and the other is unchanged", async () => {
  const [hidden, other] = [await released(midnight(50)), await released(midnight(51))];
  const week = `from=${day(7)}&to=${day(1)}`;
  const pair = `compare?dramas=${hidden.id},${other.id}&${week}`;
  for (const back of [7, 6, 5, 2, 1])
    for (const drama of [hidden, other]) await plant(noon(drama, back));
  await count();
  const before = await get(pair);
  assert.equal(before.status, 200, JSON.stringify(before.body));
  assert.deepEqual(before.body.items[0].average, { units: 7, views: 11.6, watched_ms: 231_429 });

  const set = (/** @type {string} */ state) =>
    asActor(creator.id, "update app.dramas set state = $2 where id = $1", [hidden.id, state]);
  await set("hidden");
  await set("published");
  // It happened four days ago, for two days.
  await admin.query(
    "update app.closed_times set closed_at = $2, opened_at = $3 where subject_id = $1",
    [hidden.id, new Date(midnight(4)), new Date(midnight(2))],
  );
  const { body } = await get(pair);
  const [gap, same] = body.items;
  assert.deepEqual(
    gap.line.map((/** @type {any} */ u) => [u.at, u.closed]),
    [1, 2, 3, 4, 5, 6, 7].map((at) => [at, at === 4 || at === 5]),
  );
  assert.deepEqual(gap.average, { units: 5, views: 16.2, watched_ms: 324_000 });
  assert.deepEqual([gap.views, gap.complete], [81, true]);
  assert.deepEqual(same, before.body.items[1]);
  assert.equal(body.best.views, null, "on the days when both were open they are equal");
});

/** The days of the last week on which each of these is closed. @param {string} word @param {string[]} of */
async function closedDays(word, of) {
  const { status, body } = await get(`compare?${word}=${of.join(",")}&from=${day(7)}&to=${day(1)}`);
  assert.equal(status, 200, JSON.stringify(body));
  return body.items.map((/** @type {any} */ item) =>
    item.line.flatMap((/** @type {any} */ u) => (u.closed === true ? [u.at] : [])),
  );
}
/** It happened so long after midnight, `back` days ago. @param {string} subject @param {number} back @param {[number, number]} hours */
const happened = (subject, back, [from, to]) =>
  admin.query("update app.closed_times set closed_at = $2, opened_at = $3 where subject_id = $1", [
    subject,
    new Date(midnight(back) + from * HOUR),
    new Date(midnight(back) + to * HOUR),
  ]);

test("VD-617.08 a hold by the platform closes a drama and each of its episodes, and no other", async () => {
  const [held, other] = [await released(midnight(50)), await released(midnight(51))];
  const own = [held, other].map((drama) => drama.episodes[1]?.id ?? "");
  for (const state of [true, false])
    await asWorker("update app.dramas set held = $2 where id = $1", [held.id, state]);
  await happened(held.id, 3, [9, 21]);
  assert.deepEqual(await closedDays("dramas", [held.id, other.id]), [[5], []]);
  assert.deepEqual(await closedDays("episodes", own), [[5], []]);
  await asWorker("update app.dramas set held = true where id = $1", [held.id]);
  await admin.query("update app.closed_times set closed_at = $1 where opened_at is null", [
    new Date(midnight(2)),
  ]);
  assert.deepEqual(await closedDays("dramas", [held.id, other.id]), [[5, 6, 7], []], "still held");
});

test("VD-617.08 an episode and its drama away in the same 40 minutes were away for 40 minutes: no closed day", async () => {
  const drama = await released(midnight(50));
  const [, , , , , last] = drama.episodes;
  assert.ok(last);
  const set = (
    /** @type {string} */ table,
    /** @type {string} */ id,
    /** @type {string} */ state,
  ) => asActor(creator.id, `update app.${table} set state = $2 where id = $1`, [id, state]);
  await set("episodes", last.id, "hidden");
  await set("dramas", drama.id, "hidden");
  await set("dramas", drama.id, "published");
  await set("episodes", last.id, "published");
  const pair = [last.id, drama.episodes[0]?.id ?? ""];
  for (const subject of [last.id, drama.id]) await happened(subject, 4, [10, 10 + 40 / 60]);
  assert.deepEqual(await closedDays("episodes", pair), [[], []]);
  await happened(drama.id, 4, [10.5, 11.5]);
  assert.deepEqual(await closedDays("episodes", pair), [[4], [4]], "90 minutes, and 60");
});
