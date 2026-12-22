// VD-506.04 and VD-506.06: what arrives after the join, an account whose history is paused, and the next person on the phone.
import assert from "node:assert/strict";
import { test } from "node:test";
import { api, beacon, call, creator, send, ticket } from "../../../db/test/beacon-lab.ts";
import { dramas, held, join, watch } from "../../../db/test/join-lab.ts";
import { countNow, counts, days } from "../../../db/test/roll-lab.ts";
import { open, ticketFor } from "../../../db/test/viewer-lab.ts";
import {
  admin,
  HOUR,
  indiaDay,
  makeDay,
  newAccount,
  newDrama,
  read,
  span,
  uuid,
  wait,
} from "../../../db/test/drama-lab.ts";

await makeDay(await indiaDay(0));
await makeDay(await indiaDay(1));
const MINUTE = 60_000;
const shelf = await dramas(6);
const NOTHING = { places: {}, list: [] };
const place = (/** @type {number} */ ago) => ({
  position: 9000,
  finished: false,
  at: Date.now() - ago,
});
const entries = (/** @type {number[]} */ ...which) =>
  which.map((n) => ({ drama: shelf[n]?.id ?? "", at: Date.now() - n * HOUR }));
/** Where each episode stands. When it was watched is worked out anew from every call, so a repeated one moves that by its way. */
const standing = async (/** @type {string} */ viewer) =>
  Object.entries((await held(viewer)).places)
    .map(([episode, { position, finished }]) => [episode, position, finished])
    .toSorted();
/** Starts and viewers of every episode that was counted. */
const counted = async () => (await days()).map((/** @type {any} */ d) => [d.starts, d.views]);
const once = (/** @type {number} */ n) => Array(n).fill([1, 1]);

test("VD-506.04 20 records made as a guest and sent an hour after the join are 20 places of the account, and the same 20 again change nothing", async () => {
  const [who, text] = [await newAccount(), ticket()];
  const guest = open(text).viewer;
  assert.equal((await join(who, text)).state, "joined");
  await admin.query(
    "update app.watch_joins set joined_ms = joined_ms - $2::bigint where guest_id = $1",
    [guest, HOUR],
  );
  const { episodes } = await newDrama(creator.id, { released: 20 });
  const records = episodes.map((/** @type {{ id: string }} */ { id }, /** @type {number} */ i) =>
    beacon({ episode: id, to: 5000 + i, at: Date.now() - HOUR - MINUTE - i * 1000 }),
  );
  assert.equal((await read(await send(text, records))).accepted, 20);
  await countNow();
  const want = records
    .map((/** @type {any} */ record) => [record.episode, record.to, false])
    .toSorted();
  assert.deepEqual(await standing(who.id), want);
  assert.equal((await read(await call("GET history", { who }))).items.length, 20);
  assert.deepEqual(await held(guest), NOTHING);
  assert.deepEqual(await counted(), once(20));

  assert.equal((await read(await send(text, records))).accepted, 20);
  await countNow();
  assert.deepEqual(await standing(who.id), want);
  assert.deepEqual(await held(guest), NOTHING);
  assert.deepEqual(await counted(), once(20));
});

test("VD-506.04 a call that came before the join and again after it counts once, also when the account had paused its history then", async () => {
  const [who, text] = [await newAccount(), ticket()];
  const drama = await newDrama(creator.id);
  const at = Date.now() - 10_000;
  await span(who.id, "pause", [at - MINUTE, at + 5000]);
  const record = beacon({ episode: drama.episodes[0].id, at });
  const signals = [{ id: uuid(), kind: "card_tapped", drama: drama.id, at }];
  const cards = { id: uuid(), at, list: "v7", shown: [{ drama: drama.id, place: 0, cover: 2 }] };
  const say = async () => {
    assert.equal((await read(await send(text, [record], { signals, cards }))).accepted, 3);
  };
  await say();
  await countNow();
  assert.equal((await join(who, text)).state, "joined");
  await say();
  await countNow();
  assert.deepEqual(
    [await counted(), await counts("card_tapped"), await counts("shown")],
    [once(1), [["", 1, 1]], [["2", 1, 1]]],
  );
  assert.deepEqual(
    (await held(who.id)).places,
    {},
    "the pause of the account holds for his places",
  );
});

test("VD-506.06 a paused account takes 4 list entries and 0 of 10 places, stays paused, and nothing follows later", async () => {
  const who = await newAccount();
  const [mine, theirs] = [await newDrama(creator.id), await newDrama(creator.id, { released: 12 })];
  await watch(who.id, { [mine.episodes[0].id]: place(HOUR) }, true);
  const own = (await held(who.id)).places;
  await call("PUT history/paused", { who, body: { paused: true } });
  const ids = theirs.episodes.map((/** @type {{ id: string }} */ { id }) => id);
  const ten = ids.slice(0, 10).map((/** @type {string} */ id) => [id, place(2 * HOUR)]);
  const guest = uuid();
  const text = await watch(guest, Object.fromEntries(ten));
  const list = entries(0, 1, 2, 3);
  const answer = { moved: 0, listed: 4, state: "paused" };
  const same = async () => {
    const now = await held(who.id);
    assert.deepEqual(now.places, own, "0 places added");
    assert.deepEqual(
      now.list.map((x) => x.drama),
      list.map((x) => x.drama),
    );
    assert.deepEqual(await held(guest), NOTHING);
  };
  assert.deepEqual(await join(who, text, list), answer);
  await same();
  assert.equal((await ticketFor({ who })).paused, true, "pause still on");

  await send(text, [beacon({ episode: ids[10], at: Date.now() - 3 * HOUR })]);
  await same();
  await call("PUT history/paused", { who, body: { paused: false } });
  await send(text, [beacon({ episode: ids[11], at: Date.now() - 3 * HOUR })]);
  assert.deepEqual(
    await join(who, text, list),
    answer,
    "the answer is about the moment of the join",
  );
  await same();
  await countNow();
  assert.deepEqual(await counted(), once(13), "every play counts for its drama");

  const next = await newAccount();
  assert.deepEqual(await join(next, text, list), { moved: 0, listed: 0, state: "taken" });
  assert.deepEqual(await held(next.id), NOTHING, "the next person gets none of it either");
});

test("VD-506.04 the second person on a phone gets nothing of the first, and the first nothing of him", async () => {
  const [first, second] = [await newAccount(), await newAccount()];
  const [a = "", b = "", c = "", d = ""] = shelf.map((x) => x.episode);
  const { ticket: old } = await ticketFor();
  await send(old, [beacon({ episode: a }), beacon({ episode: b })]);
  await wait(5);
  assert.equal((await join(first, old, entries(0, 1))).moved, 2);
  const his = await held(first.id);
  await wait(5);

  // He signs out, and somebody else goes on. An app that forgot to ask for a new ticket still sends the old one.
  await send(old, [beacon({ episode: c })]);
  assert.deepEqual(await join(second, old, entries(0, 1, 2)), {
    moved: 0,
    listed: 0,
    state: "taken",
  });
  assert.deepEqual(await held(second.id), NOTHING);
  await join(first, old, entries(0, 1, 2));
  assert.deepEqual(
    await held(first.id),
    his,
    "nor does a repeated join bring the first one the other's plays",
  );
  assert.deepEqual(
    (await read(await call("GET history", { ticket: old }))).items.map(
      (/** @type {any} */ x) => x.id,
    ),
    [c],
  );

  const { ticket: fresh } = await ticketFor({ ticket: old });
  assert.notEqual(open(fresh).viewer, open(old).viewer, "the phone goes on as a new guest");
  await send(fresh, [beacon({ episode: d })]);
  await wait(5);
  assert.deepEqual(await join(second, fresh, entries(4)), { moved: 1, listed: 1, state: "joined" });
  const theirs = await held(second.id);
  assert.deepEqual([Object.keys(theirs.places), theirs.list.length], [[d], 1]);
  assert.deepEqual(await held(first.id), his);
  assert.equal(api.proc.exitCode, null);
});
