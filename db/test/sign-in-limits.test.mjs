// VD-121, VD-122: limits that stop a guesser and never the crowd around him, and the cost of counting.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { hash, phones, PIN } from "./phones.ts";

const kit = await phones("limits");
const { user, owner, close, start, verify, proof, account, attempt, enter, crowd, minute } = kit;
after(close);
const queued = async (/** @type {(string | null)[]} */ ids) =>
  (
    await owner(
      "select count(*)::int as n from app.outbox_events where topic = 'code.send' and subject_id = any ($1)",
      [ids],
    )
  )[0]?.n;
const count = async (/** @type {string} */ key) =>
  (await owner("select failures from app.pin_tries where key = $1", [key]))[0]?.failures;
/** Rows read without an index by one call. @param {string} table @param {[string, unknown[]]} call */
async function scanned(table, [sql, values]) {
  const c = await user.connect();
  // The counts of a connection stand here until it hands them on, so the ones from before the call are taken off.
  const read = async () => {
    /** @type {import("pg").QueryResult<{ n: number }>} */
    const { rows } = await c.query(
      "select seq_tup_read::int as n from pg_stat_xact_all_tables where relname = $1",
      [table],
    );
    return rows[0]?.n ?? 0;
  };
  try {
    await c.query("begin");
    const before = await read();
    await c.query(sql, values);
    const after = await read();
    await c.query("commit");
    return after - before;
  } finally {
    c.release();
  }
}

test("five thousand people behind one address, one in ten wrong at first: no right PIN is refused", async () => {
  const people = await crowd(5000);
  const started = performance.now();
  let refused = 0;
  const lane = async (/** @type {number} */ from) => {
    for (const [i, mine] of people.entries()) {
      if (i % 10 !== from) continue;
      if (from === 0) await attempt(mine, "one mobile network");
      const tried = await attempt(mine, "one mobile network");
      if (tried.pin_hash === null) refused += 1;
      else await enter(mine, "one mobile network");
    }
  };
  await Promise.all(Array.from({ length: 10 }, (_, from) => lane(from)));
  const perSecond = Math.round(5000 / ((performance.now() - started) / 1000));
  console.log(JSON.stringify({ evidence: "5,000 people, 500 wrong first", refused, perSecond }));
  assert.equal(refused, 0);
  assert.equal(
    await count("address:one mobile network"),
    0,
    "a right PIN gives its wrong ones back",
  );
});

test("an address with three hundred wrong PINs an hour raises one alarm; it closes at three thousand", async () => {
  const seen = { checked: 0, alarms: 0 };
  const people = await crowd(80);
  for (const mine of people) {
    const tries = await Promise.all(Array.from({ length: 4 }, () => attempt(mine, "cafe")));
    seen.checked += tries.filter((given) => given.pin_hash !== null).length;
    seen.alarms += tries.filter((given) => given.alarm === true).length;
  }
  assert.deepEqual(seen, { checked: 320, alarms: 1 });
  const [neighbour, another] = await crowd(2);
  assert.ok(neighbour && another);
  assert.equal((await attempt(neighbour, "cafe")).pin_hash, PIN);
  await enter(neighbour, "cafe");
  await owner("update app.pin_tries set failures = 3000 where key = 'address:cafe'");
  assert.partialDeepStrictEqual(await attempt(another, "cafe"), { pin_hash: null, wait_s: 3600 });
});

test("a person who was locked out and then knows the PIN leaves nothing on the address", async () => {
  const [mine] = await crowd(1);
  assert.ok(mine);
  for (let i = 0; i < 6; i++) await attempt(mine, "office");
  await owner("update app.pin_tries set locked_until = now() where locked_until is not null");
  await attempt(mine, "office");
  await enter(mine, "office");
  assert.equal(await count("address:office"), 0);
  assert.equal(await count("device:" + mine.device.toString("hex")), undefined);
});

test("a right PIN is counted too: sixty checks an hour for one phone, and no other phone pays for it", async () => {
  const mine = await account();
  const other = { phone: mine.phone, device: hash() };
  await owner("insert into app.bound_phones (account_id, device_hash) values ($1,$2)", [
    mine.id,
    other.device,
  ]);
  let checked = 0;
  for (let i = 0; i < 80; i++) {
    if ((await attempt(mine, "loop")).pin_hash === null) continue;
    checked += 1;
    await enter(mine, "loop");
  }
  assert.equal(checked, 60);
  assert.equal(await count("address:loop"), 0, "a refused call does not count against its address");
  assert.equal((await attempt(other, "loop")).pin_hash, PIN);
});

test("past the day's codes a new number gets the same answer and no SMS; a known one still gets its code", async () => {
  await owner("delete from app.sms_days");
  const asked = await Promise.all(Array.from({ length: 10_000 }, () => start({ daily: 500 })));
  assert.equal(asked.filter((given) => given.challenge_id === null).length, 0);
  assert.equal(await queued(asked.map((given) => given.challenge_id)), 500);
  assert.equal(asked.filter((given) => given.closed === "new numbers").length, 1, "one alarm");
  const known = await crowd(100);
  const reset = (/** @type {{ phone: Buffer }} */ { phone }) =>
    start({ phone, purpose: "pin_reset", daily: 500 });
  const resets = await Promise.all(known.map(reset));
  assert.equal(await queued(resets.map((given) => given.challenge_id)), 100);
  await owner("update app.sms_days set sent = 500 + 4999");
  const [last, late] = await crowd(2);
  assert.ok(last && late);
  assert.equal((await reset(last)).closed, "every number", "its own alarm");
  const over = await reset(late);
  assert.deepEqual(
    [over.limited_s, over.closed, await queued([over.challenge_id])],
    [null, null, 0],
  );
  await owner("delete from app.sms_days");
});

test("ten thousand asks in a hundred minutes: one code a minute and five a day for a number, ten a day for a phone", async () => {
  const [numbers, devices] = [Array.from({ length: 20 }, hash), Array.from({ length: 10 }, hash)];
  for (let now = 0; now < 100; now++) {
    // Half flood twenty people from ever new phones, half ask for ever new numbers on ten phones.
    const asks = Array.from({ length: 100 }, (_, i) =>
      start(i < 50 ? { phone: numbers[i % 20] } : { device: devices[i % 10] }),
    );
    await Promise.all(asks);
    await minute();
  }
  const seen = await owner(
    `with mine as (select * from app.otp_challenges where phone_hash = any ($1) or device_hash = any ($2)),
       numbers as (select count(*)::int as n from mine group by phone_hash),
       phones as (select count(*)::int as n from mine group by device_hash)
     select (select max(n) from numbers) as a_number, (select max(n) from phones) as a_phone, (select count(*)::int from mine) as codes,
       (select count(*)::int from app.outbox_events e join mine m on m.id = e.subject_id) as messages,
       (select count(*)::int from mine a join mine b on a.phone_hash = b.phone_hash and a.id < b.id
         and a.created_at - b.created_at between interval '-1 minute' and interval '1 minute') as within_a_minute`,
    [numbers, devices],
  );
  const most = { a_number: 5, a_phone: 10, codes: 200, messages: 200, within_a_minute: 0 };
  assert.deepEqual(seen, [most]);
});

test("ten wrong codes a day for one number, from any phones; after that no code is looked at", async () => {
  const phone = hash();
  let wrong = 0;
  for (const tries of [4, 5, 5]) {
    const [device, code] = [hash(), hash()];
    await minute();
    const { challenge_id: id } = await start({ phone, device, code });
    for (let i = 0; i < tries; i++) {
      if ((await verify(id, device, [hash()])).outcome === "wrong") wrong += 1;
    }
    const right =
      tries === 4 || wrong < 10 ? undefined : (await verify(id, device, [code])).outcome;
    assert.equal(right, wrong < 10 ? undefined : "gone");
  }
  assert.equal(wrong, 10);
  await minute();
  assert.ok(Number((await start({ phone })).limited_s) > 80_000);
});

test("wrong codes over many numbers raise one alarm for their address", async () => {
  let alarms = 0;
  for (let i = 0; i < 62; i++) {
    const device = hash();
    const { challenge_id: id } = await start({ device });
    for (let n = 0; n < 5; n++) {
      if ((await verify(id, device, [hash(), "farm"])).alarm === true) alarms += 1;
    }
  }
  assert.equal(alarms, 1);
});

test("the review phone sends nothing and waits for nothing, but its fixed code has ten tries a day too", async () => {
  const phone = hash();
  let [opened, wrong] = [0, 0];
  for (let i = 0; i < 6; i++) {
    const device = hash();
    const { challenge_id: id } = await start({ phone, device, message: null });
    if (id === null) continue;
    opened += 1;
    for (let n = 0; n < 5; n++) {
      if ((await verify(id, device, [hash()])).outcome === "wrong") wrong += 1;
    }
  }
  assert.deepEqual([opened, wrong], [2, 10]);
});

test("one phone that asks for sixty numbers at the same moment gets ten codes", async () => {
  const device = hash();
  const asked = await Promise.all(Array.from({ length: 60 }, () => start({ device })));
  assert.equal(asked.filter((given) => given.challenge_id !== null).length, 10);
});

test("a new PIN finds its own counts among twenty thousand without reading them all", async () => {
  await owner(
    "insert into app.pin_tries (key, failures) select 'device:' || md5(i::text), 1 from generate_series(1, 20000) i",
  );
  await kit.owner("analyze app.pin_tries");
  const mine = await account();
  for (let i = 0; i < 3; i++) await attempt(mine);
  await minute();
  const { id, device } = await proof(mine.phone, "pin_reset");
  const read = await scanned("pin_tries", [
    "select app.pin_reset($1,$2,$3)",
    [id, device, "$argon2id$new"],
  ]);
  assert.equal(read, 0);
  assert.equal((await attempt(mine)).tries_left, 4, "its wrong tries are gone");
});

test("the sweep deletes five hundred of a kind at a time, follows its indexes and keeps what is live", async () => {
  const mine = await account();
  const sessions = `insert into app.sessions (account_id, generation, token_hash, device_hash, expires_at)
    select $1, 1, sha256(convert_to($2 || i, 'UTF8')), sha256(convert_to($2 || i, 'UTF8')), now() + $3::interval
      from generate_series(1, $4::integer) i`;
  await owner(sessions, [mine.id, "live", "90 days", 20_000]);
  await owner(sessions, [mine.id, "old", "-31 days", 700]);
  await owner(
    "insert into app.pin_tries (key, since) select 'device:old' || i, now() - interval '31 days' from generate_series(1, 1200) i",
  );
  await owner("analyze app.sessions");
  await owner("analyze app.pin_tries");
  const sweep = "select app.sweep_sign_in() as removed";
  const removed = [];
  for (let i = 0; i < 3; i++) {
    /** @type {import("pg").QueryResult<{ removed: number }>} */
    const { rows } = await user.query(sweep);
    removed.push(rows[0]?.removed);
  }
  assert.deepEqual(removed, [500, 500, 200]);
  const left = "select count(*)::int as n from app.sessions where account_id = $1";
  assert.deepEqual(await owner(left, [mine.id]), [{ n: 20_001 }]);
  const read = [await scanned("sessions", [sweep, []]), await scanned("pin_tries", [sweep, []])];
  // A join looks at one row before it learns that there is nothing to delete.
  assert.ok(Math.max(...read.map(Number)) <= 1, String(read));
});
