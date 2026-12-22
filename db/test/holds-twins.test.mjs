// VD-703.03, the other way round: the same file lay elsewhere already when it was held.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { lab } from "./safety-kit.ts";
import { shift } from "./safety-worker.ts";

/** @type {import("./safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("holdstwins");
});
after(() => db.close());

/** Three creators with the same file: two show it, the third has it in a draft. */
async function three() {
  const dramas = [await db.drama(1), await db.drama(1), await db.drama(0, 1)];
  const all = dramas.map((d) => String(d.episodes[0]));
  // Nothing is ready without the judge's word on its very bytes.
  const passed = `insert into app.safety_verdicts (asset_id, sha256, verdict, judge, policy, worst)
    select media_id, repeat('e', 64), 'pass', 'test', 'test', 0 from app.episodes where id = any($1)`;
  await db.admin(passed, [all]);
  const same = `update app.media_assets set sha256 = repeat('e', 64)
    where id in (select media_id from app.episodes where id = any($1)) returning id`;
  assert.equal((await db.admin(same, [all])).length, 3);
  return all;
}
/** One round of the worker, then the episodes that are held. @param {string[]} all */
async function round(all) {
  await shift(db).round({ size: "short" });
  const held = "select id from app.episodes where id = any($1) and held order by id";
  return (await db.admin(held, [all])).map((e) => String(e.id));
}
/** @param {string} episode */
const clear = (episode) =>
  db.worker("select app.lift(id, 'CLEARED') from app.restrictions where target_id = $1", [episode]);

test("the same file lies in two other places when it is held: both are held within the next round, one of them a draft, and a person's word on one stays", async () => {
  const all = await three();
  const [first = "", second = "", draft = ""] = all;
  await db.worker("select app.restrict('episode', $1, 'hold', 'match', 'violence', null)", [first]);
  assert.deepEqual(await round(all), all.toSorted());
  assert.deepEqual(await round(all), all.toSorted());
  const rows = `select (select count(*)::int from app.restrictions where target_id = any($1)) as holds,
    (select count(*)::int from app.cases where target_id = any($1)) as cases`;
  assert.deepEqual(await db.admin(rows, [all]), [{ holds: 3, cases: 3 }], "one each");
  await clear(second);
  assert.deepEqual(await round(all), [first, draft].toSorted());
  await clear(first);
  assert.deepEqual(await round(all), [draft], "a twin's hold does not bring it back");
});
