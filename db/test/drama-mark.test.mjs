// VD-118.05 and VD-118.06 (plan 07): the one mark of a drama, coming soon, running, on pause or complete, with the episodes that
// are out of those that are planned. A thousand random histories run beside a model that knows nothing of the database.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Studio } from "./drama-studio.ts";
import { only, outcome } from "./drama.ts";

/** @typedef {{ state: string, held: boolean }} Slot */
/** `quiet`: no release for 27 days. `pause`: whether its creator was told, and whether three days have gone since.
 * @typedef {{ id: string, slots: Slot[], planned: number | null, completed: boolean, quiet: boolean, pause: "no" | "told" | "over" }} Drama */
/** What one drama does in one step: the numbers it touches, or its new plan. @typedef {{ m: Drama, at: number[] }} Step */
/** @typedef {[string, "creator" | "platform", string]} Change */

/** @type {Studio} */
let studio;
/** @type {(typeof import("../../apps/worker/dist/src/quiet.js"))["tellQuiet"]} */
let tellQuiet;
before(async () => {
  studio = await Studio.open("mark");
  const there = "select to_regproc('app.drama_mark') is not null as word";
  assert.equal(only(await studio.s.seed(there)).word, true, "a drama has a mark");
  ({ tellQuiet } = await import("../../apps/worker/dist/src/quiet.js"));
});
after(() => studio.s.close());

const HISTORIES = 1000;
const STEPS = 12;
let seed = 118_05;
/** A whole number from 0 up to, and without, `n`; the same row of numbers on every run. @param {number} n */
function dice(n) {
  seed = (seed * 48_271) % 2_147_483_647;
  return seed % n;
}
/** @template T @param {readonly T[]} list */
const one = (list) => list.slice(dice(list.length)).slice(0, 1);

/** @param {Drama} m @param {(slot: Slot) => boolean} is */
const numbers = (m, is) => m.slots.flatMap((slot, i) => (is(slot) ? [i + 1] : []));
/** @param {string} state */
const stands = (state) => (/** @type {Slot} */ slot) => slot.state === state;
/** @param {Slot} slot */
const isOut = (slot) => slot.state === "published" && !slot.held;
/** @param {Drama} m */
const out = (m) => numbers(m, isOut).length;
/** @param {Drama} m */
function mark(m) {
  const whole = m.completed && m.planned !== null && out(m) === m.planned;
  const going = m.pause === "over" ? "paused" : "running";
  const word = whole ? "complete" : going;
  return { word: out(m) === 0 ? "soon" : word, released: out(m), planned: m.planned };
}

/** What becomes of the slots a move touches. @type {Record<string, Partial<Slot>>} */
const TURNS = {
  release: { state: "published" },
  schedule: { state: "scheduled" },
  unschedule: { state: "draft" },
  hide: { state: "hidden" },
  show: { state: "published" },
  hold: { held: true },
  lift: { held: false },
  remove: { state: "removed" },
  restore: { state: "published" },
};
/** Said already: nothing changes. @param {Drama} m @param {number} n */
const said = (m, n) => m.completed && m.planned === n;
/** What a move does beside that. @type {Record<string, (m: Drama, n: number) => Partial<Drama>>} */
const EFFECTS = {
  release: () => ({ quiet: false, pause: "no" }),
  schedule: () => ({ pause: "no" }),
  plan: (m, n) => ({ planned: n, completed: m.completed && (m.planned === n || out(m) === n) }),
  complete: (m, n) => (said(m, n) ? {} : { completed: true, planned: n, pause: "no" }),
  open: () => ({ completed: false }),
};
/** A plan is never below a number that is out. @param {string} move @param {Step} step */
function effect(move, { m, at }) {
  const { [move]: to } = TURNS;
  Object.assign(m, EFFECTS[move]?.(m, at[0] ?? 0));
  if (to === undefined) return;
  for (const n of at) Object.assign(m.slots[n - 1] ?? {}, to);
  if (m.planned !== null && to.state === "published") m.planned = Math.max(m.planned, ...at);
}

/** @param {Drama} m */
const waiting = (m) => numbers(m, (slot) => slot.state === "draft" || slot.state === "scheduled");
/** What a drama may do next; nothing in the list: not this. @type {Record<string, (m: Drama) => number[]>} */
const CHOICES = {
  release: (m) => waiting(m).slice(0, 1 + dice(8)),
  schedule: (m) => numbers(m, stands("draft")).slice(0, 1),
  unschedule: (m) => one(numbers(m, stands("scheduled"))),
  hide: (m) => one(numbers(m, isOut).filter((n) => n > 5)),
  show: (m) => one(numbers(m, stands("hidden"))),
  hold: (m) => one(numbers(m, isOut)),
  lift: (m) => one(numbers(m, (slot) => slot.held && slot.state === "published")),
  remove: (m) => one(numbers(m, isOut)),
  restore: (m) => one(numbers(m, stands("removed"))),
  plan: () => [1 + dice(45)],
  complete: (m) => [m.planned ?? m.slots.length],
  open: () => [0],
  month: () => [0],
};
const MOVES = Object.keys(CHOICES);
/** Whether the rules let it. @param {string} move @param {Drama} m @param {number} n */
function allowed(move, m, n) {
  if (move === "plan") return n >= Math.max(0, ...numbers(m, stands("published")));
  return move !== "complete" || said(m, n) || out(m) >= n;
}

/** The statement of each move over many dramas at once: $1 their ids, $2 the numbers. */
const EPISODES = "update app.episodes e set";
const THESE =
  "from unnest($1::uuid[], $2::int[]) x (id, n) where e.drama_id = x.id and e.number = x.n returning e.id";
const DRAMAS = "update app.dramas d set";
const OF = "from unnest($1::uuid[], $2::int[]) x (id, n) where d.id = x.id returning d.id";
const DATED = "state = 'scheduled', release_at = now() + interval '9 days'";
/** @type {Change[]} */
const CHANGES = [
  ["release", "creator", `${EPISODES} state = 'published' ${THESE}`],
  ["schedule", "creator", `${EPISODES} ${DATED} ${THESE}`],
  ["unschedule", "creator", `${EPISODES} state = 'draft', release_at = null ${THESE}`],
  ["hide", "creator", `${EPISODES} state = 'hidden' ${THESE}`],
  ["show", "creator", `${EPISODES} state = 'published' ${THESE}`],
  ["hold", "platform", `${EPISODES} held = true ${THESE}`],
  ["lift", "platform", `${EPISODES} held = false ${THESE}`],
  ["remove", "platform", `${EPISODES} state = 'removed' ${THESE}`],
  ["restore", "platform", `${EPISODES} state = 'published' ${THESE}`],
  ["plan", "creator", `${DRAMAS} planned_episodes = n ${OF}`],
  ["complete", "creator", `${DRAMAS} completed = true ${OF}`],
  ["open", "creator", `${DRAMAS} completed = false ${OF}`],
];

/** The API's login may work 900 ms on a statement, so a few dozen dramas move at a time. */
const AT_ONCE = 40;
/** @param {string} who @param {string} sql @param {Step[]} steps */
async function send(who, sql, steps) {
  const rows = [];
  for (let i = 0; i < steps.length; i += AT_ONCE) {
    const some = steps.slice(i, i + AT_ONCE);
    const pairs = some.flatMap(({ m, at }) => at.map((n) => /** @type {const} */ ([m.id, n])));
    const values = [pairs.map(([id]) => id), pairs.map(([, n]) => n)];
    const mine = who === "creator";
    const sent = mine ? studio.s.as(studio.creator, sql, values) : studio.s.asWorker(sql, values);
    rows.push(...(await sent));
  }
  return rows;
}
/** One kind of move for all dramas that chose it. What the rules refuse is sent alone, and must be. @param {Change} change @param {Step[]} steps */
async function moveAll([move, who, sql], steps) {
  const fine = steps.filter(({ m, at: [n = 0] }) => allowed(move, m, n));
  const wrong = steps.filter((step) => !fine.includes(step));
  for (const step of wrong)
    assert.equal(await outcome(send(who, sql, [step])), "TR005", `${move} ${step.at.join()}`);
  // The first five go out in a statement of their own, before the rest.
  for (const late of move === "release" ? [false, true] : [null]) {
    const at = (/** @type {number} */ n) => late === null || n > 5 === late;
    const some = fine.map((step) => ({ m: step.m, at: step.at.filter(at) }));
    await send(
      who,
      sql,
      some.filter((step) => step.at.length > 0),
    );
  }
  for (const step of fine) effect(move, step);
  return wrong.length;
}

/** Its creator hears of the pause that comes: it runs, nothing went out for 27 days and nothing has a date. @param {Drama} m */
function isTold(m) {
  const still = m.quiet && m.pause === "no" && mark(m).word === "running";
  return still && numbers(m, stands("scheduled")).length === 0;
}
/** 27 days without a release for these, then the worker's round over all of them, then three days more. @param {Drama[]} all @param {Drama[]} chosen */
async function month(all, chosen) {
  const ids = [chosen.map((m) => m.id)];
  await studio.s.seed(
    "update app.releases set released_at = released_at - interval '27 days' where drama_id = any ($1)",
    ids,
  );
  for (const m of chosen) m.quiet = true;
  while ((await tellQuiet(studio.s.worker, "test-worker")) > 0);
  for (const m of all.filter(isTold)) m.pause = "told";
  await studio.s.seed(
    "update app.dramas set pause_at = pause_at - interval '3 days' where id = any ($1)",
    ids,
  );
  for (const m of chosen.filter(({ pause }) => pause === "told")) m.pause = "over";
}

const SEEDS = [
  `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made)
     select $1, $2, 'T', 'hi', '{family}', 'U', false from generate_series(1, ${HISTORIES})`,
  `insert into app.episodes (drama_id, owner_id, number)
     select x.id, $3, n from unnest($1::uuid[], $2::int[]) x (id, count), generate_series(1, x.count) n`,
  `insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, sha256, duration_ms, package, digest, manifest)
     select owner_id, drama_id, id, 'episode', 1, '{x}', id::text, 'ready', repeat('a', 64), 90000, replace(id::text, '-', ''), repeat('b', 64), '{"v":1}' from app.episodes`,
  "update app.episodes e set media_id = m.id from app.media_assets m where m.episode_id = e.id",
];
/** @param {string} id @param {number} count @returns {Drama} */
const fresh = (id, count) => ({
  id,
  planned: null,
  completed: false,
  quiet: false,
  pause: "no",
  slots: Array.from({ length: count }, () => ({ state: "draft", held: false })),
});
/** Many public dramas of 1 to 40 finished episodes that are not out yet. @returns {Promise<Drama[]>} */
async function many() {
  const [dramas = "", episodes = "", ...rest] = SEEDS;
  await studio.s.seed(dramas, [studio.channel, studio.creator.id]);
  const made = await studio.s.seed("select id from app.dramas order by id");
  const all = made.map(({ id }) => fresh(id, dice(4) === 0 ? 40 : 1 + dice(12)));
  const slots = [all.map((m) => m.id), all.map((m) => m.slots.length), studio.creator.id];
  await studio.s.seed(episodes, slots);
  for (const sql of [...rest, "analyze"]) await studio.s.seed(sql);
  const steps = all.map((m) => ({ m, at: [0] }));
  await send("creator", `${DRAMAS} state = 'published' ${OF}`, steps);
  return all;
}

/** What each drama does next, by its move. The first step is a release for all. @param {Drama[]} all @param {boolean} first @returns {Map<string, Step[]>} */
function choose(all, first) {
  const chosen = all.flatMap((m) => {
    const able = MOVES.map((move) => ({ move, m, at: CHOICES[move]?.(m) ?? [] }));
    const real = able.filter(({ at }) => at.length > 0);
    return first ? real.slice(0, 1) : one(real);
  });
  return Map.groupBy(chosen, ({ move }) => move);
}
/** Every mark as a guest reads it, beside the model's. @param {Drama[]} all @param {string} when */
async function compare(all, when) {
  const read =
    "select d.id, to_jsonb(k) as mark from app.dramas d cross join lateral app.drama_mark(d) k";
  const found = new Map((await studio.s.as(null, read)).map((row) => [row.id, row.mark]));
  for (const m of all) assert.deepEqual(found.get(m.id), mark(m), `${when}: ${JSON.stringify(m)}`);
}

test("VD-118.05 a thousand random histories: every mark and every count is the model's, and what does not fit is refused", async (t) => {
  const all = await many();
  const seen = new Set();
  let refused = 0;
  for (let step = 0; step < STEPS; step += 1) {
    const chosen = choose(all, step === 0);
    for (const change of CHANGES) refused += await moveAll(change, chosen.get(change[0]) ?? []);
    const still = chosen.get("month") ?? [];
    await month(
      all,
      still.map(({ m }) => m),
    );
    await compare(all, `step ${step}`);
    for (const m of all) seen.add(mark(m).word);
  }
  t.diagnostic(`${all.length} histories of ${STEPS} steps, 0 wrong, ${refused} moves refused`);
  assert.deepEqual([...seen].toSorted(), ["complete", "paused", "running", "soon"]);
  assert.ok(refused > 100, "enough of them did not fit");
  const filter =
    "select s.drama_id as id, substring(s.words::text from '#complete') as word from app.search_dramas s";
  const complete = all.filter((m) => mark(m).word === "complete").map((m) => m.id);
  const found = (await studio.s.seed(filter))
    .filter(({ word }) => word !== null)
    .map(({ id }) => id);
  assert.deepEqual(found.toSorted(), complete.toSorted(), "the search's filter says the same");
});
