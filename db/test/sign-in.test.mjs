// VD-121 to VD-123 below the API: limits under parallel calls and over time, the life of a session, and what each role can read.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { hash, phones, PIN } from "./phones.ts";

const kit = await phones("signin");
const { user, owner, rows, one, close, start, verify, proof, account, attempt, enter, minute } =
  kit;
after(close);
const settled = () => owner("delete from app.pin_tries where key like 'device:%'");

test("parallel wrong PINs: exactly five are compared, then the waits are 15, 30 and 60 minutes", async () => {
  const mine = await account();
  const answers = await Promise.all(Array.from({ length: 200 }, () => attempt(mine)));
  assert.equal(answers.filter((given) => given.pin_hash !== null).length, 5);
  const waits = answers.filter((given) => given.pin_hash === null).map((given) => given.wait_s);
  // The lock is 900 s; the last of two hundred calls may begin some seconds into it.
  assert.ok(
    waits.every((wait) => wait <= 900 && wait > 840),
    String([...new Set(waits)]),
  );
  for (const wait of [1800, 3600]) {
    await settled();
    await owner("update app.pin_tries set locked_until = now()");
    for (let i = 0; i < 5; i++) assert.equal((await attempt(mine)).tries_left, 4 - i);
    assert.equal((await attempt(mine)).wait_s, wait);
  }
  await settled();
  await owner("update app.pin_tries set locked_until = now()");
  assert.equal((await attempt(mine)).tries_left, 4);
  assert.equal((await enter(mine)).account_id, mine.id);
  assert.equal((await attempt(mine)).tries_left, 4, "the right PIN clears the count");
  for (let i = 0; i < 4; i++) await attempt(mine);
  assert.equal((await attempt(mine)).wait_s, 900, "and the locks before it");
});

test("a wait is never longer than its lock, also for a call that began before the lock", async () => {
  const mine = await account();
  const early = await user.connect();
  await early.query("begin");
  await new Promise((resolve) => setTimeout(resolve, 1200));
  for (let i = 0; i < 5; i++) await attempt(mine);
  /** @type {import("pg").QueryResult<{ wait_s: number }>} */
  const { rows } = await early.query(
    "select wait_s from app.pin_try(null,array[$1::bytea],$2,null,'home')",
    [mine.phone, mine.device],
  );
  await early.query("commit");
  early.release();
  assert.equal(rows[0]?.wait_s, 900);
});

test("one device that tries many numbers stops at twenty wrong PINs an hour", async () => {
  const device = hash();
  const people = [];
  for (let i = 0; i < 30; i++) {
    const { id, phone } = await account();
    await owner("insert into app.bound_phones (account_id, device_hash) values ($1,$2)", [
      id,
      device,
    ]);
    people.push(phone);
  }
  let checked = 0;
  for (const phone of people) {
    if ((await attempt({ phone, device }, "bus")).pin_hash !== null) checked += 1;
  }
  assert.equal(checked, 20);
  await owner("update app.pin_tries set since = now() - interval '61 minutes'");
  const after = await attempt({ phone: people[29] ?? hash(), device }, "bus");
  assert.equal(after.pin_hash, PIN);
});

test("codes: fifty taps are one, a number gets one a minute and five a day, a phone ten a day", async () => {
  const [phone, device] = [hash(), hash()];
  const taps = await Promise.all(Array.from({ length: 50 }, () => start({ phone, device })));
  assert.equal(new Set(taps.map((given) => given.challenge_id)).size, 1);
  const queued = "select count(*)::int as n from app.outbox_events where subject_id = $1";
  assert.deepEqual(await owner(queued, [taps[0]?.challenge_id]), [{ n: 1 }]);
  const soon = await start({ phone });
  assert.ok(Number(soon.limited_s) > 50 && Number(soon.limited_s) <= 60, "on every phone");
  for (let i = 0; i < 4; i++) {
    await minute();
    assert.equal((await start({ phone })).limited_s, null);
  }
  await minute();
  const sixth = await start({ phone });
  assert.equal(sixth.challenge_id, null);
  assert.ok(Number(sixth.limited_s) > 86_000);
  for (let i = 0; i < 9; i++) assert.equal((await start({ device })).limited_s, null);
  assert.ok(Number((await start({ device })).limited_s) > 80_000);
});

test("parallel codes: exactly five wrong ones are counted, and the right one wins once", async () => {
  const [device, code] = [hash(), hash()];
  const guessed = await start({ device, code });
  const right = await start({ device, code });
  const check = (/** @type {string | null} */ id, /** @type {Buffer} */ value) =>
    verify(id, device, [value]).then((row) => row.outcome);
  const wrong = await Promise.all(
    Array.from({ length: 12 }, () => check(guessed.challenge_id, hash())),
  );
  assert.equal(wrong.filter((outcome) => outcome === "wrong").length, 5);
  assert.equal(await check(guessed.challenge_id, code), "gone");
  const both = await Promise.all([1, 2].map(() => check(right.challenge_id, code)));
  assert.deepEqual(both.sort(), ["gone", "new"]);
});

test("two phones that send the right code together: the one that asked wins, once", async () => {
  for (let i = 0; i < 20; i++) {
    const [asker, other, code] = [hash(), hash(), hash()];
    const { challenge_id: id } = await start({ device: asker, code });
    const seen = await Promise.all(
      [other, asker, other, asker].map((device) => verify(id, device, [code])),
    );
    const [first, own, second, again] = seen.map((row) => row.outcome);
    assert.deepEqual([first, second], ["gone", "gone"], "another phone");
    assert.deepEqual([own, again].sort(), ["gone", "new"]);
  }
});

test("two phones that join with one number together make one account", async () => {
  const phone = hash();
  const first = await proof(phone);
  await minute();
  const both = [first, await proof(phone)];
  const outcomes = await Promise.all(
    both.map(({ id, device }) =>
      one("select outcome from app.sign_up($1,$2,$3,'2026-12',$4,false,null)", [
        id,
        device,
        PIN,
        hash(),
      ]).then((row) => row.outcome),
    ),
  );
  assert.deepEqual(outcomes.sort(), ["created", "exists"]);
  const made = `select a.id, e.topic from app.accounts a left join app.outbox_events e on e.subject_id = a.id
    where a.phone_hash = $1`;
  assert.deepEqual(
    (await owner(made, [phone])).map((row) => row.topic),
    ["account.created"],
    "one account, one join record",
  );
});

test("a session lives 180 days from its last use; the first use of a day moves its end", async () => {
  const mine = await account();
  const use = async () => (await rows("select * from app.session_actor($1)", [mine.token]))[0];
  const pass = (/** @type {number} */ days) =>
    owner(
      `update app.sessions set last_seen_on = last_seen_on - $1::integer,
         expires_at = expires_at - make_interval(days => $1) where id = $2`,
      [days, mine.session],
    );
  const left = (/** @type {import("./phones.ts").Row | undefined} */ row) =>
    Math.round(((row?.expires_at.getTime() ?? 0) - Date.now()) / 86_400_000);
  for (const days of [30, 179]) {
    await pass(days);
    assert.equal(left(await use()), 180, `${String(days)} days without a use`);
  }
  await pass(181);
  assert.equal(await use(), undefined);
});

test("the API role reads no number hash, PIN hash, code, binding or try, even with a forged account", async () => {
  const mine = await account();
  const c = await user.connect();
  try {
    for (const read of [
      "select phone_hash from app.accounts",
      "select pin_hash from app.accounts",
      "select device_hash from app.sessions",
      "select id from app.otp_challenges",
      "select key from app.pin_tries",
      "select account_id from app.bound_phones",
      "select id from app.recovery_requests",
      "select app.pin_write($1, 'x', null, null)",
    ]) {
      const values = read.includes("$1") ? [mine.id] : [];
      await assert.rejects(c.query(read, values), { code: "42501" }, read);
    }
    await c.query("begin");
    await c.query("select set_config('try.actor_id',$1,true)", [mine.id]);
    await c.query("select set_config('try.session_epoch','7',true)");
    assert.equal((await c.query("select phone_sealed from app.accounts")).rowCount, 0);
    assert.equal((await c.query("select id from app.sessions")).rowCount, 0);
    await c.query("rollback");
  } finally {
    c.release();
  }
});
