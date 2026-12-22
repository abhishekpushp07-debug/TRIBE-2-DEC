// VD-111.04, VD-112.06 (plan 07): an episode that is taken away leaves its number as a gap, and no lock moves.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { only } from "../../../db/test/drama.ts";
import { creator, mover, openApi, prepared, released, slots } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";
import { nextEpisode } from "../../../packages/policy/dist/next.js";

const { s, call, close } = await openApi("gaps", startApi);
after(close);
const { account: as } = await creator(s, call);

/** @param {string} id */
async function page(id) {
  const answer = await call(`GET /api/v1/public/dramas/${id}`);
  assert.equal(answer.status, 200, answer.text);
  return answer;
}
/** What the platform does to these episodes. @param {string} id @param {string} change @param {number[]} numbers */
const platform = (id, change, numbers) =>
  s.asWorker(`update app.episodes set ${change} where drama_id = $1 and number = any ($2)`, [
    id,
    numbers,
  ]);
/** The numbers with their ids, whatever became of the episodes. @param {string} id */
const slotsOf = (id) =>
  s.seed("select number, id from app.episodes where drama_id = $1 order by number", [id]);
/** @param {number} number */
const words = (number) => ({
  number,
  words: { en: `Episode ${number} is not available`, hi: `एपिसोड ${number} उपलब्ध नहीं है` },
});
const numbers = (/** @type {number} */ to) => Array.from({ length: to }, (_, i) => i + 1);

test("VD-111.04 ten of forty are taken away: the page shows forty numbers, ten of them only as not available, and none moved", async () => {
  const { id, move } = await released(s, call, [as, 40]);
  await slots(call, as, [id, 3]);
  await s.seed("update app.episodes set title = 'Secret ' || number where drama_id = $1", [id]);
  const before = await slotsOf(id);
  await platform(id, "state = 'removed'", [3, 8, 40]);
  await platform(id, "state = 'removed', by_law = true", [9]);
  await platform(id, "held = true", [20, 21, 30]);
  await move("episodes/hide", { from: 12, to: 14 });
  const away = [3, 8, 9, 12, 13, 14, 20, 21, 30, 40];

  const { body, text } = await page(id);
  assert.deepEqual(body.away, away.map(words));
  const cells = body.episodes.map((e) => ({ number: e.number, id: e.id }));
  assert.equal(cells.length, 30);
  const shown = [...cells.map((e) => e.number), ...away].toSorted((a, b) => a - b);
  assert.deepEqual([shown, body.total, body.released], [numbers(40), 40, 30]);
  assert.deepEqual(await slotsOf(id), before, "every episode has the number it had");
  assert.deepEqual(
    cells,
    before
      .slice(0, 40)
      .filter((e) => !away.includes(e.number))
      .map(({ number, id: one }) => ({ number, id: one })),
  );
  for (const { number, id: one } of before.filter((e) => e.number > 40 || away.includes(e.number)))
    for (const secret of [one, `Secret ${number}"`]) assert.ok(!text.includes(secret), secret);
  assert.doesNotMatch(text, /rules|legal|removed|held|hidden/u);
});

test("VD-111.04 a number that never went out is no gap, a gap closes when its episode comes back, and only a public drama has any", async () => {
  const id = await prepared(s, call, [as, 12]);
  const move = mover(call, as, id);
  await move("episodes/release", { from: 1, to: 6 });
  await move("release");
  await move("episodes/release", { from: 8, to: 12 });
  const early = await page(id);
  assert.deepEqual(
    [early.body.away, early.body.total],
    [[], 12],
    "7 is a draft, and nobody hears of it",
  );
  assert.equal(early.text.includes('"number":7'), false);

  const other = (await released(s, call, [as, 9])).id;
  const gaps = async () =>
    (await s.as(null, "select * from app.gaps($1) order by number", [other])).map((e) => e.number);
  await s.seed("update app.episodes set season = 2 where drama_id = $1 and number >= 7", [other]);
  await platform(other, "held = true", [2, 7]);
  assert.deepEqual(await gaps(), [2, 7]);
  const seasons = [
    [1, 1],
    [2, 7],
  ];
  assert.deepEqual((await page(other)).body.order.seasons, seasons, "season 2 still begins at 7");
  await platform(other, "held = false", [2]);
  assert.deepEqual(await gaps(), [7]);
  await s.asWorker("update app.dramas set held = true where id = $1", [other]);
  assert.deepEqual(await gaps(), [], "the page of a drama that is away says why, and no more");
});

test("VD-112.06 each of episodes 1 to 5 held in turn: 6 stays locked, the others stay free, the play order goes past the held one, and the page names it", async () => {
  for (const held of numbers(5)) {
    const { id } = await released(s, call, [as, 8]);
    await platform(id, "held = true", [held]);
    const { body } = await page(id);
    assert.deepEqual(body.away, [words(held)]);
    assert.deepEqual(
      body.episodes.map((e) => [e.number, e.free, "play" in e]),
      numbers(8)
        .filter((n) => n !== held)
        .map((n) => [n, n <= 5, n <= 5]),
    );
    assert.equal(body.wall.words.en, "First 5 of 8 free, 6 to 8 locked");
    const access = await s.as(
      null,
      "select number, app.episode_access(id) as word from app.episodes where drama_id = $1 order by number",
      [id],
    );
    assert.deepEqual(
      access.map((e) => `${e.number} ${String(e.word)}`),
      numbers(8)
        .filter((n) => n !== held)
        .map((n) => `${n} ${n <= 5 ? "free" : "locked"}`),
    );
    const next = { kind: held < 5 ? "play" : "locked", number: held + 1, away: [held] };
    assert.deepEqual(nextEpisode(body.order, held - 1, []), next);
    const after = await call(`GET /api/v1/public/dramas/${id}/next?after=${held - 1}`);
    assert.equal(after.body.episodes[0]?.number, held + 1);
    assert.equal(only(body.away).words.en, `Episode ${held} is not available`);
  }
});
