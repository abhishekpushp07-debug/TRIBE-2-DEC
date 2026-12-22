// VD-117.13 (plan 07): who closes the account reads before that the numbered records of access stay, and then they stay without
// the person: no line is lost and every sum is what it was.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { served } from "../../../db/test/safety-api.ts";
import { shift } from "../../../db/test/safety-worker.ts";

const { db, call, close } = await served("closed");
after(close);

const GIVE = `insert into app.grants (account_id, drama_id, source, source_key, why)
  select $1::uuid, $2, source, ($1::uuid)::text || source, 'given' from unnest(array['purchase', 'promo', 'staff']) source`;
const MOVES = [
  "update app.grants set valid_until = now() + interval '9 days', why = 'longer' where account_id = $1 and source = 'promo'",
  "update app.grants set revoked_at = now(), why = 'refund' where account_id = $1 and source = 'purchase'",
];
/** Somebody with a name, a number and three grants, of which one was made longer and one taken back. @param {string} drama @param {number} i */
async function holder(drama, i) {
  const who = await db.person();
  const name = `marker name ${i} of the test`;
  await db.admin("insert into app.channels (owner_id, name, bio) values ($1, $2, $2)", [
    who.id,
    name,
  ]);
  const number = `marker number ${i} of the test`;
  await db.admin(
    "update app.accounts set phone_hash = sha256($2::text::bytea), phone_sealed = $2 where id = $1",
    [who.id, number],
  );
  await db.worker(GIVE, [who.id, drama]);
  for (const move of MOVES) await db.worker(move, [who.id]);
  return { who, number };
}
/** Every table that still holds a name or a number of these people. */
async function holding() {
  const tables = await db.admin(
    "select relname from pg_class where relnamespace = 'app'::regnamespace and relkind = 'r'",
  );
  const found = [];
  for (const { relname } of tables) {
    const rows = await db.admin(`select from app.${String(relname)} t where t::text like $1`, [
      "%marker%",
    ]);
    if (rows.length > 0) found.push(relname);
  }
  return found;
}
/** What the books say about access: how many of each source, what was taken back, and every line of it. */
const SUMS = `select source, count(*)::int as grants, count(revoked_at)::int as back,
    (select count(*)::int from app.grant_events) as lines,
    (select md5(string_agg(e::text, '' order by e.id)) from app.grant_events e) as text
  from app.grants group by source order by source`;

test("VD-117.13 twenty accounts close: name, number and birth date go, no line of a grant is lost, the sums are equal, and each was told", async () => {
  const drama = await db.drama();
  const people = [];
  for (let i = 0; i < 20; i += 1) people.push(await holder(drama.id, i));
  const before = await db.admin(SUMS);
  assert.deepEqual([before.length, before[0]?.grants, before[0]?.lines], [3, 20, 100]);
  const names = await holding();
  assert.ok(names.includes("accounts") && names.includes("channels"), "the search finds them");
  for (const { who } of people) {
    const told = (await call("GET /me/deletion", null, who)).body;
    assert.deepEqual([told.state, told.accessRecords], ["none", 3], "told before they decide");
    const left = await call("POST /me/deletion", { confirm: true }, who);
    assert.deepEqual([left.status, left.body.accessRecords], [201, 3]);
  }
  await shift(db, 15).round({ remove: () => Promise.resolve() });
  assert.deepEqual(await db.admin("select distinct state from app.deletions"), [{ state: "done" }]);
  assert.deepEqual(await holding(), [], "no name and no number");
  const hashes =
    "select from app.accounts where phone_hash = any(select sha256(x::bytea) from unnest($1::text[]) x)";
  assert.deepEqual(await db.admin(hashes, [people.map((p) => p.number)]), []);
  const births =
    "select from information_schema.columns where table_schema = 'app' and column_name ~ 'birth'";
  assert.deepEqual(await db.admin(births), [], "a birth date was never kept");
  assert.deepEqual(await db.admin(SUMS), before);
  const named = "select from app.grants where account_id is not null";
  assert.deepEqual(await db.admin(named), [], "nobody stands behind a record");
});

test("VD-117.13 a refund that comes after its account was closed still ends its record, once", async () => {
  const drama = await db.drama();
  const { who } = await holder(drama.id, 99);
  await call("POST /me/deletion", { confirm: true }, who);
  await shift(db, 15).round({ remove: () => Promise.resolve() });
  const back = `insert into app.grants as g (account_id, drama_id, source, source_key, revoked_at, why)
    values ($1::uuid, $2, 'staff', ($1::uuid)::text || 'staff', now(), 'refund') on conflict (source, source_key)
    do update set revoked_at = excluded.revoked_at, why = excluded.why where g.revoked_at is null returning account_id`;
  assert.deepEqual(await db.worker(back, [who.id, drama.id]), [{ account_id: null }]);
  assert.deepEqual(await db.worker(back, [who.id, drama.id]), []);
});
