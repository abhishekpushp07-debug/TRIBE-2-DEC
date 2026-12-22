// VD-506 in the database: the rule for one episode and one list entry, line by line, and the order in which a join takes its rows.
import assert from "node:assert/strict";
import { test } from "node:test";
import { dramas, held, stuck } from "./join-lab.ts";
import {
  admin,
  adminOf,
  asActor,
  asApi,
  indiaDay,
  makeDay,
  newAccount,
  rowsOf,
  span,
  uuid,
  uuids,
} from "./drama-lab.ts";
import { send } from "./watch-lab.ts";

/**
 * Without a list as the API before this one called it: during a release both of them run.
 * @param {string} account @param {string} guest @param {[string, number][]} [list]
 */
async function join(account, guest, list) {
  const [given, values] = list
    ? [", $2::uuid[], $3::bigint[]", [guest, list.map(([id]) => id), list.map(([, day]) => day)]]
    : ["", [guest]];
  return (await asActor(account, `select app.viewer_merge($1${given}) as done`, values))[0]?.done;
}

/**
 * Position @ time, "!" for finished, "-" for none: what the guest has, what the account has, and what the account has then.
 * @type {[guest: string, account: string, joined: string][]}
 */
const PLACES = [
  ["100@1", "-", "100@1"],
  ["100@1!", "-", "100@1!"],
  ["-", "200@1", "200@1"],
  ["-", "200@1!", "200@1!"],
  // The guest's is older.
  ["100@1", "200@2", "200@2"],
  ["100@1!", "200@2", "200@2!"],
  ["100@1", "200@2!", "200@2!"],
  ["100@1!", "200@2!", "200@2!"],
  // The guest's is newer.
  ["100@2", "200@1", "100@2"],
  ["100@2!", "200@1", "100@2!"],
  ["100@2", "200@1!", "100@2!"],
  ["100@2!", "200@1!", "100@2!"],
  // The same moment.
  ["100@1", "200@1", "200@1"],
  ["100@1!", "200@1", "200@1!"],
  ["100@1", "200@1!", "200@1!"],
  ["100@1!", "200@1!", "200@1!"],
];
/** Days since 1970 of one entry of my list, in the same three columns. @type {[number | null, number | null, number | null][]} */
const DAYS = [
  [3, null, 3],
  [null, 3, 3],
  [1, 2, 1],
  [2, 1, 1],
  [2, 2, 2],
];
const T = Date.now() - 100_000;
const DAY = 86_400_000;
/** @param {string} viewer @param {string} episode @param {string} text */
async function put(viewer, episode, text) {
  const [, position, time, finished] = /^(\d+)@(\d)(!?)$/u.exec(text) ?? [];
  if (position === undefined) return;
  await rowsOf(
    "insert into app.watch_state (viewer_id, episode_id, position_ms, seq, finished) values ($1, $2, $3, $4, $5)",
    [viewer, episode, position, T + Number(time), finished === "!"],
  );
}

test("VD-506.02 all 16 cases of older or newer, finished or not, on one or both sides, and the day of a list entry: each equals its line", async () => {
  const [who, guest] = [await newAccount(), uuid()];
  const episodes = uuids(PLACES.length);
  for (const [i, [theirs, own]] of PLACES.entries()) {
    await put(guest, episodes[i], theirs);
    await put(who.id, episodes[i], own);
  }
  const shelf = await dramas(DAYS.length);
  /** @param {0 | 1 | 2} column @returns {[string, number][]} */
  const listed = (column) =>
    DAYS.flatMap((line, i) =>
      line[column] === null ? [] : [[shelf[i]?.id ?? "", line[column] * DAY]],
    );
  for (const [drama, day] of listed(1))
    await rowsOf(
      "insert into app.marks (account_id, target_id, kind, created_at) values ($1, $2, 'save', to_timestamp($3 / 1000.0))",
      [who.id, drama, day],
    );
  for (const [i, moved] of [14, 0].entries()) {
    const said = await join(who.id, guest, listed(0));
    assert.deepEqual(said, { moved, listed: 4, state: "joined" }, `call ${i + 1}`);
    const { places, list } = await held(who.id);
    const lines = episodes.map((/** @type {string} */ episode) => {
      const { position = 0, at = 0, finished = false } = places[episode] ?? {};
      return `${position}@${at - T}${finished ? "!" : ""}`;
    });
    assert.deepEqual(
      lines,
      PLACES.map(([, , joined]) => joined),
    );
    assert.deepEqual(new Map(list.map((x) => [x.drama, x.at])), new Map(listed(2)));
    assert.deepEqual(await held(guest), { places: {}, list: [] });
  }
});

const SMALL = "00000000-0000-4000-8000-000000000000";
const LARGE = "ffffffff-ffff-4fff-bfff-ffffffffffff";
for (const [side, guest] of /** @type {const} */ ([
  ["before", SMALL],
  ["after", LARGE],
]))
  test(`VD-506.09 a batch with records of both and the join never wait in a circle: the guest's id sorts ${side} the account's`, async (t) => {
    const who = await newAccount();
    const [one = "", two = ""] = uuids(2).toSorted();
    for (const viewer of [who.id, guest])
      for (const episode of [one, two])
        await put(viewer, episode, viewer === guest ? "100@2" : "200@1");
    // The batch stops in the middle: it has the first viewer's first row and waits for his second.
    const lock = await adminOf();
    t.after(() => lock.end());
    await lock.query("begin");
    const [first = ""] = [who.id, guest].toSorted();
    await lock.query(
      "select from app.watch_state where viewer_id = $1 and episode_id = $2 for update",
      [first, two],
    );
    const viewers = [who.id, who.id, guest, guest];
    const batch = send(4, T + 5, { viewers, episodes: [one, two, one, two] });
    await stuck(1);
    const joined = join(who.id, guest);
    await stuck(2);
    await lock.query("rollback");
    await batch;
    assert.deepEqual(await joined, { moved: 2, listed: 0, state: "joined" });
    const { places } = await held(who.id);
    assert.deepEqual(
      [one, two].map((episode) => [places[episode]?.position, places[episode]?.at]),
      [
        [1000, T + 5],
        [1000, T + 5],
      ],
      "the batch's records were the newest on both sides",
    );
    assert.deepEqual((await held(guest)).places, {});
    await admin.query("delete from app.watch_joins where guest_id = $1", [guest]);
  });

test("VD-506.04 a record that is written while the join runs goes to the account, and so does what stood in its place", async (t) => {
  const [who, guest, [episode = ""]] = [await newAccount(), uuid(), uuids(1)];
  await put(guest, episode, "100@1!");
  // Whoever changes a list holds this lock: the join stands still in front of my list.
  const lock = await adminOf();
  t.after(() => lock.end());
  await lock.query("select pg_advisory_lock(hashtextextended($1::text, 31))", [who.id]);
  const joined = join(who.id, guest);
  await stuck();
  const at = Date.now();
  const record = () => send(1, at, { viewers: [guest], episodes: [episode] });
  await record();
  await lock.query("select pg_advisory_unlock_all()");
  assert.deepEqual(await joined, { moved: 1, listed: 0, state: "joined" });
  for (let i = 0; i < 2; i++) {
    const { places } = await held(who.id);
    assert.deepEqual(places, { [episode]: { position: 1000, finished: true, at } });
    assert.deepEqual((await held(guest)).places, {});
    await record();
  }
});

test("VD-506.04 a record that began before the join and is written after it comes in with the next call", async (t) => {
  const [who, guest, other] = [await newAccount(), uuid(), uuid()];
  const [episode = "", busy = ""] = uuids(2);
  await put(other, busy, "1@1");
  const lock = await adminOf();
  t.after(() => lock.end());
  await lock.query("begin");
  await lock.query("select from app.watch_state where viewer_id = $1 for update", [other]);
  const at = Date.now();
  const batch = send(2, at, { viewers: [guest, other], episodes: [episode, busy] });
  await stuck();
  assert.deepEqual(await join(who.id, guest), { moved: 0, listed: 0, state: "joined" });
  await lock.query("rollback");
  await batch;
  assert.deepEqual(await join(who.id, guest), { moved: 1, listed: 0, state: "joined" });
  const { places } = await held(who.id);
  assert.deepEqual(places, { [episode]: { position: 1000, finished: false, at } });
  assert.deepEqual((await held(guest)).places, {});
});

/** One record, one signal and one row of cards of a guest at this moment. @param {string} guest @param {number} at */
async function say(guest, at) {
  await send(1, at, { viewers: [guest] });
  await asApi("select app.signals($1, $2, $3, $4, $5, $6)", [
    [guest],
    [uuid()],
    [null],
    [uuid()],
    [at],
    ["card_tapped"],
  ]);
  await asApi("select app.cards($1, $2, $3, $4, $5, $6, $7)", [
    [guest],
    [uuid()],
    [at],
    ["v1"],
    [`{${uuid()}}`],
    ["{0}"],
    ["{1}"],
  ]);
}
/** The names under which the raw rows of this moment stand. @param {number} at @returns {Promise<string[]>} */
async function names(at) {
  const tables = ["watch_events", "watch_signals", "watch_cards"];
  const all = tables.map((name) =>
    rowsOf(`select viewer_id from app.${name} where happened = to_timestamp($1 / 1000.0)`, [at]),
  );
  return (await Promise.all(all)).flat().map((/** @type {any} */ row) => row.viewer_id);
}
test("VD-506.04 the name under which a guest's record counts is the same before and after the join, whatever the account paused", async () => {
  await makeDay(await indiaDay(0));
  const [who, guest] = [await newAccount(), uuid()];
  const at = Date.now() - 30_000;
  await span(who.id, "pause", [at - 30_000, at + 29_000]);
  await say(guest, at);
  assert.equal((await join(who.id, guest)).state, "joined");
  await say(guest, at);
  assert.deepEqual(await names(at), Array(6).fill(guest));
  const { places } = await held(who.id);
  assert.deepEqual(places, {}, "what the account paused stays out of its history");
  assert.deepEqual((await held(guest)).places, {});
});
