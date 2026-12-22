// VD-220 at the edge: a play that runs ends on the file it began with, a new one gets the new file, and what was replaced leaves
// after seven days. The real pages, passes, purges and the block list, before the double of a supplier.
import assert from "node:assert/strict";
import { loadavg } from "node:os";
import { test } from "node:test";
import {
  ask,
  asWorker,
  built,
  read,
  rowOf,
  rowsOf,
  wait,
  worker,
} from "../../../db/test/drama-lab.ts";
import { FILES, get, putFiles, store } from "../../../db/test/edge-lab.ts";
import { creator, dramaA, grant, pass, sites, viewer } from "../../../db/test/play-lab.ts";
import {
  edgeHandlers,
  engine,
  openEdge,
  openPurge,
  hour,
  refusedAfter,
  seed,
  status,
} from "../../../db/test/purge-lab.ts";
import { sent, SETTLE, standOf } from "../../../db/test/replace-lab.ts";

const { retireReplaced } = await built("apps/worker/dist/src/retire.js");
const settle = async (/** @type {{ id: string }} */ { id }) =>
  (await asWorker(SETTLE, [id]))[0]?.answer;
const SEGMENTS = Array.from({ length: 8 }, (_, i) => `360/00${i}.m4s`);
/** A package in which every file says which package it belongs to. @param {string} folder */
const packed = async (folder) => {
  for (const name of ["master.m3u8", "360/index.m3u8", "360/init.mp4", ...SEGMENTS])
    await store.putJson(`${folder}${name}`, folder);
};

/** @typedef {typeof sites.bunny} Site */
/** @typedef {{ id: string, package: string }} Episode */
/** @typedef {{ id: string, episodes: [Episode, Episode, Episode, Episode, Episode, Episode, Episode] }} Drama */
/** @typedef {{ base: string, query: string, file: string }} Play */
/** @type {Drama} */
const long = dramaA;
/** The first episode as its shared page gives it. @param {Site} site @returns {Promise<Play>} */
async function free({ api }) {
  const page = await read(await ask(api, `GET /api/v1/public/dramas/${long.id}`));
  return page.episodes[0].play;
}
/** The seventh, which is locked, as a pass gives it. @param {Site} site @returns {Promise<Play>} */
async function locked({ api }) {
  const { file, passes, episodes } = await read(await pass(api, long.id, viewer));
  const { path } = episodes.find((/** @type {any} */ e) => e.number === 7);
  return { ...passes[0], base: [passes[0].base, path].join(""), file };
}
/** One play from its playlist to its last segment: the packages it was given files of, or the status it stopped at.
 * @param {Play} play */
async function played({ file, ...signed }) {
  const seen = new Set();
  for (const name of [file, "360/index.m3u8", "360/init.mp4", ...SEGMENTS]) {
    const answer = await get(signed, name);
    seen.add(answer.status === 200 ? answer.text : answer.status);
    await wait(400);
  }
  return [...seen];
}

/** A viewer who may play all of it, and a new video for the first and the seventh episode, ready but for its last step. */
async function prepared() {
  await grant(viewer, long.id);
  await rowsOf(
    "insert into app.handles (handle, channel_id) select 'c_replaced', channel_id from app.dramas where id = $1",
    [long.id],
  ); // a page needs the public name of its channel
  const [one, , , , , , seven] = long.episodes;
  const olds = [one, seven].map((e) => `p/${long.id}/${e.package}/`);
  const takes = [await sent(rowsOf, one.id), await sent(rowsOf, seven.id)];
  const news = takes.map((take) => `p/${long.id}/${take.package}/`);
  for (const folder of [...olds, ...news]) await packed(folder);
  return { takes, olds, news };
}

test("VD-220.04 of 200 plays over the moment of a switch none stops and none mixes two files, and new ones get the new file within 60 s", async () => {
  const { takes, olds, news } = await prepared();
  const stop = engine(edgeHandlers({ purge: openPurge(sites.bunny.env), store, pool: worker }));

  let switched = Infinity;
  const plays = Array.from({ length: 200 }, async (_, i) => {
    await wait(i * 80);
    const [from, site] = [Date.now(), i % 4 < 2 ? sites.bunny : sites.cloudfront];
    const seen = await played(await (i % 2 === 0 ? free : locked)(site));
    return { from, seen, at: i % 2 };
  });
  await wait(6000);
  for (const take of takes) assert.equal(await settle(take), "ready");
  switched = Date.now();
  const done = await Promise.all(plays);
  await stop();

  for (const { seen, at } of done) {
    assert.equal(seen.length, 1, `one package from the first file to the last: ${seen.join(" ")}`);
    assert.ok(seen[0] === olds[at] || seen[0] === news[at], String(seen[0]));
  }
  const late = done.filter(({ from, seen, at }) => from > switched && seen[0] === olds[at]);
  const last = Math.max(0, ...late.map(({ from }) => from - switched));
  const running = done.filter(({ from }) => from < switched && from > switched - 4400).length;
  console.log(
    JSON.stringify({ evidence: "VD-220.04", load: loadavg()[0], running, last_old_start_ms: last }),
  );
  assert.ok(running > 20, "plays were running at that moment");
  assert.ok(done.some(({ from, seen, at }) => from > switched && seen[0] === news[at]));
  assert.ok(
    last < 6000,
    "the API's own memory is five seconds; the edge and the phone keep a page fifty more at most",
  );
});

/** The whole address of one file of a package of this drama, good for an hour. @param {Drama} drama @param {string} folder */
const addressOf = (drama, folder) =>
  openEdge(sites.cloudfront.env)(`p/${drama.id}/${folder}/`, hour());
/** What viewers get at an address they were given. @param {Drama} drama @param {string} folder */
const at = (drama, folder) => status(addressOf(drama, folder), "master.m3u8");
const kept = async (/** @type {Drama} */ drama, /** @type {string | null} */ folder) =>
  (await store.list(`p/${drama.id}/${String(folder)}`)).length;
/** Replaces the video of an episode; its files and those of the new one lie in the store. @param {Drama} drama @param {Episode} episode */
async function replace(drama, episode) {
  const take = await sent(rowsOf, episode.id);
  for (const name of FILES)
    await store.putJson(`p/${drama.id}/${take.package}/${name}`, take.package);
  assert.equal(await settle(take), "ready");
  return take;
}
/** The clock of the seven days, turned on. Answers the id of the old video. @param {Episode} episode @param {string} time */
const ago = async (episode, time) =>
  (
    await rowOf(
      "update app.media_assets set replaced_at = now() - $2::interval where package = $1 returning id",
      [episode.package, time],
    )
  ).id;
/** The store and the edge do what the database ordered. */
async function carriedOut() {
  const open =
    "select from app.outbox_events where topic = 'edge.purge' and state <> 'done' and op_key not like '%:again'";
  const stop = engine(
    edgeHandlers({ purge: openPurge(sites.cloudfront.env), store, pool: worker }),
  );
  while ((await rowsOf(open)).length > 0) await wait(100);
  await stop();
}

test("VD-220.11 after seven days an old package leaves store and edge; one that a legal hold needs lies sealed at an address nobody knows", async () => {
  /** @type {Drama} */
  const x = await seed();
  await putFiles(x);
  const [young, old, held] = x.episodes;
  const news = [await replace(x, young), await replace(x, old), await replace(x, held)];
  await ago(young, "6 days 23 hours 59 minutes");
  await ago(old, "7 days 1 minute");
  const id = await ago(held, "8 days");
  await rowsOf(
    "insert into app.legal_holds (target_kind, target_id, reason, review_on, set_by) values ('episode', $1, 'order 12', current_date + 30, $2)",
    [held.id, creator.id],
  );
  for (const { package: folder } of [young, old, held]) assert.equal(await at(x, folder), 200);

  assert.equal(await retireReplaced(worker, "w-1"), 2);
  await carriedOut();
  assert.deepEqual([await at(x, young.package), await kept(x, young.package)], [200, FILES.length]);
  assert.notEqual(await at(x, old.package), 200, "refused at the edge");
  assert.equal(await kept(x, old.package), 0, "its folder is deleted");
  const sealed = await standOf(rowsOf, { id });
  assert.deepEqual([sealed.state, sealed.reason], ["rejected", "REPLACED"]);
  await refusedAfter(async () => (await at(x, held.package)) !== 200);
  assert.notEqual(sealed.package, held.package);
  assert.deepEqual([await kept(x, held.package), await kept(x, sealed.package)], [0, FILES.length]);
  for (const take of news) assert.equal(await at(x, take.package), 200, "the new ones play on");
  assert.equal(await retireReplaced(worker, "w-1"), 0, "nothing more to do while the hold stands");
});

test("VD-220.11 when the hold ends, the sealed copy goes too", async () => {
  /** @type {Drama} */
  const x = await seed();
  const [held] = x.episodes;
  await replace(x, held);
  const id = await ago(held, "8 days");
  await rowsOf("insert into app.media_jobs (asset_id, generation, state) values ($1, 1, 'done')", [
    id,
  ]);
  await rowsOf(
    "insert into app.legal_holds (target_kind, target_id, reason, review_on, set_by) values ('drama', $1, 'order 13', current_date + 30, $2)",
    [x.id, creator.id],
  );
  assert.equal(await retireReplaced(worker, "w-1"), 1);
  const sealed = await standOf(rowsOf, { id });
  await rowsOf("update app.legal_holds set ended_at = now() where target_id = $1", [x.id]);
  assert.equal(await retireReplaced(worker, "w-1"), 1);
  const after = await standOf(rowsOf, { id });
  assert.deepEqual([after.state, after.package], ["expired", null]);
  const job = await rowOf("select package from app.media_jobs where asset_id = $1", [id]);
  assert.equal(
    job.package,
    sealed.package,
    "the sweep of the packages nobody points at has its address",
  );
});

test("VD-220.07 an episode that is hidden after a new video is refused at both addresses, and no other one leaves the cache", async () => {
  /** @type {Drama} */
  const x = await seed();
  await putFiles(x);
  const [episode, other] = x.episodes;
  const take = await replace(x, episode);
  for (const folder of [episode.package, take.package, other.package])
    assert.equal(await at(x, folder), 200);
  await rowsOf("update app.episodes set held = true where id = $1", [episode.id]);
  await carriedOut();
  await refusedAfter(async () => (await at(x, episode.package)) !== 200);
  await refusedAfter(async () => (await at(x, take.package)) !== 200);
  const { stats } = sites.cloudfront.edge;
  const before = stats.reads;
  assert.equal(await at(x, other.package), 200);
  assert.equal(stats.reads, before, "it came from the cache");
});
