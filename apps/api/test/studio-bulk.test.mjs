// VD-603.01, VD-603.03, VD-603.04 (plan 08): one save for up to a hundred episodes: all of them or none, and never over another's edit.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { creator, draft, key, openApi, slots } from "../../../db/test/drama-api.ts";
import { mover, prepared } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("bulk", startApi);
after(close);
// The tests' own pass for words that no check has read (9006) would hide a save that does not ask.
await s.seed("drop trigger declare_texts on app.episodes");

/** @typedef {import("../../../db/test/drama.ts").Account} Account */
/** @typedef {import("../../../db/test/drama-api.ts").Body} Body */
/** A creator with a drama of `count` empty slots, and those slots. @param {number} count */
async function stocked(count) {
  const { account: as } = await creator(s, call);
  const { id } = await draft(call, as);
  await slots(call, as, [id, count]);
  return {
    as,
    id,
    episodes: (await call(`GET /api/v1/dramas/${id}/episodes`, { as })).body.episodes,
  };
}
/** @param {string} id @param {Account | undefined} as @param {object[]} episodes */
const save = (id, as, episodes) =>
  call(`POST /api/v1/dramas/${id}/episodes/save`, { as, key: key(), body: { episodes } });
/** Every row of a drama, whole. @param {string} id */
const rows = async (id) =>
  (
    await s.seed(
      "select row_to_json(e)::text as word from app.episodes e where drama_id = $1 order by number",
      [id],
    )
  ).map(({ word }) => word);
/** @param {Body} e */
const edited = ({ id, revision, number }) => ({
  id,
  revision,
  title: `Raat ${number}`,
  season: 2,
  synopsis: `Kahani ${number}`,
  language: number === 4 ? "ta" : null,
});

test("VD-603.01 one save changes title, season, synopsis and language of 100 episodes", async () => {
  const { as, id, episodes } = await stocked(100);
  const wanted = episodes.map(edited);
  const saved = await save(id, as, wanted);
  assert.equal(saved.status, 200, saved.text);
  assert.deepEqual(
    saved.body.episodes.map((e) => [e.number, e.title, e.season, e.synopsis, e.language]),
    wanted.map((w, i) => [i + 1, w.title, 2, w.synopsis, w.language]),
  );
  assert.ok(saved.body.episodes.every(({ revision }) => revision === 2));
  const list = (await call(`GET /api/v1/dramas/${id}/episodes`, { as })).body.episodes;
  assert.deepEqual(list, saved.body.episodes);
  const last = { id: list[99]?.id, revision: 2, season: 3 };
  const some = await save(id, as, [last]);
  const { title, season, synopsis } = some.body.episodes[0] ?? {};
  assert.deepEqual([title, season], ["Raat 100", 3]);
  assert.equal(synopsis, "Kahani 100", "what is not named stays");
});

test("VD-603.01 one wrong row of 100 and none is changed; a title of 121 letters in row 57 is named", async () => {
  const { as, id, episodes } = await stocked(100);
  const before = await rows(id);
  const next = episodes.map((e) => ({ id: e.id, revision: e.revision, title: `Neu ${e.number}` }));
  const long = next.map((row, i) => (i === 56 ? { ...row, title: "x".repeat(121) } : row));
  const refused = await save(id, as, long);
  assert.deepEqual([refused.status, refused.body.code], [400, "VALIDATION_FAILED"]);
  assert.deepEqual(refused.body.issues, [
    { path: "episodes.56.title", code: "TITLE_TOO_LONG", row: 57 },
  ]);
  const [first, second] = next;
  assert.ok(first && second);
  for (const bad of [
    [...next, { id: randomUUID(), revision: 1, title: "row 101" }],
    [],
    [first, first],
    [{ id: first.id, revision: 1 }],
    [first, { ...second, language: "xx" }],
    [first, { ...second, season: 51 }],
    [first, { ...second, synopsis: "x".repeat(1001) }],
    [first, { ...second, number: 7 }],
  ]) {
    const { status } = await save(id, as, bad);
    assert.equal(status, 400, JSON.stringify(bad).slice(0, 200));
  }
  const alone = { id: first.id, revision: first.revision, season: 2 };
  assert.equal(
    (await save(id, as, [alone])).body.code,
    "SEASON_BACKWARDS",
    "1 in season 2, 2 in 1",
  );
  assert.deepEqual(await rows(id), before);
});

test("VD-603.01 a hundred texts of a thousand Hindi letters fit into one save; other bodies stay small", async () => {
  const { as, id, episodes } = await stocked(100);
  const long = episodes.map((e) => ({ ...edited(e), synopsis: "क".repeat(1000) }));
  const saved = await save(id, as, long);
  assert.equal(saved.status, 200, saved.text.slice(0, 200));
  assert.ok(saved.body.episodes.every(({ synopsis }) => synopsis.length === 1000));
  const body = { title: "Rang", language: "hi", synopsis: "क".repeat(30_000) };
  const other = await call("POST /api/v1/dramas", { as, key: key(), body });
  assert.deepEqual([other.status, other.body.code], [413, "BODY_TOO_LARGE"]);
});

test("VD-603.01 the words of one save pass the word check (VD-223): what is out keeps the old ones until then, what is planned goes out", async () => {
  const { account: as } = await creator(s, call);
  const id = await prepared(s, call, [as, 4]);
  const move = mover(call, as, id);
  await move("episodes/release", { from: 1, to: 2 });
  await move("release");
  const release_at = new Date(Date.now() + 3_600_000).toISOString();
  await move("episodes/schedule", { from: 3, to: 4, release_at });
  const { episodes } = (await call(`GET /api/v1/dramas/${id}/episodes`, { as })).body;
  const titles = ["Raat 1", "Gandu 2", "Raat 3", "Gandu 4"];
  const wanted = episodes.map((e, i) => ({ id: e.id, revision: e.revision, title: titles[i] }));
  const saved = await save(id, as, wanted);
  assert.equal(saved.status, 200, saved.text);
  assert.deepEqual(
    saved.body.episodes.map((e) => [e.title, e.held_texts.map(({ text }) => text), e.waiting]),
    [
      ["Raat 1", [], null],
      ["", ["Gandu 2"], null],
      ["Raat 3", [], null],
      ["Gandu 4", ["Gandu 4"], "RELEASE_HELD"],
    ],
  );
});

test("VD-603.03 one episode of somebody else among 99: 404 that names nothing, and no row changes", async () => {
  const [mine, theirs] = [await stocked(100), await stocked(1)];
  const foreign = theirs.episodes[0];
  assert.ok(foreign);
  const own = mine.episodes.slice(0, 99).map(edited);
  const [before, away] = [await rows(mine.id), await rows(theirs.id)];
  const refused = await save(mine.id, mine.as, [...own, edited(foreign)]);
  assert.deepEqual([refused.status, refused.body.code], [404, "NOT_FOUND"]);
  assert.ok(!refused.text.includes(foreign.id) && !("rows" in refused.body));
  // An id that nobody has is answered in the same bytes, so the answer tells nothing.
  const unknown = await save(mine.id, mine.as, [...own, { ...edited(foreign), id: randomUUID() }]);
  const bare = (/** @type {string} */ text) => text.replace(/"correlationId":"[^"]+"/u, "");
  assert.equal(bare(unknown.text), bare(refused.text));
  const ended = await s.account();
  await s.seed("update app.sessions set revoked_at = now() where account_id = $1", [ended.id]);
  assert.equal((await save(mine.id, undefined, own)).status, 401);
  assert.equal((await save(mine.id, ended, own)).status, 401);
  assert.equal((await save(mine.id, theirs.as, own)).status, 404);
  assert.deepEqual(await rows(mine.id), before);
  assert.deepEqual(await rows(theirs.id), away);
});

/**
 * Two phones hold the same list and save at once: A the episodes 11 and 12, B only 12. Who came first, and what the other hears.
 * @param {Awaited<ReturnType<typeof stocked>>} drama @param {number} round
 */
async function race({ as, id, episodes }, round) {
  /** @param {string} title @param {Body[]} some */
  const edit = (title, some) =>
    save(
      id,
      as,
      some.map((e) => ({ id: e.id, revision: e.revision, title })),
    );
  const [a, b] = await Promise.all([
    edit(`A${round}`, episodes.slice(10)),
    edit(`B${round}`, episodes.slice(11)),
  ]);
  const won = a.status === 200;
  assert.deepEqual([a.status, b.status], won ? [200, 412] : [412, 200]);
  return won
    ? { title: `A${round}`, eleven: `A${round}`, row: 1, refused: b.body }
    : { title: `B${round}`, eleven: episodes[10]?.title, row: 2, refused: a.body };
}
test("VD-603.04 two sessions edit row 12 at once, 50 rounds: 50 are refused and told row 12, and no edit is lost", async () => {
  const drama = await stocked(12);
  const { as, id } = drama;
  for (let round = 1; round <= 50; round++) {
    const { title, eleven, row, refused } = await race(drama, round);
    drama.episodes = (await call(`GET /api/v1/dramas/${id}/episodes`, { as })).body.episodes;
    const now = drama.episodes.slice(10);
    assert.deepEqual(
      now.map((e) => e.title),
      [eleven, title],
      "the first one's edit stands, and the other's row 11 went with its row 12",
    );
    assert.equal(refused.code, "REVISION_CHANGED");
    // The refused one reads what row 12 says now, so it can stand beside what was typed.
    assert.deepEqual(
      refused.rows.map((r) => [r.row, r.number, r.title, r.revision]),
      [[row, 12, title, round + 1]],
    );
  }
  assert.equal(drama.episodes[11]?.revision, 51);
});
