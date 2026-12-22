// VD-220: a new video in an episode, as the database decides it: which file is live, what waits, and what becomes of the rest.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  adminOf,
  asActor,
  asWorker,
  built,
  rowOf,
  rowsOf,
  wait,
  worker,
} from "../../../db/test/drama-lab.ts";
import { store } from "../../../db/test/edge-lab.ts";
import { edgeHandlers, engine, events, seed } from "../../../db/test/purge-lab.ts";
import { liveOf, sent, SETTLE } from "../../../db/test/replace-lab.ts";

const { releaseDue } = await built("apps/worker/dist/src/release.js");
/** @param {{ id: string }} file @returns {Promise<string>} */
const settle = async ({ id }) => String((await asWorker(SETTLE, [id]))[0]?.answer);
/** @param {string} id */
const file = (id) =>
  rowOf("select state, reason, package from app.media_assets where id = $1", [id]);
const live = (/** @type {string} */ episode) => liveOf(rowsOf, episode);
/** The creator's own statement, as the API's login. @param {any} drama @param {string} sql @param {unknown[]} args */
const creator = async (drama, sql, args) =>
  asActor(
    (await rowOf("select owner_id from app.dramas where id = $1", [drama.id])).owner_id,
    sql,
    args,
  );

/** Files A and B are sent for one episode; B, the later one, ends first in the first hundred runs, then both end at once.
 * @param {number} run @param {{ id: string, drama: string }} episode */
async function twoFiles(run, { id, drama }) {
  const [a, b] = [await sent(rowsOf, id), await sent(rowsOf, id)];
  const folders = { a: `p/${drama}/${a.package}/`, b: `p/${drama}/${b.package}/` };
  for (const folder of Object.values(folders)) await store.putJson(`${folder}master.m3u8`, "");
  const inTurn = async () => [await settle(b), await settle(a)];
  const [last, first] = await (run < 100 ? inTurn() : Promise.all([settle(b), settle(a)]));
  assert.equal(last, "ready");
  assert.equal(await live(id), b.id, `run ${run}: the one sent last is live`);
  // A was live for a moment before B ended: it has its seven days like every other.
  if (first === "ready") return { gone: [], kept: Object.values(folders) };
  assert.deepEqual(await file(a.id), { state: "rejected", reason: "SUPERSEDED", package: null });
  return { gone: [folders.a], kept: [folders.b] };
}

test("VD-220.13 two new files for one episode end in one live file, the one sent last, whatever order they finish in", async () => {
  /** @type {{ id: string, drama: string }[]} */
  const episodes = [];
  while (episodes.length < 140) {
    const d = await seed({ released: 20 });
    episodes.push(...d.episodes.map((/** @type {any} */ e) => ({ id: e.id, drama: d.id })));
  }
  const runs = [];
  for (const [i, episode] of episodes.entries()) runs.push(await twoFiles(i, episode));
  const gone = runs.flatMap((run) => run.gone);
  assert.ok(gone.length >= 100, `A finished later in ${gone.length} runs`);
  const waiting =
    "select from app.outbox_events where topic = 'edge.purge' and state <> 'done' and op_key not like '%:again'";
  const stop = engine(edgeHandlers({ purge: null, store, pool: worker }));
  while ((await rowsOf(waiting)).length > 0) await wait(100);
  await stop();
  for (const folder of gone)
    assert.deepEqual(await store.list(folder), [], "its folder is deleted");
  for (const folder of runs.flatMap((run) => run.kept))
    assert.equal((await store.list(folder)).length, 1);
});

test("VD-220.03 a file sent after the episode was scheduled does not go out on the pass of the first one", async () => {
  const x = await seed({ drafts: 3 });
  const [open, asked, silent] = x.episodes.slice(6);
  const first = [await live(open.id), await live(asked.id), await live(silent.id)];
  await creator(
    x,
    "update app.episodes set state = 'scheduled', release_at = now() + interval '1 hour' where drama_id = $1 and state = 'draft'",
    [x.id],
  );
  const [a, b, c] = [
    await sent(rowsOf, open.id),
    await sent(rowsOf, asked.id),
    await sent(rowsOf, silent.id),
  ];
  for (const ready of [b, c]) assert.equal(await settle(ready), "ready");
  assert.deepEqual(
    [await live(asked.id), await live(silent.id)],
    first.slice(1),
    "a ready one waits for its creator",
  );
  await creator(x, "update app.episodes set media_id = $2 where id = $1", [asked.id, b.id]);
  await rowsOf(
    "update app.episodes set release_at = now() where drama_id = $1 and state = 'scheduled'",
    [x.id],
  );
  assert.equal(await releaseDue(worker, "w-test"), 3);
  assert.deepEqual(
    [await live(open.id), await live(asked.id), await live(silent.id)],
    [first[0], b.id, first[2]],
  );
  assert.equal(await settle(a), "ready", "its checks end after the release");
  assert.equal(
    await live(open.id),
    first[0],
    "the first file stays out until its creator says yes",
  );
  await creator(x, "update app.episodes set media_id = $2 where id = $1", [open.id, a.id]);
  assert.equal(await live(open.id), a.id);
});

test("VD-220.04 the switch itself moves no file, blocks no address and tells no running play to stop", async () => {
  const x = await seed();
  const [one] = x.episodes;
  const newer = await sent(rowsOf, one.id);
  assert.equal(await settle(newer), "ready");
  assert.equal(await live(one.id), newer.id);
  assert.deepEqual(await events(x.id), []);
  assert.deepEqual(
    await rowsOf("select name from app.edge_blocks where name = $1", [one.package]),
    [],
  );
  assert.deepEqual(
    await rowsOf("select at from app.episodes_gone where episode_id = $1", [one.id]),
    [],
  );
});

test("VD-220.07 the end of a conversion waits for a hide that has begun, and holds nothing that the hide needs", async () => {
  const x = await seed();
  const take = await sent(rowsOf, x.episodes[0].id);
  const hide = await adminOf();
  await hide.query("begin");
  await hide.query("select from app.dramas where id = $1 for update", [x.id]);
  let done = false;
  const end = settle(take).then((answer) => {
    done = true;
    return answer;
  });
  await wait(300);
  assert.equal(done, false, "it waits at the drama");
  const files = "select from app.media_assets where drama_id = $1 for update nowait";
  assert.equal((await hide.query(files, [x.id])).rowCount, 7, "and every file is free");
  await hide.query("commit");
  await hide.end();
  assert.equal(await end, "ready");
});
