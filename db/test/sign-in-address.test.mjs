// VD-121.06, ruling 59: a guesser is told from the crowd at his address by his phones, which are new to every number.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { phones, PIN } from "./phones.ts";

/** @typedef {import("./phones.ts").Held} Held */
const kit = await phones("address");
const { owner, one, close, proof, account, attempt, miss, enter, crowd, minute } = kit;
after(close);
const at = async (/** @type {string} */ address) =>
  (
    await owner("select failures, hits, strikes from app.pin_tries where key = 'address:' || $1", [
      address,
    ])
  )[0];
/** A phone that has just entered a code of this number. @param {Buffer} phone @param {[string?, Buffer?]} how */
async function coded(phone, ...how) {
  const { id: challenge, device } = await proof(phone, ...how);
  return { phone, device, challenge };
}
/** Numbers of other people, each with a code on a phone it never saw. */
const strangers = async (/** @type {number} */ size) =>
  Promise.all((await crowd(size)).map(({ phone }) => coded(phone)));
/** Wrong PINs, one phone after another. @param {Held[]} held @param {string} address */
async function guess(held, address) {
  const seen = { checked: 0, alarms: 0, waits: new Set() };
  for (const mine of held) {
    const tried = await miss(mine, address);
    if (tried.pin_hash === null) seen.waits.add(Math.ceil(tried.wait_s / 60));
    else seen.checked += 1;
    if (tried.alarm === true) seen.alarms += 1;
  }
  return seen;
}
/** Everybody signs in, one in `part` with a wrong PIN first. Returns the right PINs that were refused. */
async function arrive(
  /** @type {Held[]} */ people,
  /** @type {[string, number]} */ [address, part],
) {
  let refused = 0;
  const lane = async (/** @type {number} */ from) => {
    for (const [i, mine] of people.entries()) {
      if (i % 10 !== from) continue;
      if (Math.floor(i / 10) % part === 0) await miss(mine, address);
      if ((await attempt(mine, address)).pin_hash === null) refused += 1;
      else await enter(mine, address);
    }
  };
  await Promise.all(Array.from({ length: 10 }, (_, from) => lane(from)));
  return refused;
}

test("a guesser on three hundred numbers is stopped at two hundred with one alarm; five thousand people at his address sign in", async () => {
  const network = "one mobile network";
  const seen = await guess(await strangers(300), network);
  assert.deepEqual(seen, { checked: 200, alarms: 1, waits: new Set([60]) });
  const people = await crowd(5000);
  const started = performance.now();
  const refused = await arrive(people, [network, 10]);
  const perSecond = Math.round(5000 / ((performance.now() - started) / 1000));
  console.log(JSON.stringify({ evidence: "5,000 people, 500 wrong first", refused, perSecond }));
  assert.equal(refused, 0);
  assert.equal(
    (await at(network))?.failures,
    200,
    "a phone that is bound to its number counts nothing",
  );
});

test("a thousand new phones, one in four wrong at first, are a crowd: their address stays open", async () => {
  assert.equal(await arrive(await strangers(1000), ["fair", 4]), 0);
  assert.deepEqual(await at("fair"), { failures: 250, hits: 1000, strikes: 200 });
});

test("many wrong PINs on few numbers close those numbers and not the address", async () => {
  const held = await strangers(50);
  for (let i = 0; i < 5; i++) assert.equal((await guess(held, "family")).checked, 50);
  assert.deepEqual(await at("family"), { failures: 250, hits: 0, strikes: 50 });
  const [neighbour] = await strangers(1);
  assert.ok(neighbour);
  assert.equal((await attempt(neighbour, "family")).pin_hash, PIN);
});

test("a closed address opens after an hour, and what was missed before does not count again", async () => {
  const later = (/** @type {number} */ minutes) =>
    owner(
      `update app.pin_tries set since = since - make_interval(mins => $1), locked_until = locked_until - make_interval(mins => $1)
        where key like '%cafe%'`,
      [minutes],
    );
  const held = await strangers(200);
  assert.equal((await guess(held.slice(0, 199), "cafe")).alarms, 0);
  await later(61);
  assert.equal((await guess(held.slice(199), "cafe")).alarms, 0, "199 of them are an hour old");
  await later(30);
  assert.equal(
    (await guess(held.slice(0, 199), "cafe")).alarms,
    1,
    "each counts once in a new hour",
  );
  await later(59);
  const [mine] = held;
  assert.ok(mine);
  const { account_id: id } = await attempt(mine, "cafe");
  const { alarm } = await one("select app.pin_missed($1,'cafe') as alarm", [id]);
  assert.equal(alarm, false, "a try that was under way");
  const closed = await attempt(mine, "cafe");
  assert.ok(closed.pin_hash === null && closed.wait_s <= 60, String(closed.wait_s));
  await later(2);
  assert.equal((await attempt(mine, "cafe")).pin_hash, PIN);
  assert.equal((await miss(mine, "cafe")).alarm, false);
  assert.deepEqual(await at("cafe"), { failures: 1, hits: 0, strikes: 1 });
});

test("a phone that is bound to its number stays free of strangers when it comes with a code", async () => {
  const mine = await account();
  await minute();
  const stranger = await coded(mine.phone);
  for (let i = 0; i < 5; i++) await miss(stranger, "office");
  assert.equal((await attempt(stranger, "office")).wait_s, 900);
  await minute();
  const known = await coded(mine.phone, "sign_in", mine.device);
  for (let i = 0; i < 6; i++) await miss(known, "office");
  assert.deepEqual(await at("office"), { failures: 5, hits: 0, strikes: 1 });
  await owner("update app.pin_tries set locked_until = now() where locked_until is not null");
  assert.equal((await attempt(known, "office")).pin_hash, PIN);
  assert.notEqual((await enter(known, "office")).session_id, null);
  assert.deepEqual(await at("office"), { failures: 5, hits: 0, strikes: 1 });
  const left = "select count(*)::int as n from app.pin_tries where key = 'device:' || $1";
  assert.deepEqual(await owner(left, [mine.device.toString("hex")]), [{ n: 0 }]);
});

test("a new PIN that is sent again is no right guess more", async () => {
  const { phone } = await account();
  await minute();
  const mine = await coded(phone, "pin_reset");
  await one("select app.pin_reset($1,$2,$3)", [mine.challenge, mine.device, PIN]);
  for (let i = 0; i < 3; i++) {
    assert.equal((await attempt(mine, "again")).pin_hash, PIN);
    await one("select app.pin_again($1,$2,'again',$3)", [mine.challenge, mine.device, PIN]);
  }
  assert.equal((await at("again"))?.hits ?? 0, 0);
  assert.equal((await attempt(mine, "again")).pin_hash, PIN);
  await enter(mine, "again");
  assert.equal((await at("again"))?.hits, 1);
});
