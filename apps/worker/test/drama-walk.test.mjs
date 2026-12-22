// VD-612, VD-613: the walk itself. Its numbers do not depend on when a record arrives, how often, or how the steps are cut.
import assert from "node:assert/strict";
import { test } from "node:test";
import { walk } from "../dist/src/watch/walk.js";
import { crowd, signals, walkAll } from "../../../db/test/walk-lab.ts";
import { now, rollAll } from "../../../db/test/roll-lab.ts";
import {
  admin,
  asActor,
  newAccount,
  rowOf,
  rowsOf,
  uuid,
  worker,
} from "../../../db/test/drama-lab.ts";

const TOTALS = {
  walk_weeks: "week::text, started, app.known(people) as people, app.known(went_on) as went_on",
  wall_places: "nth, finished, saw, tapped, opened",
  walk_days: "day::text, finished, asked, app.known(wishes) as wishes, app.known(taps) as taps",
  door_weeks: "week::text, door, visits, seconds, people, brought, reached, viewers",
};
// A number that came and went again leaves a nought behind: these say the same with it and without.
await admin.query(`create function app.known(integer[]) returns text language sql as $$ select regexp_replace(array_to_string($1, ','), '(,?0)+$', '') $$;
  create function app.known(jsonb) returns jsonb language sql as $$ select jsonb_object_agg(key, value) from jsonb_each($1) where value <> '0' $$`);
/** Every number of this drama. */
async function totals() {
  /** @type {Record<string, any>} */
  const out = {};
  for (const [table, columns] of Object.entries(TOTALS))
    out[table] = await rowsOf(
      `select ${columns} from app.${table} where drama_id = $1 order by 1, 2`,
      [now.drama.id],
    );
  return out;
}

/** Always the same sequence, from 0 to 1. */
const dice = { seed: 7 };
const chance = () => (dice.seed = (dice.seed * 48_271) % 2_147_483_647) / 2_147_483_647;
/** @template T @param {readonly T[]} list */
const pick = (list) => String(list[Math.floor(chance() * list.length)]);
const DOORS = ["feed", "search", "share", "channel", "next", "list", "alert", "other"];
/** One record of the last hours by one of these people: a play, or every fifth time a lock or a wish. */
const record = (/** @type {string[]} */ people, /** @type {number} */ i) => {
  const [viewer, minutes, door] = [
    pick(people),
    String(10 + Math.floor(chance() * 140)),
    pick(DOORS),
  ];
  const [ask, episode, watched] = [
    pick(["wall_seen", "wall_tapped", "tell_me"]),
    pick([1, 2, 3, 4, 5, 6]),
    pick([900, 5000, 40_000]),
  ];
  return i % 5 === 0
    ? { send: signals, row: `('${viewer}'::uuid, '${ask}', 6, ${minutes})` }
    : {
        send: crowd,
        row: `('${viewer}'::uuid, ${episode}, ${minutes}, '${door}', '${door}', ${watched})`,
      };
};
async function sendAll(/** @type {ReturnType<typeof record>[]} */ records) {
  for (const send of [crowd, signals])
    await send(
      `values ${records
        .filter((r) => r.send === send)
        .map((r) => r.row)
        .join(", ")}`,
    );
}

test("the numbers are the same whatever order the records come in, however the steps are cut, and when a guest signs in", async () => {
  /** @type {{ id: string, guests: string[] }[]} */
  const people = [];
  for (let i = 0; i < 8; i++)
    people.push({ id: (await newAccount()).id, guests: [uuid(), uuid()] });
  const signIn = async () => {
    for (const { id, guests } of people)
      for (const guest of guests) await asActor(id, "select app.viewer_merge($1)", [guest]);
  };
  const viewers = people.flatMap(({ id, guests }) => [id, ...guests]);
  const all = Array.from({ length: 400 }, (_, i) => record(viewers, i));
  // Everybody has signed in and everything is there at once.
  await signIn();
  await sendAll(all);
  await walkAll();
  const once = await totals();
  assert.deepEqual([once.walk_weeks.length > 0, once.door_weeks.length], [true, 8]);
  // The same records in another order, a few at a time, and the guests sign in halfway.
  await admin.query(
    `truncate app.walkers, app.walk_weeks, app.walk_days, app.door_weeks, app.watch_joins, app.watch_events, app.watch_signals, app.watch_viewers`,
  );
  await admin.query("update app.wall_places set (finished, saw, tapped, opened) = (0, 0, 0, 0)");
  const mixed = all
    .map((r) => ({ r, place: chance() }))
    .sort((a, b) => a.place - b.place)
    .map(({ r }) => r);
  for (let i = 0; i < 8; i++) {
    if (i === 4) await signIn();
    await sendAll(mixed.slice(i * 50, i * 50 + 50));
    await walkAll();
  }
  assert.deepEqual(await totals(), once);
});

test("a step goes on where the last one ended, does nothing before five minutes are together, and only one worker takes it", async () => {
  await crowd(
    `select md5('p' || i)::uuid, 1, i, 'feed', 'feed', 5000 from generate_series(3, 122) i`,
  );
  await rollAll();
  await admin.query(
    "update app.walk_rolls set done_to = date_trunc('minute', now()) - interval '3 hours', span_s = 3600",
  );
  const at = async () =>
    await rowOf(
      "select extract(epoch from date_trunc('minute', now()) - done_to)::int / 60 as ago, span_s from app.walk_rolls",
    );
  const both = await Promise.all([walk(worker, "w-1"), walk(worker, "w-2")]);
  assert.deepEqual(both.toSorted(), [false, true]);
  assert.deepEqual(await at(), { ago: 120, span_s: 3600 });
  assert.deepEqual(
    [await walk(worker, "w-1"), await walk(worker, "w-1"), await walk(worker, "w-1")],
    [true, true, false],
  );
  assert.ok((await at()).ago <= 1);
  assert.equal(
    (
      await rowOf("select sum(started)::int as n from app.walk_weeks where drama_id = $1", [
        now.drama.id,
      ])
    ).n,
    120,
  );
});

test("a step that fails changes nothing and is tried again at half its size", async (t) => {
  await crowd(
    `select md5('p' || i)::uuid, 1, 100, 'feed', 'feed', 5000 from generate_series(1, 20) i`,
  );
  await rollAll();
  await admin.query(
    "update app.walk_rolls set done_to = now() - interval '3 hours', span_s = 3600",
  );
  const before = await rowOf("select done_to from app.walk_rolls");
  await admin.query(
    "alter table app.walk_days add constraint broken check (day is null) not valid",
  );
  const mend = () => admin.query("alter table app.walk_days drop constraint if exists broken");
  t.after(mend);
  await crowd(
    `select md5('p' || i)::uuid, 5, 170, 'feed', 'feed', 40000 from generate_series(1, 20) i`,
  );
  await rollAll();
  await assert.rejects(walk(worker, "w-1"), { code: "23514" });
  assert.deepEqual(await rowOf("select done_to, span_s from app.walk_rolls"), {
    ...before,
    span_s: 1800,
  });
  assert.equal((await rowOf("select count(*)::int as n from app.walkers")).n, 0);
  await mend();
  while (await walk(worker, "w-1")) continue;
  assert.equal((await rowOf("select count(*)::int as n from app.walkers")).n, 20);
});
