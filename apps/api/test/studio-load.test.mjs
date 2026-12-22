// VD-603.08, VD-603.09 (plan 08): a save of 100 rows stays quick, sent again it changes nothing, and a hundred creators at once never lock each other out.
import assert from "node:assert/strict";
import { loadavg } from "node:os";
import { after, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { creator, draft, key, openApi, slots } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";
import { inWaves } from "../dist/test/studio.js";

const { s, call: once, close } = await openApi("bulkload", startApi);
after(close);

/** @typedef {import("../../../db/test/drama-api.ts").Body} Body */
/** Comes back when it is told to: a busy database answers 503 with a time to wait. @type {typeof once} */
const call = async (route, send) => {
  const answer = await once(route, send);
  if (answer.status !== 503) return answer;
  await wait(1000 * Number(answer.headers.get("retry-after")));
  return call(route, send);
};
/** A creator with a drama of a hundred episodes. */
async function hundred() {
  const { account: as } = await creator(s, call);
  const { id } = await draft(call, as);
  await slots(call, as, [id, 100]);
  return { as, id };
}
/** @typedef {Awaited<ReturnType<typeof hundred>>} Drama */
/** @param {Drama} drama */
const listed = async ({ as, id }) =>
  (await call(`GET /api/v1/dramas/${id}/episodes`, { as })).body.episodes;
/** One save of these rows, to be sent as often as wanted. @param {Drama} drama @param {Body[]} rows @param {string} word */
function saver({ as, id }, rows, word) {
  const episodes = rows.map((e) => ({
    id: e.id,
    revision: e.revision,
    title: `${word} ${e.number}`,
    synopsis: word,
  }));
  const send = { as, key: key(), body: { episodes } };
  return async () => {
    const start = performance.now();
    const answer = await call(`POST /api/v1/dramas/${id}/episodes/save`, send);
    return { answer, ms: performance.now() - start };
  };
}
/** @param {string} what @param {number[]} times */
function measured(what, times) {
  const [sorted, load] = [times.toSorted((a, b) => a - b), loadavg()[0] ?? 0];
  const p95 = sorted[Math.ceil(times.length * 0.95) - 1] ?? 0;
  return `${what}: p95 ${p95.toFixed(0)} ms, slowest ${(sorted.at(-1) ?? 0).toFixed(0)} ms, load ${load.toFixed(1)}`;
}
const revisions = "select id, revision::int as n from app.episodes where drama_id = $1 order by id";

test("VD-603.08 200 saves of 100 rows, each sent twice: the second changes no revision, 20,000 of 20,000", async (t) => {
  const drama = await hundred();
  const times = [];
  let equal = 0;
  for (let round = 1; round <= 200; round++) {
    const save = saver(drama, await listed(drama), `R${round}`);
    const { answer, ms } = await save();
    assert.equal(answer.status, 200, answer.text.slice(0, 200));
    times.push(ms);
    const before = await s.seed(revisions, [drama.id]);
    const again = await save();
    assert.equal(again.answer.text, answer.text);
    const now = new Map((await s.seed(revisions, [drama.id])).map(({ id, n }) => [id, n]));
    equal += before.filter(({ id, n }) => now.get(id) === n && n === round + 1).length;
  }
  assert.equal(equal, 20_000);
  t.diagnostic(measured("200 saves of 100 rows, one after the other", times));
});

/** Saves until it goes through: whoever hears that a row changed reads the list and types again. @param {Drama} drama @param {string} word @param {(rows: Body[]) => Body[]} [order] */
async function insist(drama, word, order = (rows) => rows) {
  for (;;) {
    const { answer, ms } = await saver(drama, order(await listed(drama)), word)();
    if (answer.status === 200) return ms;
    assert.equal(answer.body.code, "REVISION_CHANGED", answer.text.slice(0, 200));
  }
}
/** How often the database had to break a deadlock. A connection tells its count at the latest when it ends, so they end first. */
async function deadlocks() {
  const others =
    "from pg_stat_activity where datname = current_database() and application_name = 'tribe-api'";
  await s.seed(`select pg_terminate_backend(pid) ${others}`);
  while ((await s.seed(`select ${others}`)).length > 0) await wait(20);
  return s.seed(
    "select deadlocks::int as n from pg_stat_database where datname = current_database()",
  );
}
const SAVED = "select count(*)::int as n from app.episodes where synopsis = $1 and revision = $2";

test("VD-603.09 100 creators and two phones on one drama save 100 rows at once, then within ten seconds: 0 deadlocks, no edit is lost", async (t) => {
  const [shared, ...others] = await inWaves(Array.from({ length: 101 }), hundred);
  assert.ok(shared);
  assert.deepEqual(await deadlocks(), [{ n: 0 }]);
  /** Everybody saves once, each a little later than the one before. @param {string} word @param {number} gap in ms */
  const everybody = async (word, gap) => {
    const clients = [
      // The two phones name the same rows in opposite order.
      () => insist(shared, `${word}1`),
      () => insist(shared, `${word}2`, (rows) => rows.toReversed()),
      ...others.map((drama) => () => insist(drama, word)),
    ];
    return Promise.all(
      clients.map(async (client, i) => {
        await wait(i * gap);
        return client();
      }),
    );
  };
  await everybody("burst", 0);
  assert.deepEqual(await s.seed(SAVED, ["burst", 2]), [{ n: 10_000 }]);
  const times = await everybody("minute", 100);
  assert.deepEqual(await s.seed(SAVED, ["minute", 3]), [{ n: 10_000 }]);
  assert.ok((await listed(shared)).every(({ revision }) => revision === 5));
  assert.deepEqual(await deadlocks(), [{ n: 0 }]);
  t.diagnostic(measured("102 clients within ten seconds", times));
});
