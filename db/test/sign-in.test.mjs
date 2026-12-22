// VD-121 to VD-123 below the API: limits under parallel calls and over time, the life of a session, and what each role can read.
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { after, test } from "node:test";
import pg from "pg";
import { cloneDb, ensureTemplate } from "../testdb.mjs";

await ensureTemplate();
const db = await cloneDb("limits");
const user = new pg.Pool({ connectionString: db.urls.app_user, max: 10 });
const migrator = new pg.Pool({ connectionString: db.urls.migrator, max: 1 });
after(async () => {
  await Promise.all([user.end(), migrator.end()]);
  await db.drop();
});
/** @param {string} sql @param {unknown[]} [values] */
async function owner(sql, values = []) {
  await migrator.query("begin");
  await migrator.query("select set_config('try.auth_op','sign_in',true)");
  /** @type {pg.QueryResult<Record<string, unknown>>} */
  const found = await migrator.query(sql, values);
  await migrator.query("commit");
  return found.rows;
}
const hash = () => createHash("sha256").update(randomBytes(16)).digest();
const PIN = "$argon2id$synthetic";
/**
 * @typedef {{ challenge_id: string | null, limited_s: number | null, day_left: number | null, outcome: string,
 *   account_id: string, session_id: string, pin_hash: string | null, tries_left: number, wait_s: number, alarm: boolean | null,
 *   expires_at: Date }} Row The columns these functions answer with.
 */
/** @param {string} sql @param {unknown[]} values */
async function rows(sql, values) {
  /** @type {pg.QueryResult<Row>} */
  const found = await user.query(sql, values);
  return found.rows;
}
/** @param {string} sql @param {unknown[]} values */
async function one(sql, values) {
  const [row] = await rows(sql, values);
  assert.ok(row);
  return row;
}
/** @param {{ phone?: Buffer, device?: Buffer, code?: Buffer, daily?: number }} [given] */
const start = ({ phone = hash(), device = hash(), code = hash(), daily = 1_000_000 } = {}) =>
  one("select * from app.code_start($1,1,array[$2::bytea],$3,$4,$5,'sign_in','sealed',$6)", [
    randomUUID(),
    phone,
    "sealed number of a phone",
    device,
    code,
    daily,
  ]);
/** A verified code on a phone. @param {Buffer} phone */
async function proof(phone) {
  const [device, code] = [hash(), hash()];
  const { challenge_id: id } = await start({ phone, device, code });
  await one("select * from app.code_verify($1,$2,$3)", [id, device, code]);
  return { id, device };
}
/** An account on a phone it is bound to. */
async function account() {
  const phone = hash();
  const { id, device } = await proof(phone);
  const token = hash();
  const made = await one("select * from app.sign_up($1,$2,$3,'2026-12',$4,false,'Test phone')", [
    id,
    device,
    PIN,
    token,
  ]);
  assert.equal(made.outcome, "created");
  return { phone, device, token, id: made.account_id, session: made.session_id };
}
/** @param {{ phone: Buffer, device: Buffer }} on */
const attempt = ({ phone, device }, address = "home") =>
  one("select * from app.pin_try(null,array[$1::bytea],$2,null,$3)", [phone, device, address]);
/** @param {{ phone: Buffer, device: Buffer }} on */
const enter = ({ phone, device }, address = "home") =>
  one(
    `select * from app.pin_passed(null,array[$1::bytea],$2,$3,$4,false,null,null,null,null,null)`,
    [phone, device, address, hash()],
  );
const settled = () => owner("delete from app.pin_tries where key like 'device:%'");
const minute = () =>
  owner("update app.otp_challenges set created_at = created_at - interval '61 seconds'");

test("parallel wrong PINs: exactly five are compared, then the waits are 15, 30 and 60 minutes", async () => {
  const mine = await account();
  const answers = await Promise.all(Array.from({ length: 200 }, () => attempt(mine)));
  assert.equal(answers.filter((given) => given.pin_hash !== null).length, 5);
  const waits = answers.filter((given) => given.pin_hash === null).map((given) => given.wait_s);
  assert.deepEqual(new Set(waits), new Set([900]));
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
  assert.equal((await attempt(mine)).tries_left, 4, "the right PIN clears count and strikes");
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

test("one address: three hundred wrong PINs an hour, one alarm; five thousand right ones are never refused", async () => {
  const seen = { checked: 0, alarms: 0 };
  for (let i = 0; i < 80; i++) {
    const mine = await account();
    const tries = await Promise.all(Array.from({ length: 4 }, () => attempt(mine, "cafe")));
    seen.checked += tries.filter((given) => given.pin_hash !== null).length;
    seen.alarms += tries.filter((given) => given.alarm === true).length;
  }
  assert.deepEqual(seen, { checked: 300, alarms: 1 });

  const crowd = Array.from({ length: 5000 }, () => ({ phone: hash(), device: hash() }));
  const lists = [crowd.map((given) => given.phone), crowd.map((given) => given.device)];
  await owner(
    `with given as (select * from unnest($1::bytea[], $2::bytea[]) as g(phone, device)),
       made as (insert into app.accounts (phone_key, phone_hash, phone_sealed, pin_hash, age_declared_at, terms_version)
         select 1, g.phone, 'sealed number of a phone', $3, now(), '2026-12' from given g returning id, phone_hash),
       epochs as (insert into app.session_epochs (actor_id, epoch) select id, 1 from made)
     insert into app.bound_phones (account_id, device_hash)
       select m.id, g.device from made m join given g on g.phone = m.phone_hash`,
    [...lists, PIN],
  );
  const started = performance.now();
  let refused = 0;
  await Promise.all(
    Array.from({ length: 10 }, async (_, lane) => {
      for (let i = lane; i < crowd.length; i += 10) {
        const mine = crowd[i];
        assert.ok(mine);
        const tried = await attempt(mine, "one mobile network");
        if (tried.pin_hash === null) refused += 1;
        else await enter(mine, "one mobile network");
      }
    }),
  );
  const perSecond = Math.round(5000 / ((performance.now() - started) / 1000));
  console.log(JSON.stringify({ evidence: "5,000 people, one address", refused, perSecond }));
  assert.equal(refused, 0);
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

test("ten thousand asks: the daily stop of the whole app holds and is said once", async () => {
  await owner("delete from app.sms_days");
  const given = await Promise.all(Array.from({ length: 10_000 }, () => start({ daily: 500 })));
  assert.equal(given.filter((answer) => answer.challenge_id !== null).length, 500);
  assert.equal(given.filter((answer) => answer.day_left === 0).length, 1, "one alert");
  assert.deepEqual(await owner("select sent from app.sms_days"), [{ sent: 500 }]);
  await owner("delete from app.sms_days");
});

test("parallel codes: exactly five wrong ones are counted, and the right one wins once", async () => {
  const [device, code] = [hash(), hash()];
  const guessed = await start({ device, code });
  const right = await start({ device, code });
  const check = (/** @type {string | null} */ id, /** @type {Buffer} */ value) =>
    one("select outcome from app.code_verify($1,$2,$3)", [id, device, value]).then(
      (row) => row.outcome,
    );
  const wrong = await Promise.all(
    Array.from({ length: 12 }, () => check(guessed.challenge_id, hash())),
  );
  assert.equal(wrong.filter((outcome) => outcome === "wrong").length, 5);
  assert.equal(await check(guessed.challenge_id, code), "gone");
  const both = await Promise.all([1, 2].map(() => check(right.challenge_id, code)));
  assert.deepEqual(both.sort(), ["gone", "new"]);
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
  const left = (/** @type {Row | undefined} */ row) =>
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
