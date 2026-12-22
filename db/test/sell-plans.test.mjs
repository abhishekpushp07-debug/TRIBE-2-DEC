// VD-619.02, VD-619.04: what the database lets a sell plan be, for whoever holds the login of the API or of the worker.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { only, outcome } from "./drama.ts";
import { Studio } from "./drama-studio.ts";

/** @type {Studio} */
let studio;
before(async () => {
  studio = await Studio.open("sellplans");
  const [found] = await studio.s.seed("select to_regclass('app.sell_plans') is not null as word");
  assert.equal(found?.word, true, "a drama can have a sell plan");
});
after(() => studio.s.close());

const SAVE = `insert into app.sell_plans (drama_id, from_episode, block_size, price_paise, access_days)
  values ($1, $2, $3, $4, $5) returning id`;
const SWITCH = "insert into app.sell_plans (drama_id, state) values ($1, $2) returning id";
/** @param {string} id @param {(number | null)[]} terms */
const save = (id, terms = [6, null, 4900, null]) =>
  studio.s.as(studio.creator, SAVE, [id, ...terms]);
/** @param {string} id @param {string} state */
const turn = (id, state) => studio.s.as(studio.creator, SWITCH, [id, state]);
/** @param {string} id */
const versions = async (id) =>
  studio.s.seed("select * from app.sell_plans where drama_id = $1 order by version", [id]);
const SHUT = `select (select count(*) from app.sell_plans where from_episode < 6 or from_episode is null)
  + (select count(*) from app.dramas where free_episodes < 5)
  + (select count(*) from app.sell_plans p join app.dramas d on d.id = p.drama_id where p.state = 'on' and d.free_episodes < 5) as word`;
const nothingShut = async () => {
  assert.equal(Number(only(await studio.s.seed(SHUT)).word), 0, "a lock below episode 6");
};

/** The same numbers in every run. @param {number} seed */
function dice(seed) {
  let at = seed;
  return (/** @type {number} */ from, /** @type {number} */ to) => {
    at = (at * 48_271) % 2_147_483_647;
    return from + (at % (to - from + 1));
  };
}

test("VD-619.02 200 random plans: a stored one starts at episode 6 or later, and switched on it leaves 1 to 5 open", async () => {
  const id = await studio.slots(12);
  const roll = dice(619);
  const seen = { stored: 0, refused: 0 };
  for (let i = 0; i < 200; i += 1) {
    const from = roll(-4, 40);
    const block = roll(0, 2) === 0 ? null : roll(1, 500);
    const good = from >= 6;
    const terms = [from, block, roll(1, 2000) * 100, roll(0, 1) === 0 ? null : roll(1, 365)];
    assert.equal(await outcome(save(id, terms)), good ? 1 : "23514", String(terms));
    seen[good ? "stored" : "refused"] += 1;
    if (!good) continue;
    await turn(id, "on");
    assert.equal(await studio.value(id, "d.free_episodes"), String(from - 1));
    await turn(id, "off");
  }
  assert.ok(seen.stored > 100 && seen.refused > 20, JSON.stringify(seen));
  await nothingShut();
});

/** Each tries to put a lock on one of the first five as the API's login, $1 is the drama. */
const ATTACKS = [
  ...["null", "0", "1", "2", "3", "4", "5", "-6", "501", "5.4", "2147483647"].map(
    (from) =>
      `insert into app.sell_plans (drama_id, from_episode, price_paise) values ($1, ${from}, 4900)`,
  ),
  ...["5, 10", "1, 1", "5, 1", "null, 5", "5, null"].map(
    (terms) =>
      `insert into app.sell_plans (drama_id, from_episode, block_size, price_paise) values ($1, ${terms}, 4900)`,
  ),
  "insert into app.sell_plans (drama_id, from_episode, price_paise, state) values ($1, 5, 4900, 'on')",
  "insert into app.sell_plans (drama_id, from_episode, price_paise) select $1, n, 4900 from generate_series(5, 9) n",
  "insert into app.sell_plans (drama_id, from_episode, price_paise, version) values ($1, 6, 4900, 1)",
  `insert into app.sell_plans (drama_id, from_episode, price_paise) values ($1, 6, 4900)
    on conflict (drama_id, version) do update set from_episode = 3`,
  "update app.sell_plans set from_episode = 5 where drama_id = $1",
  "update app.sell_plans set from_episode = null where drama_id = $1",
  "update app.dramas set free_episodes = 4 where id = $1",
  "update app.dramas set free_episodes = 0 where id = $1",
  "update app.dramas set free_episodes = null where id = $1",
  "delete from app.sell_plans where drama_id = $1",
];
const COMMANDS = [
  "alter table app.sell_plans drop constraint sell_plans_from_episode_check",
  "alter table app.dramas disable trigger all",
  "set local session_replication_role = replica",
  "set local role owner_migrator",
  "truncate app.sell_plans",
  "copy app.sell_plans (drama_id, from_episode, price_paise) from program 'true'",
];

test("VD-619.02 30 attacks by direct SQL as the API's login and as the worker's: 0 rows with a lock below 6", async () => {
  const { s, creator } = studio;
  const id = await studio.released(8);
  await save(id);
  await turn(id, "on");
  const before = [await versions(id), await studio.value(id, "to_jsonb(d)")];
  const tries = [
    ...ATTACKS.map((sql) => ({ sql, values: [id] })),
    ...COMMANDS.map((sql) => ({ sql, values: [] })),
  ];
  assert.ok(tries.length >= 30, String(tries.length));
  for (const { sql, values } of tries) {
    assert.match(String(await outcome(s.as(creator, sql, values))), /^[0-9A-Z]{5}$/u, sql);
    assert.match(
      String(await outcome(s.asWorker(sql, values))),
      /^[0-9A-Z]{5}$/u,
      `worker: ${sql}`,
    );
  }
  assert.deepEqual([await versions(id), await studio.value(id, "to_jsonb(d)")], before);
  const access =
    "select string_agg(distinct access, ',') as word from app.drama_access($1) where number <= 5";
  for (const who of [null, await s.account()])
    assert.equal(only(await s.as(who, access, [id])).word, "free");
  await nothingShut();
});

test("VD-619.04 three prices are three versions, and nobody alters or deletes the first", async () => {
  const { s, creator } = studio;
  const id = await studio.slots(8);
  for (const price of [4900, 9900, 14_900]) await save(id, [6, null, price, 30]);
  const all = await versions(id);
  assert.deepEqual(
    all.map((v) => [v.version, Number(v.price_paise), v.currency, v.state]),
    [
      [1, 4900, "INR", "planned"],
      [2, 9900, "INR", "planned"],
      [3, 14_900, "INR", "planned"],
    ],
  );
  const first = "where drama_id = $1 and version = 1 returning id";
  for (const change of [
    `update app.sell_plans set price_paise = 100 ${first}`,
    `update app.sell_plans set created_at = now() ${first}`,
    `delete from app.sell_plans ${first}`,
  ]) {
    assert.equal(await outcome(s.as(creator, change, [id])), "42501", change);
    assert.equal(await outcome(s.asWorker(change, [id])), "42501", `worker: ${change}`);
  }
  assert.deepEqual(await versions(id), all);
});

test("VD-619.04 20 saves at the same moment get 20 numbers, and a later number never has an earlier time", async () => {
  const id = await studio.slots(6);
  await Promise.all(Array.from({ length: 20 }, (_, i) => save(id, [6 + i, null, 4900, null])));
  const all = await versions(id);
  assert.deepEqual(
    all.map((v) => v.version),
    Array.from({ length: 20 }, (_, i) => i + 1),
  );
  const times =
    "select bool_and(gap > interval '0') as word from (select created_at - lag(created_at) over (order by version) as gap from app.sell_plans where drama_id = $1) x";
  assert.equal(only(await studio.s.seed(times, [id])).word, true);
});

test("VD-619.04 a switch takes the terms that were saved, and a plan that is on is closed for changes", async () => {
  const id = await studio.slots(20);
  assert.equal(await outcome(turn(id, "on")), "TR005", "nothing is saved yet");
  await save(id, [11, 5, 4900, 30]);
  assert.equal(await outcome(turn(id, "off")), "TR005", "it is not on");
  await turn(id, "on");
  assert.equal(await outcome(save(id)), "TR005");
  assert.equal(await outcome(turn(id, "on")), "TR005");
  await turn(id, "off");
  const terms = (/** @type {import("./drama.ts").Row} */ v) => [
    v.state,
    v.from_episode,
    v.block_size,
    Number(v.price_paise),
    v.access_days,
  ];
  assert.deepEqual((await versions(id)).map(terms), [
    ["planned", 11, 5, 4900, 30],
    ["on", 11, 5, 4900, 30],
    ["off", 11, 5, 4900, 30],
  ]);
});

test("VD-619.02 the wall of a plan that is on stands still, and no episode that was free is locked by one", async () => {
  const id = await studio.slots(12, { free_episodes: 8 });
  await studio.set(id, "state = 'published'");
  await studio.episodes(id, [1, 7], "state = 'published'");
  await save(id, [7, null, 4900, null]);
  assert.equal(await outcome(turn(id, "on")), "TR007", "episode 7 is out and free");
  assert.equal(only(await versions(id)).state, "planned", "a switch that fails leaves no version");
  await save(id, [8, null, 4900, null]);
  await turn(id, "on");
  assert.equal(await studio.value(id, "d.free_episodes"), "7");
  assert.equal(await outcome(studio.set(id, "free_episodes = 9")), "TR005");
  await studio.set(id, "synopsis = 'Another'");
  await turn(id, "off");
  assert.equal(await outcome(studio.set(id, "free_episodes = 9")), 1);
});

test("VD-619.01 only the creator reads and writes a plan, and a drama that never went out leaves with it", async () => {
  const { s } = studio;
  const other = await Studio.of(s);
  const [draft, shown] = [await studio.slots(6), await studio.released(6)];
  for (const id of [draft, shown]) {
    await save(id);
    const read = "select id from app.sell_plans where drama_id = $1";
    for (const who of [other.creator, await s.account(), null]) {
      assert.deepEqual(await s.as(who, read, [id]), []);
      assert.equal(await outcome(s.as(who, SAVE, [id, 6, null, 4900, null])), "42501");
      assert.equal(await outcome(s.as(who, SWITCH, [id, "on"])), "42501");
    }
    assert.equal(await outcome(s.asWorker(SAVE, [id, 6, null, 4900, null])), "42501");
    assert.equal((await versions(id)).length, 1);
  }
  const drop = "delete from app.dramas where id = $1 returning id";
  assert.equal(await outcome(s.as(studio.creator, drop, [draft])), 1);
  assert.deepEqual(await versions(draft), []);
});
