// VD-405.01 (plan 07): one call reads everything the order asks of a viewer, by his own keys.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Stage } from "./drama.ts";
import { publishPrivacy } from "./feed-member.ts";
import { fillCatalogue, timing } from "./feed-scale.ts";
import { force } from "./feed-world.ts";
import { adminClient } from "../testdb.mjs";
import { ONE_PLAN, TASTE } from "../../apps/api/dist/src/drama/feed/taste.js";

const READS = 200;
const s = await Stage.open("feed_taste");
after(() => s.close());
/** Whose history is long, whose is none, and twenty beside them. */
const people = [];
for (let i = 0; i < 22; i += 1) people.push(await s.account());
const [mine, stranger, ...others] = people;

/** His rows lie among those of the others, as they are written day after day. */
before(async () => {
  await fillCatalogue(s, 2000);
  await publishPrivacy(s);
  const all = [mine, ...others].map(({ id }) => id);
  await force(
    s,
    `insert into app.consents (account_id, purpose, given, edition, locale, said_at, created_at)
     select id, 'suggestions', n = 1, 1, 'hi', now(), now() - n * interval '1 day' from app.accounts, generate_series(1, 12) n`,
  );
  await force(
    s,
    `insert into app.watch_state (viewer_id, episode_id, position_ms, finished, seq)
     select v.id, e.id, 60000, true, extract(epoch from now()) * 1000 - e.n * 1200000
     from (select id, row_number() over (order by md5(id::text)) as n from app.episodes limit 5000) e, unnest($1::uuid[]) v (id) order by e.n desc, md5(v.id::text)`,
    [all],
  );
  await force(
    s,
    "insert into app.marks (account_id, target_id, kind, alerts) select v.id, d.id, 'follow', 'some' from (select id from app.dramas order by id limit 500) d, unnest($1::uuid[]) v (id)",
    [all],
  );
  await force(
    s,
    "insert into app.hides (account_id, target_id, kind) select v.id, d.id, 'drama' from (select id from app.dramas order by id desc limit 1000) d, unnest($1::uuid[]) v (id)",
    [all],
  );
  await s.seed("vacuum analyze app.watch_state, app.hides, app.marks, app.consents");
});

const AS =
  "select set_config('try.actor_id', $1, true), set_config('try.session_epoch', '1', true), set_config('try.viewer_id', $1, true)";
/** The query as the API runs it. @param {import("pg").ClientBase} client @param {string} reader @param {string} [of] */
async function read(client, reader, of = reader) {
  await client.query("begin");
  await client.query(AS, [reader]);
  await client.query(ONE_PLAN);
  const from = performance.now();
  const { rows } = await client.query({ name: "taste", text: TASTE, values: [of] });
  const took = performance.now() - from;
  await client.query("commit");
  return { row: rows[0], took };
}

test("VD-405.01 5,000 watched episodes, 500 follows and 1,000 hides in one query; another account has none of them", async (t) => {
  const client = await s.api.connect();
  t.after(() => {
    client.release();
  });
  const { row } = await read(client, mine.id);
  assert.equal(row.hidden.length, 1000 * 36);
  assert.equal(row.followed.length, 500 * 36);
  assert.ok(row.seen.length > 0);
  assert.ok(Object.keys(row.liked).length > 0);
  for (const of of [stranger.id, mine.id]) {
    const { row: other } = await read(client, stranger.id, of);
    assert.deepEqual(
      [other.hidden, other.seen, other.followed, other.liked],
      [null, null, null, {}],
    );
  }
  const took = [];
  for (let i = 0; i < READS; i += 1) took.push((await read(client, mine.id)).took);
  t.diagnostic(timing(took));
});

test("VD-405.01 the query and what it calls find every row by an index", async (t) => {
  const client = await adminClient(s.name);
  t.after(() => client.end());
  /** @type {string[]} */
  const plans = [];
  client.on("notice", ({ message = "" }) => plans.push(message));
  await client.query("load 'auto_explain'");
  await client.query(
    "set auto_explain.log_min_duration = 0; set auto_explain.log_nested_statements = on; set auto_explain.log_level = notice; set session authorization app_user",
  );
  await read(client, mine.id);
  const said = plans.join("\n");
  assert.deepEqual(said.match(/Seq Scan on (?!pg_)\w+ .*/gu) ?? [], []);
  for (const index of [
    "watch_state_newest_idx",
    "marks_pkey",
    "hides_pkey",
    "episodes_pkey",
    "dramas_pkey",
  ])
    assert.match(said, new RegExp(`(?:using|on) ${index}`, "u"), index);
});

/** Of 500 records that each move a place within its day, how many wrote no index. */
async function light() {
  const who = await s.account();
  await s.seed("truncate app.watch_state");
  await s.seed(
    `insert into app.watch_state (viewer_id, episode_id, position_ms, finished, seq)
     select $1, id, 1000, false, 1781000000000 from app.episodes order by id limit 100`,
    [who.id],
  );
  const count = async () => {
    await s.seed("select pg_stat_force_next_flush()");
    const [row] = await s.seed(
      "select n_tup_hot_upd::int as n from pg_stat_user_tables where relname = 'watch_state'",
    );
    return Number(row?.n);
  };
  const before = await count();
  for (let i = 1; i <= 5; i += 1)
    await s.seed(
      "update app.watch_state set seq = seq + 15000, position_ms = position_ms + 15000 where viewer_id = $1",
      [who.id],
    );
  return (await count()) - before;
}
test("VD-405.01 the index of the newest places costs a beacon nothing: its row stays on its page as without it", async () => {
  const beside = await light();
  await s.seed("drop index app.watch_state_newest_idx");
  const alone = await light();
  assert.ok(alone > 300, `${alone} of 500`);
  assert.equal(beside, alone);
});
