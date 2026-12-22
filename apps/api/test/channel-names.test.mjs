// VD-714.02 to VD-714.04: a name that copies a protected one waits for a person, and nobody is told which one it copies.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import { copied, honest } from "../../../db/test/name-lists.ts";
import { served } from "../../../db/test/safety-api.ts";
import { rowsOf } from "../../../db/test/safety-kit.ts";

const { db, call, close } = await served("names");
after(close);

/** @typedef {import("../../../db/test/safety-kit.ts").Person} Person */
const MINE = "/me/channel";
const HANDLE = () => `c${randomUUID().replaceAll("-", "").slice(0, 14)}`;
const HOUR = 3_600_000;
const [senior, first, second] = await Promise.all([
  db.staff("senior"),
  db.staff("reviewer"),
  db.staff("reviewer"),
]);
/** @param {string} name @param {Person} [who] */
const protect = (name, who = senior) =>
  call("POST /staff/names", { name, reason: "well_known" }, who);
/** A new channel of a new person. @param {string} name @param {string} [handle] */
async function channel(name, handle = HANDLE()) {
  const owner = await db.person();
  const { status, body } = await call(`POST ${MINE}`, { handle, name }, owner);
  return { owner, handle, status, body };
}
/** @param {Person} owner @param {string} name */
async function rename(owner, name) {
  const now = await call(`GET ${MINE}`, null, owner);
  return call(`PATCH ${MINE}`, { name }, { ...owner, match: Number(now.body.revision) });
}
/** @param {string} handle */
const page = (handle) => call(`GET /public/channels/${handle}`);
/** The staff's line of one channel. @param {string} handle */
const waiting = async (handle, who = first) =>
  rowsOf((await call("GET /staff/names", null, who)).body.items).find((n) => n.handle === handle);
/** @param {unknown} id @param {boolean} allow @param {Person} who */
const decide = (id, allow, who) => {
  const reason = allow ? "honest_name" : "copies_another";
  return call(`POST /staff/names/${String(id)}/decide`, { allow, reason }, who);
};

test("VD-714.02 of 200 copies of 20 protected names at least 190 are held, of 200 honest names at most 4", async (t) => {
  for (const { name } of copied) assert.equal((await protect(name)).status, 201, name);
  const { owner } = await channel("Start");
  const sql =
    "update app.channels set name = $2 where owner_id = $1 returning name <> $2 as held, name";
  /** The names of a list that did not go in. @param {readonly string[]} names */
  const held = async (names) => {
    const out = [];
    for (const name of names)
      if ((await db.as(owner.id, sql, [owner.id, name]))[0]?.held === true) out.push(name);
    return out;
  };
  const copies = copied.flatMap((line) => line.copies);
  assert.deepEqual([copies.length, honest.length], [200, 200]);
  const caught = await held(copies);
  const wrong = await held(honest);
  t.diagnostic(`${caught.length} of 200 copies held, ${wrong.length} of 200 honest names`);
  t.diagnostic(`passed: ${copies.filter((name) => !caught.includes(name)).join(" | ")}`);
  assert.ok(caught.length >= 190, `only ${caught.length} held`);
  assert.ok(wrong.length <= 4, wrong.join(" | "));
});

test("VD-714.02 a name that staff protect with a reason holds at once, for a new channel, a rename and a handle", async () => {
  const [name, copy] = ["Neelkanth Rangshala", "नीलकंठ रंगशाला"];
  assert.equal((await channel(name)).body.name, name, "nobody protected it yet");
  for (const body of [{ name }, { name, reason: "" }, { name, reason: "because" }])
    assert.equal((await call("POST /staff/names", body, senior)).status, 400);
  assert.equal((await protect(name, first)).status, 403);
  assert.equal((await protect(name, await db.person())).status, 404, "no page for the app");
  const made = await protect(name);
  assert.equal(made.status, 201);
  const lines = "select act, reason, staff_id as who from app.staff_log where subject = $1";
  assert.deepEqual(await db.admin(lines, [made.body.id]), [
    { act: "name.protect", reason: "well_known", who: senior.id },
  ]);
  const { owner, status, body } = await channel(copy);
  assert.deepEqual(
    [status, body.name],
    [201, "Channel"],
    "a new channel has a plain name until then",
  );
  assert.equal((await rename(owner, "Honest Rangshala")).status, 200);
  assert.equal((await rename(owner, copy)).status, 202);
  const taken = await channel("Fine", "neel_kanth_rangshala1");
  assert.deepEqual([taken.status, taken.body.code], [409, "HANDLE_TAKEN"]);
});

test("VD-714.02 a rename and a protection at the same moment never miss each other", async () => {
  let held = 0;
  for (const letter of "abcdefghijklmnoprstuvwxyz") {
    const word = `Baadal${letter}ganga Rangbhoomi`;
    const { owner, handle } = await channel("Start");
    const [made, answer] = await Promise.all([protect(word), rename(owner, `${word} Official`)]);
    assert.equal(made.status, 201);
    const line = await waiting(handle);
    assert.equal(line?.live, answer.status === 200, `${word}: ${answer.status}`);
    held += Number(answer.status === 202);
  }
  assert.ok(held <= 25, `${held} of 25 waited before anyone saw them`);
});

const SIGNS = "✓ ✔ ✔️ ☑ ☑️ ✅ 🗸 🗹 ⍻ √ 🔵 🔷 🔹 💠 🏅 🎖️ 🥇 📛 🔰 🛡️ ✪ ⓥ ʾ✓ 𝐕✓ ✓✓";
const PLAIN = `मेरा चैनल|सितारे ⭐|राधा & श्याम|Priya's Kitchen|A+ Drama|Dil ❤️|Rang (Natak)|#Kahani|Meera – Songs|Chai @ 5|ग़ज़ल|নাটক!|கதை?|50% Off Drama|Naya "Ghar"
Sun ☀️|Music ♪|Om ॐ|रंग।मंच|C'est La Vie|Fire 🔥|Star ★ Girl|100 Days|Tara · Films|Me/You|Ek, Do, Teen|Ring 🔔|Rose 🌹|Blue Sky|ਤੁਹਾਡਾ ਚੈਨਲ`;
test("VD-714.03 fifty names with ticks and badge signs are refused, fifty with ordinary signs and Indian letters pass", async () => {
  const badges = SIGNS.split(" ").flatMap((sign) => [`Meera Films ${sign}`, `${sign}रंगमंच`]);
  const plain = PLAIN.split(/[|\n]/u).flatMap((name, n) => (n < 20 ? [name, `${name} 2`] : [name]));
  assert.deepEqual([badges.length, plain.length], [50, 50]);
  const { owner } = await channel("Start");
  for (const name of badges) {
    const { status, body } = await rename(owner, name);
    assert.deepEqual([status, rowsOf(body.issues)[0]?.path], [400, "name"], name);
    const sql = "update app.channels set name = $2 where owner_id = $1";
    await assert.rejects(db.as(owner.id, sql, [owner.id, name]), /channels_signs/, name);
  }
  assert.equal((await channel("Meera ✅")).status, 400);
  assert.equal((await channel("Meera", "meera✓")).status, 400);
  for (const name of plain) {
    const { status, body } = await rename(owner, name);
    assert.deepEqual([status, body.name], [200, name]);
  }
});

test("VD-714.04 a held name keeps the old one public, says waiting and until when, and names nobody; allowed, it is out", async () => {
  assert.equal((await protect("Kesariya Balam Talkies")).status, 201);
  const { owner, handle } = await channel("Purana Naam");
  const wish = "केसरिया बालम टॉकीज़";
  const answer = await rename(owner, wish);
  assert.deepEqual([answer.status, answer.body.name], [202, "Purana Naam"]);
  const { due_at: due, ...told } = Object(answer.body.waiting);
  assert.deepEqual(told, { name: wish, state: "waiting", appeal: `/api/v1${MINE}/name/appeal` });
  const left = Date.parse(due) - Date.now();
  assert.ok(left > 23 * HOUR && left <= 24 * HOUR, String(due));
  const mine = await call(`GET ${MINE}`, null, owner);
  for (const seen of [answer, mine, await page(handle)])
    assert.doesNotMatch(JSON.stringify(seen.body), /Kesariya|Balam|protected|like/iu);
  assert.equal((await page(handle)).body.name, "Purana Naam");
  const { id, name, shown, like } = Object(await waiting(handle));
  assert.deepEqual([name, shown, like], [wish, "Purana Naam", "Kesariya Balam Talkies"]);
  assert.equal((await decide(id, true, owner)).status, 404, "a session of the app");
  assert.equal((await decide(id, true, first)).status, 200);
  const start = Date.now();
  while ((await page(handle)).body.name !== wish) {
    assert.ok(Date.now() - start < 60_000, "out within 60 s");
    await pause(200);
  }
  assert.equal((await call(`GET ${MINE}`, null, owner)).body.waiting, null);
  assert.equal((await rename(owner, "Doosra Naam")).status, 200);
  assert.equal((await rename(owner, wish)).status, 200, "a person allowed it to this channel");
});

test("VD-714.04 a refused name stays off, can be appealed once and goes to another person", async () => {
  assert.equal((await protect("Morpankh Natak Ghar")).status, 201);
  const { owner, handle } = await channel("Mera Naam");
  assert.equal((await rename(owner, "Morpankh Natak Ghar Official")).status, 202);
  const appeal = `POST ${MINE}/name/appeal`;
  const words = { text: "marker-our-group-has-this-name" };
  for (const [who, status] of /** @type {const} */ ([
    [undefined, 401],
    [await db.person(), 404],
  ]))
    assert.equal((await call(appeal, words, who)).status, status);
  const { id } = Object(await waiting(handle));
  assert.equal((await decide(id, false, first)).status, 200);
  assert.equal(Object((await call(`GET ${MINE}`, null, owner)).body.waiting).state, "refused");
  assert.equal((await rename(owner, "Morpankh Natak Ghar Official")).status, 409);
  assert.equal(await waiting(handle), undefined);
  assert.equal((await call(appeal, { text: "" }, owner)).status, 400);
  assert.equal((await call(appeal, words, owner)).status, 200);
  assert.equal(await waiting(handle), undefined, "not on the list of the one who refused it");
  assert.equal((await waiting(handle, second))?.words, words.text);
  assert.equal((await decide(id, true, first)).status, 403);
  assert.equal((await decide(id, false, second)).status, 200);
  assert.equal((await call(appeal, words, owner)).status, 409);
  assert.equal((await page(handle)).body.name, "Mera Naam");
  const log =
    "select staff_id as who, reason from app.staff_log where act = 'name.decide' and subject = $1 order by at";
  const reason = "copies_another";
  assert.deepEqual(await db.admin(log, [id]), [
    { who: first.id, reason },
    { who: second.id, reason },
  ]);
});
