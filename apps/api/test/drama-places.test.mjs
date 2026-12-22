// VD-504.02 with the plan's numbers: the places of a drama of 500 episodes come with one call and one look at the viewer's own rows.
import assert from "node:assert/strict";
import { test } from "node:test";
import { call, creator, ticket } from "../../../db/test/beacon-lab.ts";
import { admin, newDrama, read, rowOf, rowsOf, uuid } from "../../../db/test/drama-lab.ts";

const long = await newDrama(creator.id, { released: 500 });
const ids = long.episodes.map((/** @type {any} */ e) => String(e.id));
/** Every place of a viewer in that drama; every third episode is finished. @param {string} viewer @param {number} position */
const watched = (viewer, position) =>
  rowsOf(
    `insert into app.watch_state (viewer_id, episode_id, position_ms, seq, finished)
     select $1, id, $3 + n, 1700000000000 + n, n % 3 = 0 from unnest($2::uuid[]) with ordinality x (id, n)`,
    [viewer, ids, position],
  );
const places = async (/** @type {string} */ viewer) => {
  const r = await call(`GET progress?drama=${String(long.id)}`, { ticket: ticket(viewer) });
  assert.equal(r.status, 200);
  return read(r);
};

test("500 episodes with places and finished marks: one call, one query under 10 ms, and nobody else's rows", async () => {
  await admin.query("create extension if not exists pg_stat_statements");
  /** What the API's login has run over the places in this database: how often, and its mean time in ms. */
  const looks = async () =>
    rowOf(`select coalesce(sum(calls), 0)::int as calls, coalesce(sum(total_exec_time), 0) as ms from pg_stat_statements s
      where query like '%watch_state%' and userid = 'app_user'::regrole and dbid = (select oid from pg_database where datname = current_database())`);
  const [a, b] = [uuid(), uuid()];
  await watched(a, 1000);
  await watched(b, 500_000);
  await admin.query("analyze app.watch_state, app.episodes");
  await places(a); // the first call of a connection also reads the catalogue
  const before = await looks();
  for (let i = 0; i < 20; i++) await places(a);
  const after = await looks();
  const mean = (after.ms - before.ms) / 20;
  console.log(
    JSON.stringify({ evidence: "VD-504.02", episodes: 500, mean_ms: Math.round(mean * 100) / 100 }),
  );
  assert.equal(after.calls - before.calls, 20, "one query a call");
  assert.ok(mean < 10, `${mean} ms`);
  const { episodes, last } = await places(a);
  assert.deepEqual(
    episodes.map((/** @type {any} */ e) => [e.id, e.number, e.position_ms, e.finished]),
    ids.map((/** @type {string} */ id, /** @type {number} */ i) => [
      id,
      i + 1,
      1001 + i,
      (i + 1) % 3 === 0,
    ]),
  );
  assert.equal(last, ids[499]);
  assert.equal((await places(b)).episodes[0].position_ms, 500_001);
  assert.deepEqual(await places(uuid()), { episodes: [], last: null });
});
