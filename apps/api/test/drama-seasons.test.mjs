// VD-111.03 (plan 07): a season is a label that never goes back along the numbers: by the API, by a range and by plain SQL.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { only, outcome } from "../../../db/test/drama.ts";
import { creator, draft, key, openApi } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("seasons", startApi);
after(close);

/** @typedef {{ number?: number, season?: number, title?: string }} Slot */
/** A new drama with these slots, as its creator handles it. @param {number} count */
async function drama(count) {
  const { account: as } = await creator(s, call);
  const { id } = await draft(call, as, count);
  const base = `/api/v1/dramas/${id}/episodes`;
  const list = async () => (await call(`GET ${base}`, { as })).body.episodes;
  /** The seasons along the numbers, as "number season". */
  const seasons = async () =>
    (
      await s.seed("select number, season as n from app.episodes where drama_id = $1 order by 1", [
        id,
      ])
    )
      .map((e) => `${e.number} ${e.n}`)
      .join(", ");
  /** @param {string} route @param {object} body */
  const post = (route, body) => call(`POST ${base}${route}`, { as, key: key(), body });
  /** @param {Slot[]} episodes */
  const add = (episodes) => post("", { episodes });
  /** The season of a whole range in one call. @param {number} from @param {number} to @param {number} season */
  const label = async (from, to, season) => {
    const some = (await list()).filter((e) => e.number >= from && e.number <= to);
    return post("/rename", { episodes: some.map(({ id: one }) => ({ id: one, season })) });
  };
  /** @param {number} number @param {Slot} body */
  const edit = async (number, body) => {
    const { id: one, revision: match } = only((await list()).filter((e) => e.number === number));
    return call(`PATCH ${base}/${one}`, { as, match, body });
  };
  return { as, id, list, seasons, post, add, label, edit };
}
/** The refusal, and the member and the bound it names. @param {Awaited<ReturnType<typeof call>>} answer */
const said = ({ status, body }) => [status, body.code, ...body.issues];

test("VD-111.03 season 2 on episode 10 and season 1 on 11 is refused, by the API and by a range; 11 to 20 as season 2 in one call is done", async () => {
  const { add, edit, label, seasons } = await drama(10);
  assert.equal((await edit(10, { season: 2 })).status, 200);
  const back = { path: "episodes.11.season", code: "minimum", minimum: 2 };
  assert.deepEqual(said(await add([{ season: 1 }])), [409, "SEASON_BACKWARDS", back]);
  assert.equal((await add(Array.from({ length: 10 }, () => ({})))).status, 201);
  assert.deepEqual(said(await edit(11, { season: 1 })), [409, "SEASON_BACKWARDS", back]);
  assert.deepEqual(said(await label(11, 20, 1)), [409, "SEASON_BACKWARDS", back]);
  const before = await seasons();
  const early = { path: "episodes.8.season", code: "maximum", maximum: 1 };
  assert.deepEqual(said(await label(5, 8, 2)), [409, "SEASON_BACKWARDS", early]);
  assert.equal(await seasons(), before, "nothing changed");
  const labelled = await label(11, 20, 2);
  assert.equal(labelled.status, 200, labelled.text);
  assert.equal(
    await seasons(),
    Array.from({ length: 20 }, (_, i) => `${i + 1} ${i < 9 ? 1 : 2}`).join(", "),
  );
  assert.equal((await label(11, 20, 3)).status, 200, "a whole season moves on together");
});

test("VD-111.03 a new slot stands in the season of the one before it, and a draft moved into another season takes its label along or is refused", async () => {
  const { add, edit, list, post, seasons } = await drama(3);
  assert.equal((await add([{ season: 2 }, {}, { number: 9, season: 4 }, {}])).status, 201);
  assert.equal(await seasons(), "1 1, 2 1, 3 1, 4 2, 5 2, 6 2, 9 4");
  const back = { path: "episodes.10.season", code: "minimum", minimum: 4 };
  assert.deepEqual(said(await edit(2, { number: 10 })), [409, "SEASON_BACKWARDS", back]);
  assert.equal((await edit(2, { number: 10, season: 4 })).status, 200);
  const [first, sixth] = [1, 6].map(
    (n) => async () => only((await list()).filter((e) => e.number === n)).id,
  );
  const swapped = await post("/order", { ids: [await sixth?.(), await first?.()] });
  assert.equal(swapped.status, 200, swapped.text);
  assert.equal(await seasons(), "1 1, 3 1, 4 2, 5 2, 6 2, 9 4, 10 4", "a place keeps its season");
});

test("VD-111.03 plain SQL as the creator is held to it too, also when two change the order at the same moment", async () => {
  const { as, id, seasons } = await drama(12);
  /** @param {string} change @param {string} which */
  const set = (change, which) =>
    outcome(
      s.as(as, `update app.episodes set ${change} where drama_id = $1 and ${which} returning id`, [
        id,
      ]),
    );
  assert.equal(await set("season = 2", "number between 5 and 8"), "TR106");
  assert.equal(await set("season = 2", "number >= 5"), 8);
  assert.equal(await set("number = 20", "number = 1"), "TR106");
  const row =
    "insert into app.episodes (drama_id, owner_id, number, season) values ($1, $2, 13, 1) returning id";
  assert.equal(await outcome(s.as(as, row, [id, as.id])), "TR106");
  // Each of the two is fine alone; together they would leave season 1 behind season 2.
  for (let round = 0; round < 20; round += 1) {
    assert.equal(await set("season = case when number < 9 then 1 else 2 end", "true"), 12);
    const both = await Promise.all([
      set("season = 2", "number between 5 and 8"),
      set("season = 1", "number >= 9"),
    ]);
    assert.deepEqual(new Set(both), new Set([4, "TR106"]), `round ${round}: ${await seasons()}`);
  }
});
