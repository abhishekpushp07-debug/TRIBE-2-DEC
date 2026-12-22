// VD-311.08 and VD-311.10: what a ticket still opens after its person has signed out, and whose the guest's history is.
import assert from "node:assert/strict";
import { test } from "node:test";
import { beacon, creator, drama, ep, send } from "../../../db/test/beacon-lab.ts";
import {
  ask,
  boot,
  HOUR,
  newDrama,
  read,
  refusal,
  rowsOf,
  user,
  uuid,
  wait,
} from "../../../db/test/drama-lab.ts";
import { countNow, days } from "../../../db/test/roll-lab.ts";
import { ahead, upTo } from "../../../db/test/ticket-lab.ts";
import { member } from "../dist/test/harness.js";

// Every process of a deploy reads the access tokens of the others.
const KEYS = { ACCESS_TOKEN_KEYS: "a-key-of-the-tests-for-access-tokens-00" };
const api = await boot(KEYS);
/** One more phone of the account with this name. */
const phone = async (name = uuid()) => {
  const { accountId: id, token } = await member(user, name);
  return { id, token };
};
/** @typedef {{ id: string, token: string }} Who */
/** @type {(more?: any, at?: typeof api) => Promise<any>} */
const mint = async (more = {}, at = api) => read(await ask(at, "POST /api/v1/viewer/ticket", more));
const signOut = async (/** @type {Who} */ who) => {
  const headers = { "idempotency-key": uuid() };
  assert.equal((await ask(api, "POST /api/v1/me/session/end", { who, headers })).status, 200);
};
const HISTORY = "GET /api/v1/viewer/history";
const PLACES = `GET /api/v1/viewer/progress?drama=${String(drama.id)}`;
/** The dramas in the history that a call shows. @type {(more: any) => Promise<string[]>} */
const dramas = async (more) => {
  const { items } = await read(await ask(api, HISTORY, more));
  return items.map((/** @type {any} */ item) => item.drama).sort();
};
const watched = (/** @type {string} */ ticket, more = {}) =>
  send(ticket, [beacon({ episode: ep(1), ...more })], { at: api });

/** Every way to use the ticket of a session that has ended. @param {typeof api} at @param {string} ticket @param {Who[]} bearers */
async function refusedBy(at, ticket, bearers) {
  for (const more of [{ ticket }, ...bearers.map((who) => ({ who, ticket }))])
    for (const door of [HISTORY, PLACES]) assert.equal((await ask(at, door, more)).status, 401);
  for (const who of bearers) {
    const next = await ask(at, "POST /api/v1/viewer/ticket", { who, ticket });
    assert.deepEqual(await refusal(next), [401, "SESSION_EXPIRED"]);
  }
  assert.equal((await mint({ ticket }, at)).kind, "guest", "the phone goes on as somebody new");
}

test("VD-311.08 the ticket of an ended session reads no place and no history within 60 s and for the 24 hours it has", async () => {
  const who = await phone();
  const { accessToken } = await read(await ask(api, "POST /api/v1/auth/refresh", { who }));
  const signed = { ...who, token: accessToken };
  const { ticket } = await mint({ who });
  await watched(ticket);
  for (const one of [who, signed])
    assert.deepEqual(await dramas({ who: one, ticket }), [drama.id], "both open it before");
  await signOut(who);
  const ended = Date.now();
  while ((await ask(api, HISTORY, { who: signed, ticket })).status !== 401) {
    assert.ok(Date.now() - ended < 60_000);
    await wait(100);
  }
  await refusedBy(api, ticket, [who, signed]);
  for (const hour of [1, 6, 12, 18, 23.9, 24.1]) {
    const later = await boot({ ...KEYS, ...ahead(hour * HOUR) });
    await refusedBy(later, ticket, [who, signed]);
    await later.stop();
  }
});

test("VD-311.08 what was watched before the session ended is kept once, however often the phone sends it", async () => {
  const name = uuid();
  const [who, other] = [await phone(name), await phone(name)];
  const { ticket } = await mint({ who });
  await watched(ticket);
  const late = { id: uuid(), episode: ep(2), at: Date.now(), play: 7, to: 7_000 };
  await wait(5);
  await signOut(who);
  for (let i = 0; i < 3; i++) {
    const told = await watched(ticket, late);
    assert.deepEqual([told.status, (await read(told)).accepted], [200, 1]);
  }
  await countNow();
  const counted = (await days()).map((/** @type {any} */ d) => [d.episode_id, d.starts, d.views]);
  assert.deepEqual(
    counted.sort(),
    [
      [ep(1), 1, 1],
      [ep(2), 1, 1],
    ].sort(),
  );
  const { episodes } = await read(await ask(api, PLACES, { who: other }));
  const places = episodes.map((/** @type {any} */ e) => [e.number, e.position_ms]);
  const both = [
    [1, 5_000],
    [2, 7_000],
  ];
  assert.deepEqual(places, both, "the account's other phone shows them");
});

/** Twelve dramas that a guest has watched, and the guest's ticket. */
async function guest() {
  const seen = [];
  for (let i = 0; i < 12; i++) seen.push(await newDrama(creator.id, { released: 6 }));
  const { ticket } = await mint();
  const said = seen.map((one) => beacon({ episode: one.episodes[0].id }));
  assert.equal((await read(await send(ticket, said, { at: api }))).accepted, 12);
  return { ticket, twelve: seen.map((one) => String(one.id)).sort() };
}

test("VD-311.10 the first person to sign in gets the guest's 12 dramas, the second sees nothing of them; the same call five times ends the same", async () => {
  const { ticket, twelve } = await guest();
  assert.deepEqual(await dramas({ ticket }), twelve);
  const name = uuid();
  const [a, b] = [await phone(name), await phone()];
  const join = async (/** @type {Who} */ who) =>
    read(await ask(api, "POST /api/v1/viewer/merge", { who, ticket }));
  const answers = await Promise.all(upTo(5).map(() => join(a)));
  assert.ok(answers.every((one) => one.state === "joined"));
  const moved = answers.map((one) => Number(one.moved)).sort((x, y) => x - y);
  assert.deepEqual(moved, [0, 0, 0, 0, 12]);
  const all = "select * from app.watch_state where viewer_id = any ($1) order by episode_id";
  const rows = () => rowsOf(all, [[a.id, b.id]]);
  const before = await rows();
  assert.equal(before.length, 12);
  assert.deepEqual(await dramas({ who: a }), twelve);
  await signOut(a);

  for (let i = 0; i < 5; i++) {
    assert.deepEqual(await join(b), { moved: 0, state: "taken" });
    assert.deepEqual(await dramas({ who: b, ticket }), []);
  }
  assert.deepEqual(await dramas({ ticket }), [], "the guest has nothing left");
  assert.deepEqual(await rows(), before);
  assert.deepEqual(await dramas({ who: await phone(name) }), twelve, "A signs in again");
});
