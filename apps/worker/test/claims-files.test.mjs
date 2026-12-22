// VD-709.07: a claimed episode stays down whatever its creator sends: a file that still converts, and a new one that passes.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import * as dbs from "../../../db/testdb.mjs";
import { claim, decide, playable, withdraw } from "../../../db/test/claims-kit.ts";
import { lab } from "../../../db/test/safety-kit.ts";
import { clip, openShop, standIn } from "../dist/test/media/shop.js";

const db = await lab("claimsfiles");
const name = new URL(db.urls.app_worker).pathname.slice(1);
/** The whole upload line on the same database. */
const { root, put, next, row } = await openShop("claims", {
  ensureTemplate: () => Promise.resolve(),
  cloneDb: () => Promise.resolve({ name, urls: db.urls, drop: () => Promise.resolve() }),
  adminClient: dbs.adminClient,
});
after(() => db.close()); // after the shop has closed its own connections

/** What the case of an episode says of a file. @param {unknown} episode @param {{ asset: string }} file */
async function inCase(episode, { asset }) {
  const [c] = await db.admin("select id from app.cases where target_id = $1", [episode]);
  const sql = "select id, state from app.case_files($1)";
  return (await db.as((await db.staff("reviewer")).id, sql, [c?.id])).find((f) => f.id === asset)
    ?.state;
}

test("VD-709.07 a claim that lands while episode 8 converts, and a new file of episode 7 that passes: both stay down, and the case names the new files", async () => {
  const d = await db.drama(8, 8);
  const [seventh, eighth] = [String(d.episodes[6]), String(d.episodes[7])];
  const film = await clip(`${root}/film.mp4`, { seconds: 3, picture: "smptebars" });
  /** @param {string} episode */
  const send = (episode) =>
    put(film, { beside: { owner: d.owner, drama: d.id, episode, asset: "", job: "", key: "" } });
  const slow = await send(eighth);
  /** @type {string[]} */
  let receipts = [];
  // The judge is in the middle of the file when the claim comes in and is decided.
  const score = async () => {
    if (receipts.length === 0) {
      receipts = [await claim(db, [seventh, eighth])];
      for (const id of [seventh, eighth]) await decide(db, id, "remove");
    }
    return 0;
  };
  assert.equal(await next("long", { judge: { name: "slow", score } }), "ready");
  const fresh = await send(seventh);
  assert.equal(await next("long", { judge: standIn() }), "ready", "it passes every check");
  assert.deepEqual(await playable(db, d), [1, 2, 3, 4, 5, 6]);

  const gone = "select reason from app.departures where id = any ($1)";
  const why = (await db.as(null, gone, [[seventh, eighth]])).map((r) => r.reason);
  assert.deepEqual(why, ["legal", "legal"], "both answer 410 with this reason");
  assert.deepEqual([await inCase(seventh, fresh), await inCase(eighth, slow)], ["ready", "ready"]);
  const waits = await db.admin(
    "select held, media_id from app.episodes where id = any ($1) order by number",
    [[seventh, eighth]],
  );
  assert.deepEqual(
    waits.map((e) => e.held),
    [true, true],
  );
  await withdraw(db, String(receipts[0]));
  assert.deepEqual(await playable(db, d), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal((await row(fresh)).state, "ready");
});
