// VD-405.01 (plan 07): one call reads everything the order asks of a viewer, by his own keys.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { Stage } from "./drama.ts";
import { standInTaste } from "./feed-member.ts";
import { fillCatalogue, timing } from "./feed-scale.ts";
import { TASTE } from "../../apps/api/dist/src/drama/feed/taste.js";

const s = await Stage.open("feed_taste");
after(() => s.close());
await fillCatalogue(s, 2000);
await standInTaste(s);

/** The query as the API runs it, and its time. @param {import("./drama.ts").Account} who */
async function read(who) {
  const client = await s.api.connect();
  try {
    await client.query("begin");
    await client.query(
      "select set_config('try.actor_id', $1, true), set_config('try.session_epoch', '1', true), set_config('try.viewer_id', $1, true)",
      [who.id],
    );
    const from = performance.now();
    const { rows } = await client.query(TASTE, [who.id]);
    return { row: rows[0], took: performance.now() - from };
  } finally {
    await client.query("rollback");
    client.release();
  }
}

test("VD-405.01 5,000 watched episodes, 500 follows and 1,000 hides in one query by his own keys; another account has none", async (t) => {
  const [a, b] = [await s.account(), await s.account()];
  await s.seed("insert into app.stand_yes values ($1), ($2)", [a.id, b.id]);
  await s.seed("create index on app.stand_signals (account_id)");
  await s.seed(
    `insert into app.watch_state (viewer_id, episode_id, position_ms, finished, seq)
     select $1, id, 60000, true, extract(epoch from now()) * 1000 - row_number() over () from app.episodes order by id limit 5000`,
    [a.id],
  );
  await s.seed(
    "insert into app.stand_signals select $1, 'follow', id, null, now() from app.dramas order by id limit 500",
    [a.id],
  );
  await s.seed(
    "insert into app.hides (account_id, target_id, kind) select $1, id, 'drama' from app.dramas order by id desc limit 1000",
    [a.id],
  );
  await s.seed("analyze app.watch_state; analyze app.hides; analyze app.stand_signals");
  const mine = await read(a);
  assert.equal(mine.row.hidden.length, 1000);
  assert.ok(mine.row.seen.length > 0);
  const other = await read(b);
  assert.deepEqual([other.row.hidden, other.row.seen, other.row.liked], [[], [], {}]);
  const took = [];
  for (let i = 0; i < 60; i += 1) took.push((await read(a)).took);
  t.diagnostic(timing(took));
});
