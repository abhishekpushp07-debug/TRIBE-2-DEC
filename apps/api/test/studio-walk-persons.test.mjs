// VD-612.03, .08, .13: who is one person, who is the team, and what is left of somebody who goes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { crowd, kept, page, resend, signals, walkAll } from "../../../db/test/walk-lab.ts";
import { creator, now } from "../../../db/test/roll-lab.ts";
import { call, ticket } from "../../../db/test/beacon-lab.ts";
import { admin, asActor, rowOf, uuid, worker } from "../../../db/test/drama-lab.ts";
import { shift } from "../../../db/test/safety-worker.ts";

/** Accounts by the hundred, by a letter and their number, each with a session open. */
const accounts = (/** @type {string} */ letter, /** @type {number} */ n) =>
  admin.query(
    `with a as (insert into app.accounts (id) select md5($1 || i)::uuid from generate_series(1, $2::int) i returning id)
    insert into app.session_epochs (actor_id, epoch) select id, 1 from a`,
    [letter, n],
  );
const idsOf = async (/** @type {string} */ letter, /** @type {number} */ n) =>
  (
    await rowOf(
      "select array_agg(md5($1 || i)::uuid::text order by i) as ids from generate_series(1, $2::int) i",
      [letter, n],
    )
  ).ids;
/** The first `n` guests of a letter sign in as the accounts of another; returns what each was told. */
async function signIn(
  /** @type {string} */ account,
  /** @type {string} */ guest,
  /** @type {number} */ n,
) {
  const [ids, guests] = [await idsOf(account, n), await idsOf(guest, n)];
  const told = new Set();
  for (let i = 0; i < n; i++)
    told.add(
      (await asActor(ids[i], "select app.viewer_merge($1) as it", [guests[i]]))[0]?.it.state,
    );
  return [...told];
}
const of = (/** @type {string} */ letter) => `md5('${letter}' || i)::uuid`;

test("500 people, each a guest first and then signed in on two phones, are 500 at every step of the walk and the wall", async () => {
  await accounts("m", 500);
  const people = "from generate_series(1, 500) i";
  // As guests: episodes 1 and 2 on one phone, 1 and 3 on the other.
  await crowd(`select ${of("g")}, n, 150 - n, 'share', 'share', 5000 ${people}, generate_series(1, 2) n
    union all select ${of("h")}, n, 140 - n, 'feed', 'feed', 5000 ${people}, unnest('{1,3}'::int[]) n`);
  await signals(`select ${of("g")}, 'wall_seen', 6, 130 ${people}`);
  await walkAll();
  assert.equal(
    (await page("walk")).episodes[0].people,
    1000,
    "that two guests are one is not known yet",
  );
  assert.deepEqual(await signIn("m", "g", 500), ["joined"]);
  assert.deepEqual(await signIn("m", "h", 500), ["joined"]);
  // Signed in: the rest, the lock on both phones, and a record that the first phone had made before and sends only now.
  await crowd(`select ${of("m")}, n, 100 - n, 'next', 'feed', 40000 ${people}, generate_series(4, 5) n
    union all select ${of("m")}, 5, 80, 'next', 'feed', 40000 ${people}
    union all select ${of("g")}, 2, 120, 'share', 'share', 5000 ${people}`);
  await signals(
    `select ${of("m")}, kind, 6, 70 ${people}, unnest('{wall_seen,wall_tapped,wall_tapped}'::text[]) kind`,
  );
  await resend();
  await walkAll();
  const { episodes, walls } = await page("walk");
  assert.deepEqual(
    episodes.map((/** @type {any} */ e) => [e.people, e.went_on]),
    [...Array(4).fill([500, 500]), [500, null], [null, null]],
  );
  assert.deepEqual([walls[0].finished, walls[0].saw, walls[0].tapped], [500, 500, 500]);
  assert.deepEqual(await kept("door_weeks", "door, brought"), [
    { door: "feed", brought: 0 },
    { door: "next", brought: 0 },
    { door: "share", brought: 500 },
  ]);
});

test("two accounts on one phone are two people, and the guest before them belongs to the first", async () => {
  await accounts("x", 12);
  await accounts("y", 12);
  const phones = "from generate_series(1, 12) i";
  await crowd(`select ${of("q")}, 1, 150, 'feed', 'feed', 5000 ${phones}`);
  await walkAll();
  assert.deepEqual(await signIn("x", "q", 12), ["joined"]);
  assert.deepEqual(await signIn("y", "q", 12), ["taken"]);
  await crowd(`select ${of("x")}, 2, 140, 'next', 'feed', 5000 ${phones}
    union all select ${of("y")}, 1, 130, 'feed', 'feed', 5000 ${phones}`);
  await walkAll();
  const { episodes } = await page("walk");
  assert.deepEqual([episodes[0].people, episodes[0].went_on, episodes[1].people], [24, 12, 12]);
});

test("200 people tap 1 to 20 times and the owner 50 times, on a guest phone too: the page says 200", async () => {
  await signals(
    `select ${of("p")}, 'wall_tapped', 6, 100 - n / 60.0 from generate_series(1, 200) i, generate_series(1, i % 20 + 1) n`,
  );
  const phone = uuid();
  for (const viewer of [creator.id, phone])
    await signals(
      `select '${viewer}'::uuid, 'wall_tapped', 6, 100 - n / 60.0 from generate_series(1, 50) n`,
    );
  await walkAll();
  // The owner's phone was a guest until now: once it is known as his, it is not counted any more.
  assert.equal(
    (await asActor(creator.id, "select app.viewer_merge($1) as it", [phone]))[0]?.it.state,
    "joined",
  );
  await walkAll();
  const { days } = await page("interest?days=7");
  assert.deepEqual(
    days.map((/** @type {any} */ day) => day.asked),
    [200],
  );
  assert.deepEqual((await page("walk")).walls[0].tapped, 200);
});

const shown = async () =>
  [await page("walk"), await page("interest?days=90")].map(({ as_of: _, ...numbers }) => numbers);
const rowsLeft = async (/** @type {string[]} */ ids) =>
  (await rowOf("select count(*)::int as n from app.walkers where viewer_id = any ($1)", [ids])).n;

test("50 of 1,000 accounts are deleted: no row with their ids is left in the walk, and every number shown stands as before", async () => {
  await accounts("d", 1000);
  await crowd(
    `select ${of("d")}, n, 150 - n, 'feed', 'feed', 40000 from generate_series(1, 1000) i, generate_series(1, 1 + i % 5) n`,
  );
  await signals(`select ${of("d")}, 'wall_tapped', 6, 90 from generate_series(1, 300) i`);
  await walkAll();
  const before = await shown();
  assert.equal(before[0].episodes[0].people, 1000);
  const ids = await idsOf("d", 50);
  assert.equal(await rowsLeft(ids), 50);
  for (const id of ids) await asActor(id, "select app.delete_account($1)", [uuid()]);
  const { round } = shift({ workers: worker }, 15);
  for (let i = 0; i < 20 && (await rowsLeft(ids)) > 0; i++) await round();
  assert.equal(await rowsLeft(ids), 0);
  assert.equal((await kept("walkers", "viewer_id, began")).length, 950);
  assert.deepEqual(await shown(), before);
});

test("who clears the history or takes the drama out of it is no longer in the walk, the past numbers stay, and old records do not bring him back", async () => {
  await crowd(
    `select ${of("c")}, n, 150 - n, 'feed', 'feed', 40000 from generate_series(1, 30) i, generate_series(1, 5) n`,
  );
  await walkAll();
  const before = await shown();
  const [all, hour, drama, stays] = await idsOf("c", 4);
  assert.equal((await call("DELETE history?span=all", { ticket: ticket(all) })).status, 204);
  assert.equal((await call("DELETE history?span=hour", { ticket: ticket(hour) })).status, 204);
  assert.equal(
    (await call(`DELETE history/${String(now.drama.id)}`, { ticket: ticket(drama) })).status,
    204,
  );
  await crowd(`select '${String(all)}'::uuid, 1, 120, 'feed', 'feed', 5000`);
  await walkAll();
  assert.equal(await rowsLeft([String(all), String(drama)]), 0);
  assert.equal(await rowsLeft([String(hour), String(stays)]), 2, "he watched before that hour");
  assert.deepEqual(await shown(), before);
});
