// VD-118.07 (plan 07): a drama without a release, or a date for one, is on pause after 30 days, and its creator hears it 3 days
// before. The clock moves over 60 days: each day, everything that has a time in it becomes a day older.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { after, before, test } from "node:test";
import { Studio } from "../../../db/test/drama-studio.ts";
import { only } from "../../../db/test/drama.ts";

/** @type {Studio} */
let studio;
/** @type {(typeof import("../dist/src/quiet.js"))["tellQuiet"]} */
let tellQuiet;
before(async () => {
  studio = await Studio.open("quiet");
  const file = new URL("../dist/src/quiet.js", import.meta.url);
  assert.equal(existsSync(file), true, "somebody looks after quiet dramas");
  ({ tellQuiet } = await import("../dist/src/quiet.js"));
});
after(() => studio.s.close());

const OLDER = [
  "update app.releases set released_at = released_at - interval '1 day'",
  "update app.dramas set pause_at = pause_at - interval '1 day'",
  "update app.episodes set release_at = release_at - interval '1 day'",
  "update app.inbox set created_at = created_at - interval '1 day'",
];
/** A day goes by, and the worker looks at every drama, twice. The rules on what may change are for people, not for time. */
async function night() {
  await studio.s.seed("set session_replication_role = replica");
  for (const older of OLDER) await studio.s.seed(older);
  await studio.s.seed("set session_replication_role = origin");
  await tellQuiet(studio.s.worker, "test-worker");
  assert.equal(await tellQuiet(studio.s.worker, "test-worker"), 0, "nobody is told twice");
}
/** @param {string} id */
async function mark(id) {
  const read =
    "select k.word from app.dramas d cross join lateral app.drama_mark(d) k where d.id = $1";
  return only(await studio.s.as(null, read, [id])).word;
}
/** The notices about a drama in its creator's inbox: the day of the pause they name. @param {string} id */
async function heard(id) {
  const read = `select i.note as word from app.inbox i join app.episodes e on e.id = i.episode_id
    where i.kind = 'quiet' and e.drama_id = $1 order by i.created_at`;
  return (await studio.s.as(studio.creator, read, [id])).map((row) => row.word);
}
const INDIA =
  "select to_char(now() at time zone 'Asia/Kolkata' + interval '3 days', 'YYYY-MM-DD') as word";

const OUT = "state = 'published'";
const DATED = "state = 'scheduled', release_at = now() + interval '20 days'";
const UNDATED = "state = 'draft', release_at = null";
/** What the creator does with which episode on which day; from which day to before which it is on pause; when its creator is told.
 * @typedef {{ name: string, does: [number, number, string][], paused: [number, number][], told: number[] }} Plan */
/** Five dramas of nine episodes, six of them out. @type {Plan[]} */
const DRAMAS = [
  { name: "left alone", does: [], paused: [[30, 61]], told: [27] },
  { name: "released on day 28", does: [[28, 7, OUT]], paused: [[58, 61]], told: [27, 55] },
  { name: "released on day 33", does: [[33, 7, OUT]], paused: [[30, 33]], told: [27, 60] },
  {
    name: "a date from day 35 to day 40",
    does: [
      [35, 7, DATED],
      [40, 7, UNDATED],
    ],
    paused: [
      [30, 35],
      [44, 61],
    ],
    told: [27, 41],
  },
  {
    name: "released every 20 days",
    does: [
      [20, 7, OUT],
      [40, 8, OUT],
    ],
    paused: [],
    told: [],
  },
];
/** One day of one drama: how many notices its creator has now, and what the mark says in the evening. @param {string} id @param {Plan} plan @param {number} day */
async function live(id, { does, paused }, day) {
  const notices = await heard(id);
  const today = does.filter(([when]) => when === day);
  for (const [, number, change] of today) await studio.episodes(id, [number, number], change);
  const still = paused.some(([from, to]) => day >= from && day < to);
  assert.equal(await mark(id), still ? "paused" : "running", `day ${day}`);
  return notices;
}

test("VD-118.07 sixty days over five dramas: told once on day 27, on pause on day 30, running at the next release or date", async () => {
  /** @type {{ id: string, plan: Plan, notices: (string | null)[][] }[]} */
  const dramas = [];
  for (const plan of DRAMAS) {
    const id = await studio.slots(9);
    await studio.set(id, OUT);
    for (const range of /** @type {const} */ ([
      [1, 5],
      [6, 6],
    ]))
      await studio.episodes(id, range, OUT);
    dramas.push({ id, plan, notices: [[]] });
  }
  /** The day three days on, as each notice of that day has to name it. @type {(string | null)[]} */
  const named = [null];
  for (let day = 1; day <= 60; day += 1) {
    await night();
    named.push(only(await studio.s.seed(INDIA)).word);
    for (const { id, plan, notices } of dramas) notices.push(await live(id, plan, day));
  }
  for (const { plan, notices } of dramas) {
    const told = notices.flatMap((all, day) =>
      all.length > Number(notices[day - 1]?.length) ? [day] : [],
    );
    assert.deepEqual(told, plan.told, plan.name);
    assert.deepEqual(
      notices.at(-1),
      told.map((day) => named[day]),
      `${plan.name}: each names the day of the pause`,
    );
  }
});

test("VD-118.07 nobody hears of a pause who has nothing to release: complete, coming soon, hidden or held", async () => {
  const [whole, empty, hidden, held] = [
    await studio.released(6),
    await studio.slots(3),
    await studio.released(6),
    await studio.released(6),
  ];
  await studio.set(whole, "completed = true");
  await studio.set(empty, OUT);
  await studio.set(hidden, "state = 'hidden'");
  await studio.s.asWorker("update app.dramas set held = true where id = $1 returning id", [held]);
  for (let day = 1; day <= 31; day += 1) await night();
  assert.deepEqual([await mark(whole), await mark(empty)], ["complete", "soon"]);
  for (const id of [whole, empty, hidden, held]) assert.deepEqual(await heard(id), []);
});
