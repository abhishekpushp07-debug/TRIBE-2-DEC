// VD-117 (plan 07): when a grant opens a drama, what is written down about it, and what stays when an account goes.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Studio } from "./drama-studio.ts";
import { only } from "./drama.ts";

/** @typedef {import("./drama.ts").Account} Account */
/** @type {Studio} */
let studio;
/** @type {string} */
let drama;
before(async () => {
  studio = await Studio.open("grants");
  drama = await studio.released(8);
});
after(() => studio.s.close());

/** A message that gives, and one that takes back; either may come first, late or twice. */
const GIVE = `insert into app.grants (account_id, drama_id, source, source_key, plan_version, why)
  values ($1, $2, $3, $4, 'v1', 'bought') on conflict (source, source_key) do nothing returning id`;
const TAKE = `insert into app.grants as g (account_id, drama_id, source, source_key, revoked_at, why)
  values ($1, $2, $3, $4, now(), 'refund') on conflict (source, source_key)
  do update set revoked_at = excluded.revoked_at, why = excluded.why where g.revoked_at is null returning id`;
/** @param {Account} who */
const word = async (who) => {
  const rows = await studio.s.as(
    who,
    "select access as word from app.drama_access($1) where number = 6",
    [drama],
  );
  return only(rows).word;
};

test("VD-117.02 a grant opens and closes at its exact time on the database's clock", async () => {
  const reader = await studio.s.account();
  const at = async (/** @type {string} */ from, /** @type {string} */ until) => {
    const add = `insert into app.grants (account_id, drama_id, source, source_key, valid_from, valid_until)
      values ($1, $2, 'promo', gen_random_uuid()::text, now() + $3::interval, now() + $4::interval) returning id`;
    const { id } = only(await studio.s.asWorker(add, [reader.id, drama, from, until]));
    const seen = await word(reader);
    await studio.s.asWorker("update app.grants set revoked_at = now() where id = $1", [id]);
    return seen;
  };
  assert.equal(await at("1 hour", "2 hours"), "locked");
  assert.equal(await at("0", "1 hour"), "granted");
  assert.equal(await at("-2 hours", "-1 millisecond"), "locked");
});

test("VD-117.04 three sources taken back in all six orders: each leaves the others whole", async () => {
  const orders = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ];
  for (const order of orders) {
    const reader = await studio.s.account();
    const sources = ["promo", "purchase", "staff"];
    const send = (/** @type {string} */ message, /** @type {number} */ i) =>
      studio.s.asWorker(message, [reader.id, drama, sources[i], `${reader.id}:${i}`]);
    for (const i of [0, 1, 2]) await send(GIVE, i);
    const words = [];
    for (const i of order) {
      await send(TAKE, i);
      words.push(await word(reader));
    }
    assert.deepEqual(words, ["granted", "granted", "locked"], order.join());
  }
});

test("VD-117.06 messages twice, late or in the wrong order end in one right state, each written once", async () => {
  const reader = await studio.s.account();
  const keys = Array.from({ length: 100 }, (_, i) => ({
    key: `${reader.id}:m${i}`,
    back: i % 2 === 0,
  }));
  const messages = keys.flatMap(({ key, back }) => [
    ...Array.from({ length: 6 }, () => ({ key, text: GIVE })),
    ...Array.from({ length: back ? 8 : 0 }, () => ({ key, text: TAKE })),
  ]);
  assert.equal(messages.length, 1000);
  const mixed = messages.map((m) => ({ m, at: Math.random() })).toSorted((a, b) => a.at - b.at);
  await Promise.all(
    mixed.map(({ m }) => studio.s.asWorker(m.text, [reader.id, drama, "purchase", m.key])),
  );
  const wrong = `select g.source_key as code from app.grants g where g.account_id = $1
    and (g.revoked_at is not null) <> (split_part(g.source_key, ':m', 2)::int % 2 = 0)`;
  assert.deepEqual(await studio.s.seed(wrong, [reader.id]), []);
  const lines = `select count(*)::int as n from app.grant_events e join app.grants g on g.id = e.grant_id
    where g.account_id = $1 group by e.grant_id, e.move having count(*) > 1`;
  assert.deepEqual(await studio.s.seed(lines, [reader.id]), []);
});

test("VD-117.05 every move adds a dated line with who and why; no line can change", async () => {
  const reader = await studio.s.account();
  const ids = [];
  for (let i = 0; i < 100; i += 1) {
    const [row] = await studio.s.asWorker(GIVE, [reader.id, drama, "pass", `${reader.id}:e${i}`]);
    ids.push(row?.id);
  }
  const moves = [
    "valid_until = now() + interval '9 days', why = 'longer'",
    "revoked_at = now(), why = 'chargeback'",
    "revoked_at = null, why = 'won back'",
  ];
  for (const change of moves)
    await studio.s.asWorker(`update app.grants set ${change} where id = any($1)`, [ids]);
  const lines = await studio.s.asWorker(
    "select move as code, why as word, by_login as handle from app.grant_events where grant_id = $1 order by id",
    [ids[0]],
  );
  assert.deepEqual(
    lines.map((line) => `${line.code} ${String(line.word)}`),
    ["given bought", "changed longer", "taken_back chargeback", "given won back"],
  );
  assert.ok(lines.every((line) => line.handle.length > 0));
  const rebuilt = `select count(*)::int as n from app.grants g join lateral (select * from app.grant_events e
      where e.grant_id = g.id order by e.id desc limit 1) e on true
    where (g.valid_from, g.valid_until, g.revoked_at) is not distinct from (e.valid_from, e.valid_until, e.revoked_at) and g.id = any($1)`;
  assert.equal(only(await studio.s.seed(rebuilt, [ids])).n, 100);
  for (const change of ["update app.grant_events set why = 'x'", "delete from app.grant_events"]) {
    await assert.rejects(studio.s.asWorker(change), { code: "42501" });
    await assert.rejects(studio.s.as(reader, change), { code: "42501" });
  }
  const own = "select from app.grant_events";
  assert.equal((await studio.s.as(reader, own)).length, 400, "100 given and 300 moves");
  assert.equal((await studio.s.as(await studio.s.account(), own)).length, 0);
});

test("VD-117.13 a closed account leaves its grants and their lines, without the person", async () => {
  const reader = await studio.s.account();
  const [row] = await studio.s.asWorker(GIVE, [reader.id, drama, "purchase", `${reader.id}:last`]);
  await studio.s.seed("delete from app.accounts where id = $1", [reader.id]);
  const left = await studio.s.seed(
    "select account_id as id, plan_version as word, (select count(*)::int from app.grant_events where grant_id = g.id) as n from app.grants g where id = $1",
    [row?.id],
  );
  assert.deepEqual(left, [{ id: null, word: "v1", n: 1 }]);
});
