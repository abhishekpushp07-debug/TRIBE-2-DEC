// VD-603.05 (plan 08): one tap takes the last bulk edit back for ten minutes, except what was changed since.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { creator, draft, key, openApi, released, slots } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("undo", startApi);
after(close);
// The tests' own pass for words that no check has read (9006) would hide a save that does not ask.
await s.seed("drop trigger declare_texts on app.episodes");

/** @typedef {import("../../../db/test/drama.ts").Account} Account */
/** A drama with a hundred episodes, and what one save of all of them left behind. */
async function edited() {
  const { account: as } = await creator(s, call);
  const { id } = await draft(call, as);
  await slots(call, as, [id, 100]);
  const before = await words(id);
  const { edit, saved } = await bulk(id, as, "Raat");
  return { as, id, before, edit, saved };
}
/** One bulk save of every episode. @param {string} id @param {Account} as @param {string} word */
async function bulk(id, as, word) {
  const { episodes } = (await call(`GET /api/v1/dramas/${id}/episodes`, { as })).body;
  const rows = episodes.map((e) => ({
    id: e.id,
    revision: e.revision,
    title: `${word} ${e.number}`,
    season: 2,
    synopsis: word,
    language: "ta",
  }));
  const body = { episodes: rows };
  const saved = await call(`POST /api/v1/dramas/${id}/episodes/save`, { as, key: key(), body });
  assert.equal(saved.status, 200, saved.text);
  return { edit: saved.body.undo?.id ?? "", saved: saved.body.episodes };
}
/** What a bulk save can change of each episode. @param {string} id */
const words = async (id) =>
  (
    await s.seed(
      "select concat_ws('|', number, title, season, synopsis, language) as word from app.episodes where drama_id = $1 order by number",
      [id],
    )
  ).map(({ word }) => word);
/** @param {string} id */
const revisions = async (id) =>
  (
    await s.seed("select revision::int as n from app.episodes where drama_id = $1 order by id", [
      id,
    ])
  ).map(({ n }) => n);
/** @param {string} edit @param {Account} [as] */
const undo = (edit, as, once = key()) =>
  call(`POST /api/v1/me/studio/edits/${edit}/undo`, { as, key: once });

test("VD-603.05 edit 100, change 3 on another phone, undo: 97 return and 3 are named; a second undo changes nothing", async () => {
  const { as, id, before, edit, saved } = await edited();
  for (const number of [3, 41, 100]) {
    const { id: episode, revision: match } = saved[number - 1] ?? { id: "", revision: 0 };
    const body = { title: `Phone ${number}` };
    const phone = await call(`PATCH /api/v1/dramas/${id}/episodes/${episode}`, { as, match, body });
    assert.equal(phone.status, 200, phone.text);
  }
  // The three keep their words; the season they were given goes back with that of their neighbours.
  const changed = (await words(id)).map((row) => row.replace("|2|", "|1|"));
  // Two taps at once, and a third with the key of the first.
  const once = key();
  const [first, second] = await Promise.all([undo(edit, as, once), undo(edit, as)]);
  assert.equal(first.status, 200, first.text);
  assert.equal(first.body.returned, 97);
  assert.deepEqual(
    first.body.changed.map(({ id: of, number }) => [of, number]),
    [3, 41, 100].map((n) => [saved[n - 1]?.id, n]),
  );
  assert.deepEqual([second.status, second.text], [200, first.text]);
  const now = await words(id);
  assert.deepEqual(
    now,
    before.map((row, i) => ([2, 40, 99].includes(i) ? changed[i] : row)),
  );
  const [at, again] = [await revisions(id), await undo(edit, as, once)];
  assert.deepEqual([again.status, again.text], [200, first.text]);
  assert.equal((await undo(edit, as)).text, first.text);
  assert.deepEqual([await words(id), await revisions(id)], [now, at]);
});

test("VD-603.05 an undo of episodes that are out: the old words stand, and new ones that wait for their check (VD-223) wait no more", async () => {
  const { account: as } = await creator(s, call);
  const { id } = await released(s, call, [as, 2]);
  await bulk(id, as, "Raat");
  const before = await words(id);
  for (const [word, stand, wait] of [
    ["Din", "Din 1", 0],
    ["Gandu", "Raat 1", 2],
  ]) {
    const { edit, saved } = await bulk(id, as, String(word));
    assert.deepEqual([saved[0]?.title, saved[0]?.held_texts.length], [stand, wait]);
    assert.equal((await undo(edit, as)).body.returned, 2);
    assert.deepEqual(await words(id), before);
    const { episodes } = (await call(`GET /api/v1/dramas/${id}/episodes`, { as })).body;
    assert.deepEqual(
      episodes.flatMap(({ held_texts }) => held_texts),
      [],
    );
  }
});

test("VD-603.05 at minute 11, or after another bulk edit: 409 UNDO_ENDED and no row changes", async () => {
  const { as, id, edit } = await edited();
  const next = await bulk(id, as, "Din");
  const before = await words(id);
  assert.deepEqual(
    [(await undo(edit, as)).body.code, (await undo(randomUUID(), as)).body.code],
    ["UNDO_ENDED", "UNDO_ENDED"],
  );
  await s.seed("update app.studio_memory set at = at - interval '11 minutes' where id = $1", [
    next.edit,
  ]);
  const late = await undo(next.edit, as);
  assert.deepEqual([late.status, late.body.code], [409, "UNDO_ENDED"]);
  assert.deepEqual(await words(id), before);
});

test("VD-603.05 nobody takes the edit of another back: signed out 401, ended session 401, a stranger 409 as for any other id", async () => {
  const { id, edit } = await edited();
  const [before, stranger, ended] = [await words(id), await s.account(), await s.account()];
  await s.seed("update app.sessions set revoked_at = now() where account_id = $1", [ended.id]);
  assert.equal((await undo(edit)).status, 401);
  assert.equal((await undo(edit, ended)).status, 401);
  const bare = (/** @type {string} */ text) => text.replace(/"correlationId":"[^"]+"/u, "");
  const [refused, unknown] = [await undo(edit, stranger), await undo(randomUUID(), stranger)];
  assert.deepEqual([refused.status, refused.body.code], [409, "UNDO_ENDED"]);
  assert.equal(bare(refused.text), bare(unknown.text));
  assert.deepEqual(await words(id), before);
});
