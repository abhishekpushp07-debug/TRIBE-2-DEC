// VD-122, VD-123: two calls for one account at the same moment. A PIN counts only while it is still the stored one, a given-up
// number opens nothing, and no two calls wait for each other.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { adminClient } from "../testdb.mjs";
import { hash, phones, PIN } from "./phones.ts";

const kit = await phones("races");
const { user, owner, close, start, verify, proof, account, attempt, enter, minute } = kit;
after(close);
const NEXT = "$argon2id$next";
/** @typedef {Awaited<ReturnType<typeof account>>} Account */
/** @typedef {{ compared?: string, pin?: string, challenge?: string | null, only?: string | null }} Change */
/** One signed-in change on a transaction the caller ends. @param {import("pg").PoolClient} c @param {Account} on @param {Change} to */
async function change(c, on, { compared = PIN, pin, challenge, only }) {
  await c.query("begin");
  await c.query(
    "select set_config('try.actor_id',$1,true), set_config('try.session_epoch','1',true)",
    [on.id],
  );
  /** @type {import("pg").QueryResult<{ epoch: number | null }>} */
  const { rows } = await c.query("select app.account_change($1,'home',$2,$3,$4,$5)::int as epoch", [
    on.session,
    compared,
    pin,
    challenge,
    only,
  ]);
  return rows[0]?.epoch;
}
/** @template T @param {(c: import("pg").PoolClient) => Promise<T>} work */
async function onOne(work) {
  const c = await user.connect();
  try {
    return await work(c);
  } finally {
    await c.query("rollback");
    c.release();
  }
}
/** @param {Account} on @param {Change} to */
const changed = (on, to) =>
  onOne(async (c) => {
    const epoch = await change(c, on, to);
    await c.query("commit");
    return epoch;
  });
/** Another phone of the account. @param {Account} on */
async function second(on) {
  const device = hash();
  await owner("insert into app.bound_phones (account_id, device_hash) values ($1,$2)", [
    on.id,
    device,
  ]);
  const { session_id: session } = await enter({ phone: on.phone, device });
  return { ...on, device, session };
}
const stored = async (/** @type {Account} */ { id }) =>
  (await owner("select pin_hash from app.accounts where id = $1", [id]))[0]?.pin_hash;
const live = async (/** @type {Account} */ { id, device }) =>
  (
    await owner(
      "select count(*)::int as n from app.sessions where account_id = $1 and device_hash = $2 and revoked_at is null",
      [id, device],
    )
  )[0]?.n;

test("a sign-in that was compared with the PIN before its change opens nothing", async () => {
  const mine = await account();
  const thief = await second(mine);
  const { pin_hash: compared } = await attempt(thief);
  assert.equal(compared, PIN);
  assert.equal(await changed(mine, { pin: NEXT }), 2);
  const late = await enter(thief);
  assert.deepEqual([late.account_id, late.session_id], [mine.id, null], "a wrong PIN by now");
  assert.equal(await live(thief), 0);
});

test("a newer secret's hash of the old PIN never replaces the new PIN", async () => {
  const mine = await account();
  const thief = await second(mine);
  await attempt(thief);
  await changed(mine, { pin: NEXT });
  assert.equal((await enter(thief, "home", [PIN, "$argon2id$old-again"])).session_id, null);
  assert.equal(await stored(mine), NEXT);
  assert.notEqual((await enter(mine, "home", [NEXT, "$argon2id$next-again"])).session_id, null);
  assert.equal(await stored(mine), "$argon2id$next-again", "the hash it was made from");
});

test("not me: a PIN change of the ended side that was compared earlier changes nothing", async () => {
  const mine = await account();
  const [thief, his] = [await second(mine), await second(mine)];
  assert.equal(await changed(mine, { pin: NEXT, only: thief.session }), 1);
  assert.equal(await changed(his, { pin: "$argon2id$his" }), 0);
  assert.equal(await stored(mine), NEXT);
  const again = await changed(his, { compared: NEXT, pin: "$argon2id$third", only: thief.session });
  assert.equal(again, 1, "two phones may both say it about the same one");
});

test("not me ends the phone, also when it signed in again after the list was read", async () => {
  const mine = await account();
  const listed = await second(mine);
  assert.notEqual((await enter(listed)).session_id, null);
  await changed(mine, { pin: NEXT, only: listed.session });
  assert.equal(await live(listed), 0);
  assert.equal(await live(mine), 1);
});

test("a reset for the old number that was on its way when the number changed resets nothing", async () => {
  const mine = await account();
  await minute();
  const old = await proof(mine.phone, "pin_reset");
  const { id: challenge } = await proof(hash(), "new_number", mine.device);
  const done = await onOne(async (c) => {
    await c.query("begin");
    await c.query("select now()");
    assert.equal(await changed(mine, { challenge }), 1);
    /** @type {import("pg").QueryResult<{ done: boolean }>} */
    const { rows } = await c.query("select app.pin_reset($1,$2,$3) as done", [
      old.id,
      old.device,
      NEXT,
    ]);
    return rows[0]?.done;
  });
  assert.equal(done, false);
  assert.equal(await stored(mine), PIN);
});

test("a code asked for the old number while it is being changed belongs to nobody", async () => {
  const mine = await account();
  await minute();
  const { id: challenge } = await proof(hash(), "new_number", mine.device);
  const [device, code] = [hash(), hash()];
  const asked = await onOne(async (c) => {
    await change(c, mine, { challenge });
    const waiting = start({ phone: mine.phone, device, code, purpose: "pin_reset" });
    await new Promise((resolve) => setTimeout(resolve, 200));
    await c.query("commit");
    return waiting;
  });
  assert.equal((await verify(asked.challenge_id, device, [code])).outcome, "new");
});

test("a number that somebody joins with in the same moment stays theirs, without an error", async () => {
  const mine = await account();
  const number = hash();
  const { id: challenge } = await proof(number, "new_number", mine.device);
  await minute();
  const joining = await proof(number);
  const answer = await onOne(async (c) => {
    await c.query("begin");
    await c.query("select app.sign_up($1,$2,$3,'2026-12',$4,false,null)", [
      joining.id,
      joining.device,
      PIN,
      hash(),
    ]);
    const waiting = changed(mine, { challenge });
    await new Promise((resolve) => setTimeout(resolve, 200));
    await c.query("commit");
    return waiting;
  });
  assert.equal(answer, null);
  assert.equal((await attempt(mine)).pin_hash, PIN, "the old number still signs in");
});

/** Two calls that both need the held row; what became of each. @param {[string, unknown[]]} row @param {(() => Promise<unknown>)[]} calls */
async function behind([sql, values], calls) {
  const admin = await adminClient(kit.name);
  await admin.query("begin");
  await admin.query(sql, values);
  const running = [];
  for (const call of calls) {
    running.push(call());
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  const outcomes = Promise.allSettled(running);
  await admin.query("commit");
  await admin.end();
  return (await outcomes).map((one) => one.status);
}
const both = ["fulfilled", "fulfilled"];

test("a sign-in beside a PIN reset, and beside a PIN change, never locks both", async () => {
  const path = "select from app.pin_tries where key like 'phone:' || $1 || ':%' for update";
  const mine = await account();
  await attempt(mine);
  await minute();
  const reset = await proof(mine.phone, "pin_reset");
  const resetting = () =>
    user.query("select app.pin_reset($1,$2,$3)", [reset.id, reset.device, NEXT]);
  assert.deepEqual(await behind([path, [mine.id]], [() => enter(mine), resetting]), both);
  const other = await account();
  await attempt(other);
  const changing = () => changed(other, { pin: NEXT });
  assert.deepEqual(await behind([path, [other.id]], [() => enter(other), changing]), both);
});

test("a PIN try on one phone beside a PIN change on another, behind one address, never locks both", async () => {
  const mine = await account();
  const other = await second(mine);
  await attempt(mine);
  await attempt(other);
  const path = "select from app.pin_tries where key = 'phone:' || $1 || ':' || $2 for update";
  const row = [mine.id, other.device.toString("hex")];
  // The try stands first in line for its own row; the change needs that row and the address both of them count on.
  const calls = [() => attempt(other), () => changed(mine, { pin: NEXT })];
  assert.deepEqual(await behind([path, row], calls), both);
  assert.equal(await stored(mine), NEXT);
});

test("the first refresh of a day beside a sign-in on the same phone never locks both", async () => {
  const mine = await account();
  await owner("update app.sessions set last_seen_on = current_date - 1 where id = $1", [
    mine.session,
  ]);
  await owner("update app.accounts set last_used_on = current_date - 1 where id = $1", [mine.id]);
  const refresh = () => user.query("select * from app.session_actor($1)", [mine.token]);
  const row = "select from app.sessions where id = $1 for update";
  assert.deepEqual(await behind([row, [mine.session]], [refresh, () => enter(mine)]), both);
});
