// VD-117 (plan 07): one access answer. Every kind of grant for every account and drama, at its exact times, one source at a time,
// and as the drama grows; read by the API, as SQL and at the pass.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { grant, pass, sites } from "../../../db/test/play-lab.ts";
import {
  asActor,
  asWorker,
  ask,
  HOUR,
  newAccount,
  newDrama,
  read,
  rowOf,
  rowsOf,
  user,
} from "../../../db/test/drama-lab.ts";

/** @typedef {import("@tribe/fixtures").SeededAccount} Account */
/** @typedef {import("@tribe/fixtures").SeededDrama} Drama */
const { api } = sites.cloudfront;
/** @param {number} hours */
const inHours = (hours) => new Date(Date.now() + hours * HOUR);
/** A drama of somebody else's, or of `who`. @param {object} [more] @param {Account} [who] @returns {Promise<Drama>} */
const show = async (more, who) =>
  newDrama((who ?? (await newAccount())).id, { released: 6, ...more });

/** The word for one number in the API's answer. @param {Account} who @param {[Drama, number]} place @param {Record<string, string>} [headers] */
async function wordOf(who, [drama, number], headers = {}) {
  const answer = await ask(api, `GET /api/v1/dramas/${drama.id}/access`, { who, headers });
  assert.equal(answer.status, 200);
  const { ranges } = await read(answer);
  return String(ranges.find((/** @type {any} */ r) => r.from <= number && number <= r.to)?.access);
}
const BY_DRAMA = "select access as word from app.drama_access($1) where number = $2";
const BY_EPISODE = "select app.episode_access($1) as word";
/** The same as SQL, by the drama and by the episode. @param {Account} who @param {[Drama, number]} place */
async function wordsInSql(who, [drama, number]) {
  const [one] = await asActor(who.id, BY_DRAMA, [drama.id, number]);
  const [two] = await asActor(who.id, BY_EPISODE, [drama.episodes[number - 1]?.id]);
  return [String(one?.word), String(two?.word)];
}
/** What everybody who judges access says: the API, the two forms of the rule, and the pass. @param {Account} who @param {[Drama, number]} place */
async function judged(who, place) {
  const opens = (await pass(api, place[0].id, who)).status === 200;
  const words = [await wordOf(who, place), ...(await wordsInSql(who, place))];
  return [...words, opens ? "a pass" : "no pass"].join(", ");
}
/** @param {string} id */
const takeBack = (id) => asWorker("update app.grants set revoked_at = now() where id = $1", [id]);

const NOTHING = () => Promise.resolve();
const GRANTED = "granted, granted, granted, a pass";
const LOCKED = "locked, locked, locked, no pass";
/** Which number is asked for, what everybody must say, and what puts an account into this state. */
/** @type {Record<string, [number, string, (who: Account, drama: Drama) => Promise<unknown>]>} */
const KINDS = {
  free: [3, "free, free, free, no pass", NOTHING],
  owner: [6, GRANTED, NOTHING],
  promo: [6, GRANTED, (who, { id }) => grant(who, id)],
  expired: [6, LOCKED, (who, { id }) => grant(who, id, null, inHours(-1))],
  revoked: [6, LOCKED, async (who, { id }) => takeBack(await grant(who, id))],
  "another account": [6, LOCKED, async (_, { id }) => grant(await newAccount(), id)],
};

test("VD-117.01 six kinds of grant for four accounts on three dramas: 72 of 72 right by API, as SQL and at the pass", async () => {
  const shared = [await show(), await show(), await show()];
  let asked = 0;
  for (const [kind, [number, right, make]] of Object.entries(KINDS))
    for (let i = 0; i < 4; i += 1) {
      const who = await newAccount();
      const own = kind === "owner" ? [await show({}, who), await show({}, who)] : [];
      const three = kind === "owner" ? [...own, await show({}, who)] : shared;
      for (const drama of three) {
        const before = await wordOf(who, [drama, 6]);
        assert.equal(before, kind === "owner" ? "granted" : "locked", "no other drama opened it");
        await make(who, drama);
        assert.equal(await judged(who, [drama, number]), right, `${kind}, account ${i}`);
        asked += 1;
      }
    }
  assert.equal(asked, 72);
});

/** One transaction as an account, whose clock stands still, so a grant can be put around it to the millisecond. @param {Account} who @param {(c: import("pg").PoolClient) => Promise<void>} work */
async function whileTheClockStands(who, work) {
  const c = await user.connect();
  try {
    await c.query("begin");
    await c.query(
      "select set_config('try.actor_id', $1, true), set_config('try.session_epoch', '1', true)",
      [who.id],
    );
    await work(c);
  } finally {
    await c.query("rollback");
    c.release();
  }
}

test("VD-117.02 a grant from S until E: locked at S - 1 ms, granted at S and at E - 1 ms, locked at E", async () => {
  const [who, drama] = [await newAccount(), await show()];
  const add = `insert into app.grants (account_id, drama_id, source, source_key, valid_from, valid_until)
    values ($1, $2, 'promo', gen_random_uuid()::text, $3::timestamptz + $4::interval, $3::timestamptz + $5::interval) returning id`;
  await whileTheClockStands(who, async (c) => {
    const { rows } = await c.query("select now()::text as at");
    /** @param {string} from @param {string} until */
    const at = async (from, until) => {
      const [made] = await asWorker(add, [who.id, drama.id, rows[0].at, from, until]);
      const seen = await c.query(BY_DRAMA, [drama.id, 6]);
      await takeBack(String(made?.id));
      return String(seen.rows[0].word);
    };
    assert.equal(await at("1 millisecond", "1 hour"), "locked", "S - 1 ms");
    assert.equal(await at("0", "1 hour"), "granted", "S");
    assert.equal(await at("-1 hour", "1 millisecond"), "granted", "E - 1 ms");
    assert.equal(await at("-1 hour", "0"), "locked", "E");
  });
});

test("VD-117.02 a grant that starts later gives no pass today, and a phone's clock that is a day off changes nothing", async () => {
  const [who, drama] = [await newAccount(), await show()];
  const id = await grant(who, drama.id, null, inHours(2));
  /** @param {number} hours */
  const from = (hours) =>
    asWorker("update app.grants set valid_from = $2 where id = $1", [id, inHours(hours)]);
  /** What the answer and the pass say to a phone that is right, a day behind and a day ahead. */
  const seen = () =>
    Promise.all(
      [0, -24, 24].map(async (off) => {
        const headers = { date: inHours(off).toUTCString() };
        const line = `POST /api/v1/dramas/${drama.id}/pass`;
        const { status } = await ask(api, line, { who, headers });
        return `${await wordOf(who, [drama, 6], headers)} ${status}`;
      }),
    );
  await from(1);
  assert.deepEqual(await seen(), ["locked 403", "locked 403", "locked 403"]);
  await from(-1);
  assert.deepEqual(await seen(), ["granted 200", "granted 200", "granted 200"]);
});

test("VD-117.03 the API's login writes no grant, and a second account reads none of a hundred", async () => {
  const [who, other, drama] = [await newAccount(), await newAccount(), await show()];
  await asWorker(
    `insert into app.grants (account_id, drama_id, source, source_key)
     select $1, $2, 'promo', gen_random_uuid()::text from generate_series(1, 100)`,
    [who.id, drama.id],
  );
  const writes = [
    `insert into app.grants (account_id, drama_id, source, source_key) values ('${who.id}', '${drama.id}', 'promo', 'self')`,
    "update app.grants set valid_until = null",
    "delete from app.grants",
  ];
  for (const write of writes)
    for (const by of [who, other]) await assert.rejects(asActor(by.id, write), { code: "42501" });
  const count = "select count(*)::int as n from app.grants";
  assert.deepEqual(await asActor(who.id, count), [{ n: 100 }]);
  assert.deepEqual(await asActor(other.id, count), [{ n: 0 }]);
  assert.deepEqual((await user.query(count)).rows, [{ n: 0 }], "nor does a guest");
});

/** A code and a purchase for the whole drama, and a code for its sixth episode. @param {Account} who @param {Drama} drama */
async function threeSources(who, drama) {
  const add = `insert into app.grants (account_id, drama_id, episode_id, source, source_key)
    values ($1, $2, $3, $4, gen_random_uuid()::text) returning id`;
  const ids = [];
  for (const [source, episode] of [
    ["promo", null],
    ["purchase", null],
    ["promo", drama.episodes[5]?.id],
  ])
    ids.push(String((await rowOf(add, [who.id, drama.id, episode, source])).id));
  return ids;
}

test("VD-117.04 a code, a purchase and one for a single episode, taken back in all six orders: 18 of 18 right", async () => {
  const drama = await show({ released: 7 });
  const orders = [0, 1, 2].flatMap((a) =>
    [0, 1, 2].filter((b) => b !== a).map((b) => [a, b, 3 - a - b]),
  );
  /** @type {string[]} */
  const said = [];
  /** @type {string[]} */
  const right = [];
  for (const order of orders) {
    const who = await newAccount();
    const ids = await threeSources(who, drama);
    const left = new Set([0, 1, 2]);
    for (const i of order) {
      await takeBack(String(ids[i]));
      left.delete(i);
      const whole = left.has(0) || left.has(1);
      right.push([whole || left.has(2), whole, left.size > 0].join());
      const words = [await wordOf(who, [drama, 6]), await wordOf(who, [drama, 7])];
      const { status } = await pass(api, drama.id, who);
      said.push([...words.map((word) => word === "granted"), status === 200].join());
    }
  }
  assert.equal(said.length, 18);
  assert.deepEqual(said, right);
});

/** One command of a drama's creator, which must succeed. @param {Account} who @param {string} line @param {object} body */
async function send(who, line, body) {
  const headers = { "idempotency-key": randomUUID() };
  const moved = await ask(api, `POST /api/v1/dramas/${line}`, { who, headers, body });
  assert.equal(moved.status, 200, await moved.text());
}

test("VD-117.07 episodes 9 to 13 open by themselves for the drama's holder and for no holder of one episode", async () => {
  const [maker, whole, single] = [await newAccount(), await newAccount(), await newAccount()];
  const drama = await show({ released: 8, drafts: 8 }, maker);
  await grant(whole, drama.id);
  await grant(single, drama.id, drama.episodes[6]?.id);
  const rows = "select count(*)::int as n from app.grants where drama_id = $1";
  const nine = [9, 10, 11, 12, 13];
  /** The words for 7 and 9 to 13, and the episodes past the eighth that the pass opens. @param {Account} who */
  const seen = async (who) => {
    const words = await Promise.all([7, ...nine].map((n) => wordOf(who, [drama, n])));
    const { episodes } = await read(await pass(api, drama.id, who));
    const open = episodes.map((/** @type {any} */ e) => Number(e.number));
    return [...words, ...open.filter((/** @type {number} */ n) => n > 8)].join(" ");
  };
  const out = ` undefined undefined undefined undefined undefined`;
  assert.deepEqual([await seen(whole), await seen(single)], [`granted${out}`, `granted${out}`]);
  await send(maker, `${drama.id}/episodes/release`, { from: 9, to: 13 });
  const right = [
    "granted granted granted granted granted granted 9 10 11 12 13",
    "granted locked locked locked locked locked",
  ];
  assert.deepEqual([await seen(whole), await seen(single)], right);
  const drafts = await rowsOf(
    "select id from app.episodes where drama_id = $1 and state = 'draft' order by number desc",
    [drama.id],
  );
  assert.equal(drafts.length, 3);
  const ids = drafts.map((/** @type {any} */ e) => String(e.id));
  await send(maker, `${drama.id}/episodes/order`, { ids });
  assert.deepEqual([await seen(whole), await seen(single)], right, "nor does a new order");
  assert.deepEqual(await rowOf(rows, [drama.id]), { n: 2 }, "no row was added");
});
