// VD-816, VD-520: the server's half of an alert on its way: one address for each phone, an id that changes with the person, and
// a message that says for whom it is, until when it is news and that it may wake the phone.
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { after, before, beforeEach, test } from "node:test";
import { TestSender } from "../../apps/worker/dist/src/testing/push-sender.js";
import { india, Phones } from "./social-phones.ts";
import { word } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Person} Person */
/** @type {Phones} */
let p;
/** @type {import("./social-world.ts").World} */
let w;
let sender = new TestSender();

before(async () => {
  p = await Phones.open("socaddress");
  w = p.w;
});
after(async () => {
  await w.close();
});
beforeEach(async () => {
  sender = new TestSender();
  await w.admin.query("delete from app.devices");
});

/** Somebody signs in on a phone that keeps its own secret. @param {Buffer} phone */
async function signIn(phone) {
  const who = await w.person();
  await w.admin.query("update app.sessions set device_hash = $2 where id = $1", [
    who.session,
    phone,
  ]);
  return who;
}
/** The app gives the server an address; its answer is lost, so it sends the same again. @param {Person} who @param {string} token */
async function keep(who, token) {
  const body = { token, zone: "Asia/Kolkata" };
  const [lost, answer] = [
    await w.call("PUT /api/v1/me/devices", who, body),
    await w.call("PUT /api/v1/me/devices", who, body),
  ];
  assert.deepEqual([lost.status, answer.status], [200, 200], answer.text);
  assert.deepEqual(answer.body, lost.body, "sent twice, one phone");
  return word(answer.body, "id");
}
const address = () => `test-address-${randomUUID()}`;
/** The addresses the server holds of a phone, as hashes. @param {Buffer} phone */
async function held(phone) {
  /** @type {import("pg").QueryResult<{ hash: Buffer }>} */
  const { rows } = await w.admin.query(
    "select d.token_hash as hash from app.devices d join app.sessions s on s.id = d.session_id where s.device_hash = $1",
    [phone],
  );
  return rows.map((row) => row.hash.toString("hex"));
}
const hash = (/** @type {string} */ token) => createHash("sha256").update(token).digest("hex");

test("VD-816.02 five changes, each sent twice: the server holds one address of the phone, the newest", async () => {
  const phone = randomBytes(32);
  const [first, second] = [await signIn(phone), await signIn(phone)];
  let newest = address();
  await keep(first, newest);
  assert.deepEqual(await held(phone), [hash(newest)]);
  /** @type {[string, Person][]} */
  const changes = [
    ["the supplier renews it", first],
    ["the app was updated", first],
    ["the first person signed out without a network and the second signs in", second],
    ["the second signs out and the first signs in again", first],
  ];
  for (const [change, who] of changes) {
    newest = address();
    await keep(who, newest);
    assert.deepEqual(await held(phone), [hash(newest)], change);
  }
  const restored = randomBytes(32);
  const again = await signIn(restored);
  newest = address();
  await keep(again, newest);
  assert.deepEqual(await held(restored), [hash(newest)], "a restored phone is a new phone");
  assert.equal(await w.count("select count(*) n from app.devices"), 2, "and nothing else is held");
});

test("VD-816.03 the same address in other hands is another phone to the server, and the message says for which it is", async () => {
  const { id } = await p.story();
  const phone = randomBytes(32);
  const [first, second] = [await signIn(phone), await signIn(phone)];
  await w.call(`PUT /api/v1/me/dramas/${id}/follow`, first);
  const token = address();
  await p.says(first, "messages", true);
  const earlier = await keep(first, token);
  await p.release(id, india(12, "12:00"));
  await p.run(sender.send, india(12, "12:00"));
  const [message] = sender.sent;
  assert.ok(message);
  assert.partialDeepStrictEqual(message, {
    device: earlier,
    data: { to: earlier, tag: message.tag },
  });
  const now = await keep(second, token);
  assert.notEqual(now, earlier, "the phone can tell his alert from hers");
  assert.equal(await w.count("select count(*) n from app.devices where id = $1", [earlier]), 0);
});

test("VD-520.16 an alert for a new episode may wake the phone and is no news four hours after it was sent", async () => {
  const { id } = await p.story();
  await p.fan([id]);
  const episode = await p.release(id, india(13, "18:00"));
  await p.run(sender.send, india(13, "18:00"));
  assert.partialDeepStrictEqual(sender.sent, [
    {
      tag: `release:${episode}`,
      urgent: true,
      data: { kind: "episode", episode_id: episode, until: india(13, "22:00").toISOString() },
    },
  ]);
});
