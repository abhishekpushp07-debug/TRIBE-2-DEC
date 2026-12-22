// VD-506.01: at sign-in a guest's places, history and my list join the account: nothing lost, nothing doubled.
import assert from "node:assert/strict";
import { test } from "node:test";
import { beacon, call, send } from "../../../db/test/beacon-lab.ts";
import { dramas, held, join, ruled, save, watch } from "../../../db/test/join-lab.ts";
import { admin, DAY, ms, newAccount, read, span, uuid } from "../../../db/test/drama-lab.ts";

/** @typedef {import("../../../db/test/join-lab.ts").Entry} Entry */
/** @typedef {import("../../../db/test/join-lab.ts").Holding} Holding */
/** @typedef {[from: number, until: number, episodes?: string[]]} Span */

const shelf = await dramas(14);
const gone = await dramas(2);
const drafts = await dramas(2);
const ids = (/** @type {{ id: string }[]} */ list) => list.map((drama) => drama.id);
// Past every trigger: withdrawn after its release, and never released.
await admin.query("set session_replication_role = replica");
await admin.query("update app.dramas set state = 'hidden' where id = any ($1)", [ids(gone)]);
await admin.query(
  "update app.dramas set state = 'draft', published_at = null where id = any ($1)",
  [ids(drafts)],
);
await admin.query("reset session_replication_role");

const pick = (/** @type {number} */ n) => Math.floor(Math.random() * n);
/** Up to nine of these, in any order. @template T @param {readonly T[]} all @returns {T[]} */
const some = (all) => all.toSorted(() => Math.random() - 0.5).slice(0, pick(10));
const before = () => Date.now() - 60_000 - pick(5 * DAY);
/** Phones and the server agree to the minute. @param {readonly Entry[]} list */
const byMinute = (list) => list.map(({ drama, at }) => [drama, Math.floor(at / 60_000)]);

/** What a viewer's history shows. @param {Parameters<typeof call>[1]} who @returns {Promise<Holding["places"]>} */
async function shown(who) {
  const { items } = await read(await call("GET history", who));
  return Object.fromEntries(
    items.map((/** @type {any} */ x) => [
      x.id,
      { position: x.position_ms, finished: x.finished, at: ms(x.at) },
    ]),
  );
}
const places = () =>
  Object.fromEntries(
    some(shelf).map(({ episode }) => [
      episode,
      { position: pick(90_000), finished: Math.random() < 0.3, at: before() },
    ]),
  );
/** Full minutes and a half: the way of a call to the server moves no day over the line. @param {string[]} from @returns {Entry[]} */
const saved = (from) =>
  some(from).map((drama) => ({ drama, at: Math.floor(before() / 60_000) * 60_000 + 30_000 }));

/** Now and then somebody has cleared his history, or taken an episode out of it. @param {string} viewer @returns {Promise<Span[]>} */
async function spans(viewer) {
  /** @type {[string, Span][]} */
  const made = [];
  if (Math.random() < 0.25) made.push(["clear", [0, before()]]);
  if (Math.random() < 0.25)
    made.push(["remove", [0, before(), [shelf[pick(shelf.length)]?.episode ?? ""]]]);
  for (const [kind, times] of made) await span(viewer, kind, times);
  return made.map(([, times]) => times);
}

/** What differs between two columns, as text. @param {[what: string, is: unknown, should: unknown][]} lines @returns {string[]} */
const differing = (lines) =>
  lines.flatMap(([what, is, should]) => {
    try {
      assert.deepEqual(is, should, what);
      return [];
    } catch (error) {
      return [String(error)];
    }
  });

/** One guest and one account, all of it random. Answers what differs from the rule, and how much both sides had. */
async function pair() {
  const [who, guest] = [await newAccount(), uuid()];
  await spans(guest);
  const covered = await spans(who.id);
  const [text] = await Promise.all([watch(guest, places()), watch(who.id, places(), true)]);
  await save(who.id, saved(ids([...shelf, ...gone])));
  const [theirs, own] = [await held(guest), await held(who.id)];
  const phone = saved(ids([...shelf, ...gone, ...drafts]));
  const known = phone.filter(({ drama }) => !ids(drafts).includes(drama));
  const taken = Object.entries(theirs.places).filter(
    ([episode, { at }]) =>
      !covered.some(
        ([from, until, of = [episode]]) => at >= from && at < until && of.includes(episode),
      ),
  );
  const want = ruled({ places: Object.fromEntries(taken), list: known }, own);

  const answer = await join(who, text, [...phone, { drama: uuid(), at: before() }]);
  const { list } = await held(who.id);
  const differences = differing([
    ["answer", answer, { moved: taken.length, listed: known.length, state: "joined" }],
    ["history", await shown({ who }), want.places],
    ["my list", byMinute(list), byMinute(want.list)],
    ["left with the guest", await held(guest), { places: {}, list: [] }],
  ]);
  const all = taken.length + known.length + Object.keys(own.places).length + own.list.length;
  return { differences, shared: all - Object.keys(want.places).length - want.list.length };
}

test("VD-506.01 1,000 random guests sign in: history, places and my list differ from the written rule 0 times", async () => {
  const pairs = [];
  for (let i = 0; i < 20; i++) pairs.push(...(await Promise.all(Array.from({ length: 50 }, pair))));
  const differences = pairs.flatMap((one) => one.differences);
  assert.equal(differences.length, 0, differences.slice(0, 3).join("\n"));
  const shared = pairs.reduce((sum, one) => sum + one.shared, 0);
  assert.ok(shared > 1000, `${shared} episodes and list entries were on both sides`);
});

test("VD-506.01 what the guest cleared or took out hides nothing that the account watched itself", async () => {
  const [who, guest] = [await newAccount(), uuid()];
  const [one = "", two = ""] = shelf.map((x) => x.episode);
  const place = (/** @type {number} */ ago) => ({
    position: 7000,
    finished: false,
    at: Date.now() - ago,
  });
  await watch(who.id, { [one]: place(DAY), [two]: place(DAY) }, true);
  const text = await watch(guest, { [one]: place(5000) });
  assert.equal((await call(`DELETE history/${two}`, { ticket: text })).status, 204);
  assert.equal((await call("DELETE history", { ticket: text })).status, 204);
  assert.equal((await join(who, text)).state, "joined");
  assert.deepEqual(Object.keys(await shown({ who })).toSorted(), [one, two].toSorted());
  await send(text, [beacon({ episode: one, to: 9000, at: Date.now() - 4000 })]);
  assert.equal((await shown({ who }))[one]?.position, 7000, "and it stays cleared");
});
