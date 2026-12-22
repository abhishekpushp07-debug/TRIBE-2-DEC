// VD-118.05 and VD-118.06 (plan 07): what a creator may say about a drama's plan and its end, by the API and in SQL, and when the
// mark stops saying it.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { creator, openApi, released, slots } from "../../../db/test/drama-api.ts";
import { outcome } from "../../../db/test/drama.ts";
import { startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("mark", startApi);
after(close);
const { account: as } = await creator(s, call);

/** @param {string} id @param {object} body */
async function edit(id, body) {
  const { revision } = (await call(`GET /api/v1/dramas/${id}`, { as })).body;
  return call(`PATCH /api/v1/dramas/${id}`, { as, match: revision, body });
}
/** @param {{ body: object }} answer @returns {unknown} */
const markIn = ({ body }) => ("mark" in body ? body.mark : null);
/** @param {unknown} mark */
const wordOf = (mark) => (mark instanceof Object && "word" in mark ? mark.word : null);
/** @param {string} id */
const mine = async (id) => markIn(await call(`GET /api/v1/dramas/${id}`, { as }));
/** The creator's own words in SQL, past the API. @param {string} id @param {string} change */
const inSql = (id, change) =>
  outcome(s.as(as, `update app.dramas set ${change} where id = $1 returning id`, [id]));
/** @param {string} id @param {number} number @param {string} change */
const platform = (id, number, change) =>
  s.asWorker(`update app.episodes set ${change} where drama_id = $1 and number = $2 returning id`, [
    id,
    number,
  ]);

test("VD-118.05 a plan below what is out is refused by the API and in SQL; one above says 24 of 40", async () => {
  const { id } = await released(s, call, [as, 24]);
  const low = await edit(id, { planned_episodes: 23 });
  assert.deepEqual([low.status, low.body.code], [409, "MOVE_REFUSED"], low.text);
  assert.deepEqual(low.body.issues, [{ path: "planned_episodes", code: "minimum", minimum: 24 }]);
  assert.equal(await inSql(id, "planned_episodes = 23"), "TR005");
  const set = await edit(id, { planned_episodes: 40 });
  assert.deepEqual(
    [set.status, markIn(set)],
    [200, { word: "running", released: 24, planned: 40 }],
  );
});

test("VD-118.06 complete with one episode missing, held or removed: six refusals; whole, it is accepted", async () => {
  const { id, move } = await released(s, call, [as, 7]);
  await slots(call, as, [id, 1]);
  /** @type {[string, () => Promise<unknown>, () => Promise<unknown>][]} */
  const wrongs = [
    [
      "missing",
      () => Promise.resolve(),
      () => s.ready(id).then(() => move("episodes/release", { from: 8 })),
    ],
    ["held", () => platform(id, 3, "held = true"), () => platform(id, 3, "held = false")],
    [
      "removed",
      () => platform(id, 7, "state = 'removed'"),
      () => platform(id, 7, "state = 'published'"),
    ],
  ];
  let refused = 0;
  for (const [name, spoil, mend] of wrongs) {
    await spoil();
    const answer = await edit(id, { completed: true });
    assert.deepEqual([answer.status, answer.body.code], [409, "MOVE_REFUSED"], name);
    assert.deepEqual(answer.body.issues, [{ path: "completed", code: "missing", missing: 1 }]);
    assert.equal(await inSql(id, "completed = true"), "TR005", name);
    refused += 2;
    assert.equal(wordOf(await mine(id)), "running", name);
    await mend();
  }
  assert.equal(refused, 6);
  const done = await edit(id, { completed: true });
  assert.deepEqual(
    [done.status, markIn(done)],
    [200, { word: "complete", released: 8, planned: 8 }],
  );
});

test("VD-118.06 one removed or a season more planned: the mark says running at once, and complete comes back by the rule alone", async () => {
  const { id, move } = await released(s, call, [as, 6]);
  assert.equal((await edit(id, { completed: true })).status, 200);
  await platform(id, 2, "state = 'removed'");
  assert.deepEqual(await mine(id), { word: "running", released: 5, planned: 6 });
  assert.equal((await edit(id, { completed: true })).status, 409, "said again, it is refused");
  await platform(id, 2, "state = 'published'");
  assert.equal(wordOf(await mine(id)), "complete", "given back, it is whole again");
  await move("episodes/hide", { from: 6 });
  assert.equal(wordOf(await mine(id)), "running", "its creator hid one");
  await move("episodes/show", { from: 6 });
  const more = await edit(id, { planned_episodes: 12 });
  assert.deepEqual(markIn(more), { word: "running", released: 6, planned: 12 });
  await slots(call, as, [id, 6]);
  await s.ready(id);
  await move("episodes/release", { from: 7, to: 12 });
  assert.deepEqual(
    await mine(id),
    { word: "running", released: 12, planned: 12 },
    "said by a person",
  );
  assert.equal(wordOf(markIn(await edit(id, { completed: true }))), "complete");
  await slots(call, as, [id, 1]);
  await s.ready(id);
  await move("episodes/release", { from: 13 });
  assert.deepEqual(
    await mine(id),
    { word: "complete", released: 13, planned: 13 },
    "one more is out",
  );
});
