// VD-319.02 to VD-319.04: an account plays locked episodes on two phones at once.
import assert from "node:assert/strict";
import { test } from "node:test";
import { newDrama, read, rowsOf, rowOf, ask } from "../../../db/test/drama-lab.ts";
import { heard, nothingWaits } from "../../../db/test/back-lab.ts";
import { get, putFiles } from "../../../db/test/edge-lab.ts";
import { creator, dramaA, dramaB, sites } from "../../../db/test/play-lab.ts";
import { later, passOn, payer, phoneOf, record, three } from "../../../db/test/phone-lab.ts";

/** @typedef {import("../../../db/test/phone-lab.ts").Phone} Phone */
const { api } = sites.cloudfront;
const LOCKED = String(dramaA.episodes[5].id);
const PASS = `${String(dramaA.id)}/pass`;
const file = `${String(dramaA.episodes[5].package)}/master.m3u8`;
/** The status, the body and the pass of one call. @param {Phone} phone */
async function asks(phone, path = PASS) {
  const r = await passOn(api, phone, path);
  const body = await read(r);
  return { status: r.status, body, pass: body.passes?.[0] };
}
/** @param {Phone[]} phones */
const named = (...phones) => phones.map(({ session, name }) => ({ id: session, name }));
/** Whether the edge still serves the locked episode with this pass. @param {any} pass */
const plays = async (pass) => (await get(pass, file)).status;
/** What a phone hears about its place. @param {Phone} phone @param {string} state @param {string} [place] */
const says = async (phone, state, place = phone.session) =>
  (await record(api, phone, [LOCKED, place, state])).place;

test("A and B play, C reads 409 with the number 2 and both names and gets no pass; the free episodes play on all three", async () => {
  const who = await payer(dramaA, dramaB);
  const a = await phoneOf(who, "Redmi of Asha");
  const b = await phoneOf(who, "TV in the hall");
  const c = await phoneOf(who, "Tab");
  const [onA, onB] = [await asks(a), await asks(b)];
  assert.deepEqual([onA.status, onB.status], [200, 200]);
  assert.deepEqual([await plays(onA.pass), await plays(onB.pass)], [200, 200]);
  assert.deepEqual([onA.body.place, onB.body.place], [a.session, b.session]);
  const other = `${String(dramaB.id)}/pass`;
  for (const path of [PASS, other]) {
    const { status, body } = await asks(c, path);
    assert.deepEqual([status, body.code, body.limit], [409, "PHONE_LIMIT", 2]);
    assert.deepEqual(body.phones, named(a, b));
    assert.equal(body.passes, undefined);
  }
  const given = await rowsOf("select from app.passes where session_id = $1", [c.session]);
  assert.equal(given.length, 0, "a refused call leaves no pass behind");
  assert.equal((await asks(a, other)).status, 200, "the second drama on a phone");
  const poor = await phoneOf(await payer(), "Phone without a grant");
  assert.equal((await asks(poor)).body.code, "EPISODE_LOCKED");
  for (const who of [a, b, c]) {
    const page = await ask(api, `GET /api/v1/public/dramas/${String(dramaA.id)}/next`, { who });
    const [first] = (await read(page)).episodes;
    assert.equal((await get(first.play, first.play.file)).status, 200, who.name);
  }
});

/** The pass of a UA16 drama, after the age step on this phone. @param {Phone} who @param {string} drama */
async function grownPass(who, drama) {
  const step = { who, body: { age_confirmed: true } };
  const { ticket } = await read(await ask(api, "POST /api/v1/viewer/ticket", step));
  const r = await ask(api, `POST /api/v1/dramas/${drama}/pass`, { who, ticket });
  return { status: r.status, body: await read(r) };
}
test("the free episodes of a UA16 drama play on the third phone too, and its answer names the two phones", async () => {
  const grown = await newDrama(creator.id, { released: 7 });
  const rate = "update app.dramas set rating = 'UA16', descriptors = '{themes}' where id = $1";
  await rowsOf(rate, [grown.id]);
  await putFiles(grown);
  const [a, b, c] = await three(grown);
  const onA = await grownPass(a, grown.id);
  const onB = await grownPass(b, grown.id);
  const onC = await grownPass(c, grown.id);
  assert.deepEqual([onA.status, onB.status, onC.status], [200, 200, 200]);
  assert.deepEqual([onA.body.phones, onC.body.phones], [[], named(a, b)]);
  assert.deepEqual([onA.body.episodes.length, onA.body.place], [7, a.session]);
  const numbers = onC.body.episodes.map((/** @type {any} */ e) => e.number);
  assert.deepEqual([numbers, onC.body.place], [[1, 2, 3, 4, 5], null]);
  for (const pass of onC.body.passes) assert.equal((await get(pass, "master.m3u8")).status, 200);
  const sixth = `../${String(grown.episodes[5].package)}/master.m3u8`;
  assert.equal((await get(onC.body.passes[0], sixth)).status, 403);
  const noted = await rowsOf("select from app.passes where session_id = $1", [c.session]);
  assert.equal(noted.length, 0, "a line on the block list never names a pass for free episodes");
});

test("two calls at the same moment for the last place: one wins, twenty times; of ten phones at once two win", async () => {
  for (let round = 0; round < 20; round++) {
    const [a, b, c] = await three(dramaA);
    assert.equal((await asks(a)).status, 200);
    const both = await Promise.all([asks(b), asks(c)]);
    assert.deepEqual(both.map(({ status }) => status).toSorted(), [200, 409], `round ${round}`);
  }
  const who = await payer(dramaA);
  const many = [];
  for (let i = 0; i < 10; i++) many.push(await phoneOf(who, `Phone ${i}`));
  const all = await Promise.all(many.map((phone) => asks(phone)));
  assert.equal(all.filter(({ status }) => status === 200).length, 2);
  assert.equal(all.filter(({ status }) => status === 409).length, 8);
});

test("C taps play here instead of A: C plays within 2 s, A is refused at both edges within 60 s and reads why, B sees nothing", async () => {
  await nothingWaits();
  const [a, b, c] = await three(dramaA);
  const [onA, onB] = [await asks(a), await asks(b)];
  const saved = await asks(a, `${PASS}?download=1`);
  const start = performance.now();
  const taken = await asks(c, `${PASS}?instead=${a.session}`);
  assert.equal(taken.status, 200);
  assert.equal(await plays(taken.pass), 200);
  assert.ok(performance.now() - start < 2_000, "C plays within 2 s");
  assert.equal(await says(a, "playing"), "lost", "the next watch record of A");
  const again = await asks(a);
  assert.deepEqual([again.status, again.body.code], [409, "PHONE_LIMIT"]);
  assert.deepEqual(new Set(again.body.phones), new Set(named(b, c)), "the card of A");
  await heard();
  assert.ok(performance.now() - start < 60_000);
  assert.equal(await plays(onA.pass), 403, "a phone that asks nobody is stopped by the edge");
  assert.equal(await plays(saved.pass), 200, "what A saves is no play");
  assert.deepEqual([await plays(onB.pass), await plays(taken.pass)], [200, 200]);
  assert.equal(await says(b, "playing"), "kept");
});

test("nobody ends the phone of another account, and an instead that is no id is a wrong field", async () => {
  const [a, b, c] = await three(dramaA);
  const stranger = await phoneOf(await payer(dramaA), "Phone of a stranger");
  for (const phone of [stranger, a, b]) assert.equal((await asks(phone)).status, 200);
  assert.equal((await asks(c, `${PASS}?instead=${stranger.session}`)).status, 409);
  assert.equal(await says(stranger, "playing"), "kept");
  const wrong = await asks(c, `${PASS}?instead=x`);
  assert.deepEqual([wrong.status, wrong.body.code], [400, "VALIDATION_FAILED"]);
});

test("the app on A is killed at second 30: at 2 minutes C gets a pass, a paused phone keeps its place 10 minutes, one that left gives it at once", async () => {
  await nothingWaits();
  const [a, b, c] = await three(dramaA);
  const onA = await asks(a);
  await asks(b);
  await later(a, 30);
  assert.equal(await says(a, "playing"), "kept", "the last word of A, at second 30");
  await later(a, 60);
  await says(b, "playing");
  await later(a, 29);
  assert.equal((await asks(c)).status, 409, "a second before 2 minutes");
  await later(a, 1);
  assert.equal((await asks(c)).status, 200, "at 2 minutes");
  assert.equal(await says(a, "playing"), "lost");
  await heard();
  assert.equal(await plays(onA.pass), 403, "the pass of the dead phone went with its place");

  assert.equal(await says(c, "paused"), "kept");
  for (let minute = 1; minute < 10; minute++) {
    await later(a, 60);
    await says(b, "playing");
    assert.equal((await asks(a)).status, 409, `C is paused for ${minute} minutes`);
  }
  await later(a, 60);
  await says(b, "playing");
  assert.equal((await asks(a)).status, 200, "after 10 minutes the place is free");
  assert.equal(await says(b, "left"), "kept");
  assert.equal((await asks(c)).status, 200, "a phone that left gives its place at once");
});

test("a phone that was silent keeps its place as long as nobody took it, and a phone that was signed out holds none", async () => {
  const [a, b, c] = await three(dramaA);
  await asks(a);
  await asks(b);
  await later(a, 3_600);
  assert.equal(await says(a, "playing"), "kept");
  await asks(b);
  assert.equal((await asks(c)).status, 409, "A is back in its place");
  await rowsOf("update app.sessions set revoked_at = now() where id = $1", [a.session]);
  assert.equal((await asks(c)).status, 200);
});

test("a place is moved by its own account alone, and a call that says nothing about it is stored as before", async () => {
  const [a] = await three(dramaA);
  const z = await phoneOf(await payer(dramaA), "Z");
  await asks(a);
  assert.equal(await says(z, "left", a.session), "lost");
  const { left } = await rowOf(
    "select extract(epoch from until - now())::int as left from app.play_places where session_id = $1",
    [a.session],
  );
  assert.ok(left > 80, "the stranger's word did not end it");
  const plain = await record(api, a, [LOCKED, null]);
  assert.deepEqual([plain.accepted, plain.place, plain.reasons], [1, undefined, {}]);
  for (const [place, state] of [
    ["x", "playing"],
    [a.session, "dancing"],
  ]) {
    const odd = await record(api, a, [LOCKED, place, state]);
    assert.deepEqual([odd.status, odd.accepted, odd.reasons], [200, 1, { place: 1 }]);
    assert.equal(odd.place, undefined);
  }
  const place = { phone: a.session, state: "playing" };
  const body = { sent: Date.now(), beacons: [{}], place };
  const bad = await ask(api, "POST /api/v1/viewer/beacons", { ticket: a.ticket ?? "", body });
  const { accepted, dropped, place: held } = await read(bad);
  assert.deepEqual(
    [accepted, dropped, held],
    [0, 1, "kept"],
    "a bad record does not cost the place",
  );
});

/** A fixed row of numbers from 0 to 1. @param {number} seed */
const dice = (seed) => () => (seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647;
const STATES = ["playing", "paused", "left"];
/** Whether two phones play two minutes after five random turns of three. @param {[Phone, Phone, Phone]} phones @param {number} run */
async function randomPlay(phones, run) {
  const roll = dice(run + 1);
  const [a, b] = phones;
  let rest = 120;
  for (let step = 0; step < 5; step++) {
    const [phone = a] = phones.slice(Math.floor(roll() * 3));
    const [state = "left"] = STATES.slice(Math.floor(roll() * 3));
    const { status } = await asks(phone);
    if (status === 200 && roll() < 0.7) await says(phone, state);
    if (state === "paused") rest = 600;
    await later(phone, Math.floor(roll() * 60));
  }
  await later(a, rest);
  const last = await Promise.all([asks(a), asks(b)]);
  return last.every(({ status }) => status === 200);
}
test("200 accounts with three phones that play, pause, leave and die at random: two minutes after the last sign no account is locked out", async () => {
  const families = [];
  for (let run = 0; run < 200; run++) families.push(await three(dramaA));
  let locked = 0;
  for (let from = 0; from < 200; from += 10) {
    const some = families.slice(from, from + 10);
    const runs = await Promise.all(some.map((phones, i) => randomPlay(phones, from + i)));
    locked += runs.filter((fine) => !fine).length;
  }
  assert.equal(locked, 0);
});
