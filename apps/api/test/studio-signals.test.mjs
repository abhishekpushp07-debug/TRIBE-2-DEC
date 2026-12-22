// VD-612.01, .02, .04, .12: what a lock, a wish and an end card tell, from the phone's batch to the creator's page.
import assert from "node:assert/strict";
import { test } from "node:test";
import { crowd, page, signals, walkAll } from "../../../db/test/walk-lab.ts";
import { countNow, counts, ep, now } from "../../../db/test/roll-lab.ts";
import { beacon, send, ticket } from "../../../db/test/beacon-lab.ts";
import {
  adminOf,
  DAY,
  indiaDay,
  ms,
  read,
  rowOf,
  rowsOf,
  uuid,
} from "../../../db/test/drama-lab.ts";

const said = (/** @type {string} */ kind, /** @type {number} */ at) => ({
  id: uuid(),
  at,
  kind,
  drama: String(now.drama.id),
  episode: ep(6),
});

test("4,000 sights of a lock, 700 taps, 90 wishes and 50 end cards, each sent twice, count once; an unknown kind is dropped and counted", async () => {
  const at = Date.now() - 300_000;
  const planted = { wall_seen: 4000, wall_tapped: 700, tell_me: 90, card_seen: 50 };
  const all = Object.entries(planted).flatMap(([kind, n]) =>
    Array.from({ length: n }, () => said(kind, at)),
  );
  /** @type {Map<string, string>} */
  const senders = new Map();
  const calls = Array.from({ length: all.length / 20 }, (_, i) => {
    const [viewer, part] = [uuid(), all.slice(i * 20, i * 20 + 20)];
    for (const signal of part) senders.set(signal.id, viewer);
    return { viewer, part };
  });
  for (let time = 0; time < 2; time++)
    await Promise.all(
      calls.map(async ({ viewer, part }) => {
        const answer = await read(await send(ticket(viewer), [], { signals: part }));
        assert.deepEqual([answer.accepted, answer.dropped], [20, 0]);
      }),
    );
  const strange = await read(
    await send(ticket(), [], { signals: [said("wall_kicked", at), said("tell_me", at)] }),
  );
  assert.deepEqual([strange.accepted, strange.dropped, strange.reasons], [1, 1, { kind: 1 }]);
  const rows = await rowsOf(
    "select id, viewer_id, drama_id, episode_id, happened from app.watch_signals where drama_id = $1",
    [now.drama.id],
  );
  assert.equal(rows.length, 2 * all.length + 1);
  for (const row of rows.filter((/** @type {any} */ r) => senders.has(r.id)))
    assert.deepEqual(
      [row.viewer_id, row.episode_id, Math.abs(ms(row.happened) - at) < 2000],
      [senders.get(row.id), ep(6), true],
    );
  await countNow();
  const n = async (/** @type {string} */ kind) => (await counts(kind))[0][1];
  assert.deepEqual(
    [await n("wall_seen"), await n("wall_tapped"), await n("tell_me"), await n("card_seen")],
    [4000, 700, 91, 50],
  );
});

test("the signals of a batch wait for no row that others read: another transaction holds the drama, its wall and its numbers", async (t) => {
  const other = await adminOf();
  t.after(() => other.end());
  await signals("select gen_random_uuid(), 'wall_tapped', 6, 100 from generate_series(1, 20)");
  await walkAll();
  await other.query("begin");
  for (const table of [
    "dramas where id",
    "wall_places where drama_id",
    "walk_days where drama_id",
    "day_counts where drama_id",
  ])
    await other.query(`select from app.${table} = $1 for update`, [now.drama.id]);
  const start = Date.now();
  const batch = [said("wall_seen", start), said("wall_tapped", start)];
  assert.equal(
    (await read(await send(ticket(), [beacon({ episode: ep(5) })], { signals: batch }))).accepted,
    3,
  );
  assert.equal(
    (
      await rowOf("select count(*)::int as n from app.watch_signals where id = any ($1)", [
        batch.map(({ id }) => id),
      ])
    ).n,
    2,
  );
  await other.query("rollback");
});

test("300 taps of guests without a network, each sent twice the next day, are 300 on the day before", async () => {
  const [yesterday, at] = [await indiaDay(1), Date.now() - DAY];
  const taps = Array.from({ length: 300 }, () => ({
    guest: ticket(),
    tap: said("wall_tapped", at),
  }));
  for (let time = 0; time < 2; time++)
    await Promise.all(
      taps.map(async ({ guest, tap }) => {
        assert.equal((await send(guest, [], { signals: [tap] })).status, 200);
      }),
    );
  await countNow();
  await walkAll();
  const { days } = await page("interest?days=7");
  assert.deepEqual(days, [
    {
      day: yesterday,
      finished: null,
      asked: 300,
      episodes: [{ number: 6, people: 300, of_100: null }],
    },
  ]);
});

test("of 100 who finish the free episodes in a day 30 want episode 6: 30 of 100, and other days stay as planted", async () => {
  /** One day of finishers of episode 5, and those of them who tapped the lock or asked to be told. */
  async function day(
    /** @type {number} */ back,
    /** @type {number} */ finished,
    /** @type {Record<string, number>} */ wanted,
  ) {
    const [ago, letter] = [String(back * 1440 + 100), String(back)];
    const some = (/** @type {number} */ n) => `from generate_series(1, ${String(n)}) i`;
    await crowd(
      `select md5('${letter}' || i)::uuid, 5, ${ago}, 'feed', 'feed', 40000 ${some(finished)}`,
    );
    for (const [kind, n] of Object.entries(wanted))
      await signals(`select md5('${letter}' || i)::uuid, '${kind}', 6, ${ago} - 0.1 ${some(n)}`);
  }
  await day(1, 50, { wall_tapped: 20 });
  await day(0, 100, { wall_tapped: 20, tell_me: 30 });
  for (const back of [27, 3]) await walkAll(back);
  const { days } = await page("interest?days=7");
  assert.deepEqual(
    days.map((/** @type {any} */ d) => [d.finished, d.asked, d.episodes]),
    [
      [100, 30, [{ number: 6, people: 30, of_100: 30 }]],
      [50, 20, [{ number: 6, people: 20, of_100: 40 }]],
    ],
  );
});
