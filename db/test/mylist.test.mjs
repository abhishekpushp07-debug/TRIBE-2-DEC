// VD-512: My List. What two phones tap settles to the last tap, every order is the one a model says, one call takes out what
// is finished, and Undo brings it back to its old places.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { sweepSocial } from "../../apps/worker/dist/src/social/sweep.js";
import {
  LIST,
  closed,
  dramas,
  ids,
  order,
  phone,
  random,
  release,
  save,
  shelf,
  watched,
  whole,
} from "./lists-kit.ts";
import { at, items, World } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Person} Person */
/** @type {World} */
let w;
/** @type {Person} */
let creator;

before(async () => {
  w = await World.open("mylist", "app.playlists");
  creator = await w.person();
});
after(() => w.close());

const coin = () => Math.random() < 0.5;
/** Five runs of up to nine taps from both phones of a person, each ended by one last tap. Answers who has the drama at the end.
 * @param {string} drama @param {Person[]} phones */
async function fiveRuns(drama, phones) {
  const tap = (/** @type {boolean} */ on, /** @type {number} */ n) =>
    w.call(`${on ? "PUT" : "DELETE"} /api/v1/me/dramas/${drama}/save`, phones[n % 2]);
  let last = false;
  for (let run = 0; run < 5; run += 1) {
    await Promise.all(Array.from({ length: random(10) }, (_, n) => tap(coin(), n)));
    last = coin();
    assert.equal((await tap(last, run)).status, 200);
    for (const who of phones) assert.deepEqual(await order(w, who), last ? [drama] : []);
  }
  return last ? [phones[0]?.id] : [];
}

test("VD-512.01 200 runs of taps from two phones: one row or none for a person and a drama, equal to the last tap", async () => {
  const [drama = ""] = ids(await shelf(w, creator, [1, 1]));
  /** @type {Person[][]} */
  const people = [];
  while (people.length < 40) {
    const me = await w.person();
    people.push([me, await phone(w, me)]);
  }
  const holders = [];
  for (let first = 0; first < 40; first += 8) {
    const eight = people.slice(first, first + 8).map((phones) => fiveRuns(drama, phones));
    holders.push(...(await Promise.all(eight)).flat());
  }
  const rows = await w.admin.query("select account_id from app.marks where target_id = $1", [
    drama,
  ]);
  assert.deepEqual(rows.rows.map((row) => row.account_id).toSorted(), holders.toSorted());
  const me = await w.person();
  assert.equal((await w.call(`PUT /api/v1/me/dramas/${randomUUID()}/save`, me)).status, 404);
  await closed(w, me, [`PUT /api/v1/me/dramas/${drama}/save`]);
  await closed(w, me, [`DELETE /api/v1/me/dramas/${drama}/save`]);
});

test("VD-512.02 300 dramas in three orders and after 100 moves: each order is the model's, from every process", async (t) => {
  const me = await w.person();
  const shows = await shelf(w, creator, [300, 2]);
  const added = ids(shows).toReversed();
  await save(w, me, ids(shows));
  // 120 of them were watched, one after the other in an order of its own; the first episode last.
  const seen = Array.from({ length: 120 }, (_, n) => shows[(n * 77) % 300] ?? assert.fail());
  const start = Date.now() - 86_400_000;
  const places = seen.flatMap(({ episodes: [one = "", two = ""] }, n) => [
    { episode: one, finished: true, seq: start + n * 1000 },
    { episode: two, finished: false, seq: start + n * 1000 - 500 },
  ]);
  await watched(w, me, places);
  const latest = ids(seen).toReversed();
  const rest = new Set(latest);
  const own = [...added];
  for (let n = 0; n < 100; n += 1) {
    const [moved = ""] = own.splice(random(own.length), 1);
    const behind = n % 10 === 0 ? null : (own[random(own.length)] ?? null);
    own.splice(behind === null ? 0 : own.indexOf(behind) + 1, 0, moved);
    const done = await w.call(`PUT ${LIST}/${moved}/place`, me, { after: behind });
    assert.equal(done.status, 200);
  }
  const twin = await w.twin();
  t.after(() => twin.stop());
  for (const site of ["", twin.url]) {
    const sorted = async (/** @type {string} */ query) =>
      dramas((await whole(w, me, `${site}${LIST}${query}`)).cards);
    assert.deepEqual(await sorted(""), own);
    assert.deepEqual(await sorted("?sort=own"), own);
    assert.deepEqual(await sorted("?sort=added"), added);
    assert.deepEqual(await sorted("?sort=watched"), [
      ...latest,
      ...added.filter((drama) => !rest.has(drama)),
    ]);
  }
});

test("VD-512.02 another person's list is his own; a wrong order and a made-up page key are refused", async () => {
  const [me, other] = [await w.person(), await w.person()];
  const mine = ids(await shelf(w, creator, [2, 1]));
  await save(w, me, mine);
  assert.deepEqual(await order(w, other), []);
  const [one = ""] = mine;
  assert.equal((await w.call(`PUT ${LIST}/${one}/place`, other, { after: null })).status, 404);
  for (const query of [
    "sort=new",
    "after=x",
    "sort=added&after=7",
    `after=99999999999999999999_${one}`,
  ]) {
    const refused = await w.call(`GET ${LIST}?${query}`, me);
    assert.deepEqual([refused.status, at(refused.body, "code")], [400, "VALIDATION_FAILED"], query);
  }
  await closed(w, me, [`GET ${LIST}?sort=watched`]);
  await closed(w, me, [`PUT ${LIST}/${one}/place`, { after: null }]);
});

/** Seen to the end: every episode of the shows whose number divides by five; of the next ones only the first. @param {import("./lists-kit.ts").Show[]} shows */
const finishing = (shows) =>
  shows.flatMap(({ episodes }, n) =>
    episodes
      .slice(0, [episodes.length, 1, 0, 0, 0][n % 5])
      .map((episode) => ({ episode, finished: true, seq: Date.now() - 60_000 + n })),
  );

test("VD-512.04 60 finished dramas of 300 leave in one call, and Undo brings the 60 back to their old places", async () => {
  const [me, other] = [await w.person(), await w.person()];
  const second = await phone(w, me);
  const shows = await shelf(w, creator, [300, 3]);
  const done = new Set(ids(shows.filter((_, n) => n % 5 === 0)));
  assert.equal(done.size, 60);
  await save(w, me, ids(shows));
  await save(w, other, ids(shows.slice(0, 6)));
  for (const who of [me, other]) await watched(w, who, finishing(shows));
  const before = await whole(w, me, LIST);
  const byDate = await order(w, me, "?sort=added");
  const clear = () => w.call(`POST ${LIST}/clear`, second, { what: "finished" });
  const first = await clear();
  assert.deepEqual([first.status, first.body], [200, { undo: 60 }]);
  const left = await order(w, me);
  assert.equal(left.length, 240);
  assert.deepEqual(
    left,
    dramas(before.cards).filter((drama) => !done.has(drama)),
  );
  assert.deepEqual(
    (await clear()).body,
    { undo: 60 },
    "a repeated send takes the Undo from nobody",
  );
  const back = await w.call(`POST ${LIST}/undo`, me);
  assert.deepEqual([back.status, back.body], [200, { back: 60 }]);
  assert.deepEqual((await whole(w, second, LIST)).cards, before.cards);
  assert.deepEqual(await order(w, me, "?sort=added"), byDate);
  assert.deepEqual((await w.call(`POST ${LIST}/undo`, me)).body, { back: 0 });
  assert.equal((await order(w, other)).length, 6, "nobody else's list has changed");
  assert.equal((await w.call(`POST ${LIST}/clear`, me, { what: "all" })).status, 400);
  await closed(w, second, [`POST ${LIST}/clear`, { what: "finished" }]);
  await closed(w, me, [`POST ${LIST}/undo`]);
});

test("VD-512.04 Undo finds the old places after moves that number the list anew; after its time nothing comes back, and the sweep takes the rest", async () => {
  const me = await w.person();
  const shows = await shelf(w, creator, [15, 2]);
  const [late = ""] = ids(await shelf(w, creator, [1, 1]));
  await save(w, me, ids(shows));
  await watched(w, me, finishing(shows));
  // The three that are out keep their places in the model: whoever moves meanwhile goes before or behind them.
  const model = ids(shows).toReversed();
  const clear = async () => (await w.call(`POST ${LIST}/clear`, me, { what: "finished" })).body;
  assert.deepEqual(await clear(), { undo: 3 });
  const [top = "", ...others] = await order(w, me);
  for (let n = 0; n < 80; n += 1) {
    const moved = others[n % others.length] ?? "";
    model.splice(model.indexOf(moved), 1);
    model.splice(model.indexOf(top) + 1, 0, moved);
    await w.call(`PUT ${LIST}/${moved}/place`, me, { after: top });
  }
  await save(w, me, [late]);
  assert.deepEqual((await w.call(`POST ${LIST}/undo`, me)).body, { back: 3 });
  assert.deepEqual(await order(w, me), [late, ...model]);
  const places = "select count(distinct position) n from app.marks where account_id = $1";
  assert.equal(await w.count(places, [me.id]), 16);

  assert.deepEqual(await clear(), { undo: 3 });
  const old = (/** @type {string} */ age) =>
    w.admin.query(
      "update app.marks set cleared_at = now() - $2::interval where account_id = $1 and kind = 'cleared'",
      [me.id, age],
    );
  await old("31 seconds");
  assert.deepEqual((await w.call(`POST ${LIST}/undo`, me)).body, { back: 0 });
  const kept = "select count(*) n from app.marks where account_id = $1 and kind = 'cleared'";
  await sweepSocial(w.work);
  assert.equal(await w.count(kept, [me.id]), 3);
  await old("61 minutes");
  await sweepSocial(w.work);
  assert.equal(await w.count(kept, [me.id]), 0);
  assert.equal((await order(w, me)).length, 13);
});

/** The dramas with a New mark, as one phone reads them. @param {Person} who */
const marked = async (who) => {
  const { cards } = await whole(w, who, LIST);
  return dramas(cards.filter((card) => at(card, "new") === true)).toSorted();
};
/** @param {Person} who */
const entries = async (who) => items((await w.call("GET /api/v1/me/alerts", who)).body);

test("VD-512.06 3 new episodes in 5 of 20 listed dramas: 5 marks and 5 entries, and opening a drama clears its mark on both phones", async () => {
  const [me, other] = [await w.person(), await w.person()];
  const second = await phone(w, me);
  const all = ids(await shelf(w, creator, [20, 5]));
  for (const who of [me, other]) await save(w, who, all);
  assert.deepEqual([await marked(me), await entries(me)], [[], []], "what was out is no news");
  const five = all.filter((_, n) => n % 4 === 0);
  await release(w, five, 3);
  assert.deepEqual(await marked(me), five);
  const told = await entries(me);
  assert.deepEqual(told.map((entry) => at(entry, "drama_id")).toSorted(), five);
  assert.partialDeepStrictEqual(told, Array(5).fill({ count: 3, first: 6, last: 8, new: true }));

  const [one = "", ...rest] = five;
  assert.equal((await w.call(`PUT ${LIST}/${one}/opened`, second)).status, 200);
  for (const who of [me, second]) assert.deepEqual(await marked(who), rest);
  assert.deepEqual(await marked(other), five, "his own phones alone");
  await release(w, [one], 1);
  assert.deepEqual(await marked(me), five, "the next episode is news again");
  assert.equal((await w.call(`PUT ${LIST}/${randomUUID()}/opened`, me)).status, 404);
  await closed(w, second, [`PUT ${LIST}/${one}/opened`]);
});

test("VD-512.06 a drama that is listed and followed is told once, and its own bell decides", async () => {
  const me = await w.person();
  const made = await w.drama(creator, 5);
  await save(w, me, [made.id]);
  await w.call(`PUT /api/v1/me/channels/${made.channel}/follow`, me);
  await release(w, [made.id], 1);
  assert.equal((await entries(me)).length, 1, "listed, and its channel followed");
  await w.call(`PUT /api/v1/me/channels/${made.channel}/follow`, me, { alerts: "none" });
  assert.equal((await entries(me)).length, 1, "a quiet channel does not silence My List");
  await w.call(`PUT /api/v1/me/dramas/${made.id}/follow`, me, { alerts: "none" });
  assert.equal((await entries(me)).length, 0, "the drama's own bell does");
  assert.deepEqual(await marked(me), [made.id]);
});
