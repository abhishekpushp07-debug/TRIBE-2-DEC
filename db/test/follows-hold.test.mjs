// VD-511.09: a held drama and a suspended channel come back whole: the same followers, the same bells, no news while it was
// away, and one line for each follower about all that came out meanwhile (ruling 65).
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { publicCounts } from "./numbers-lab.ts";
import { india, KEYS, Phones, supplier } from "./social-phones.ts";
import { at, items } from "./social-world.ts";

/** @type {Phones} */
let p;
/** @type {typeof import("../../packages/policy/dist/address.js")} */
let policy;
before(async () => {
  p = await Phones.open("followhold");
  policy = await import("../../packages/policy/dist/address.js");
});
after(async () => {
  await p.w.close();
});

/** Followers with a phone each: of ten, five hear all, three some and two nothing. @param {string} target @param {number} size */
async function followers(target, size) {
  const kept = policy.sealAddress(KEYS, "test-address");
  assert.ok(kept);
  await p.w.admin.query(
    `with people as (insert into app.accounts (id) select gen_random_uuid() from generate_series(1, $2::int) returning id),
       epochs as (insert into app.session_epochs (actor_id, epoch) select id, 1 from people),
       live as (insert into app.sessions (account_id, generation, token_hash, device_hash, expires_at)
         select id, 1, sha256(uuid_send(id)), sha256(uuid_send(id)), now() + interval '10 years' from people returning id, account_id),
       phones as (insert into app.devices (account_id, session_id, token_hash, token_sealed, key_id, zone)
         select account_id, id, sha256(uuid_send(account_id)), $3, $4, 'Asia/Kolkata' from live)
     insert into app.marks (account_id, target_id, kind, alerts)
       select id, $1::uuid, 'follow', case when row_number() over () % 10 < 5 then 'all' when row_number() over () % 10 < 8 then 'some' else 'none' end from people`,
    [target, size, kept.sealed, kept.key_id],
  );
}
/** @param {string} target */
const bells = async (target) =>
  (
    await p.w.admin.query(
      "select account_id, alerts, created_at from app.marks where target_id = $1 order by account_id",
      [target],
    )
  ).rows;
/** @param {string} target */
async function shown(target) {
  return (await publicCounts(p.w, [target])).map((card) => at(card, "follows"));
}
/** One statement of the worker, as the safety lane decides. @param {string} sql @param {unknown[]} values */
const decide = async (sql, values) => (await p.w.work((c) => c.query(sql, values))).rows[0];
/** @param {import("./social-world.ts").Person} who */
const told = async (who) => items((await p.w.call("GET /api/v1/me/alerts", who)).body);

/** Holds, lets two episodes come out, waits three days and lifts.
 * @param {string} target @param {string} drama @param {{ hold: () => Promise<unknown>, lift: () => Promise<unknown> }} way */
async function roundTrip(target, drama, { hold, lift }) {
  await followers(target, 1000);
  const old = await bells(target);
  assert.deepEqual(await shown(target), [1000]);
  const reader = await p.w.person();
  await p.w.call(
    `PUT /api/v1/me/${target === drama ? "dramas" : "channels"}/${target}/follow`,
    reader,
  );
  await hold();
  assert.deepEqual(await shown(target), [], "nobody sees it, nor its number");
  const { sent, send } = supplier();
  await p.release(drama, india(1, "12:00"));
  await p.release(drama, india(2, "12:00"));
  for (const day of [1, 2, 3, 4])
    for (const time of ["09:00", "12:00", "20:00"]) await p.run(send, india(day, time));
  assert.equal(sent.length, 0, "no push while it is held");
  assert.deepEqual(await told(reader), [], "and no line");
  await lift();
  await p.w.admin.query(
    "update app.releases set released_at = $2 where drama_id = $1 and push = 'waiting'",
    [drama, india(4, "12:00")],
  );
  for (const time of ["12:00", "13:00", "20:00"]) await p.run(send, india(4, time));
  await p.run(send, india(5, "12:00"));
  assert.equal(sent.length, 800, "one push for each who wants any");
  assert.equal(new Set(sent.map((message) => message.device)).size, 800);
  const { rows } = await p.w.admin.query(
    "select count(*)::int as n from app.marks where target_id = $1 and account_id <> $2",
    [target, reader.id],
  );
  assert.deepEqual(rows, [{ n: 1000 }]);
  assert.deepEqual(
    (await bells(target)).filter((row) => row.account_id !== reader.id),
    old,
    "the same people with the same bells",
  );
  assert.deepEqual(await shown(target), [1001]);
  return reader;
}

test("VD-511.09 a drama held for three days: 1,000 followers, the same bells, no alert before it is back and one after", async () => {
  await p.clear();
  const { id } = await p.story();
  let restriction = "";
  const reader = await roundTrip(id, id, {
    hold: async () => {
      const sql = "select app.restrict('drama', $1, 'hold', 'match', 'copyright', null) as id";
      restriction = (await decide(sql, [id])).id;
    },
    lift: () => decide("select app.lift($1, 'NO_BREACH')", [restriction]),
  });
  // His list reads the real clock: both episodes came back in the same minute and are one line.
  const back = india(4, "12:00");
  await p.w.admin.query("update app.releases set released_at = now() where released_at = $1", [
    back,
  ]);
  assert.partialDeepStrictEqual(await told(reader), [{ drama_id: id, count: 2 }]);
  assert.equal((await told(reader)).length, 1);
});

test("VD-511.09 a channel suspended for three days: 1,000 followers, the same bells, one push for each after it is back", async () => {
  await p.clear();
  const { id, channel } = await p.story();
  const state = (/** @type {string} */ to) => () =>
    decide("update app.channels set state = $2 where id = $1", [channel, to]);
  await roundTrip(channel, id, { hold: state("suspended"), lift: state("active") });
});
