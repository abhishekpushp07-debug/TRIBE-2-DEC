// VD-217.08, VD-217.11: from the save to a guest's phone, with the real worker process and the store's double.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  captions,
  door,
  onAir,
  scene,
  seconds,
  settled,
  signed,
  pack,
  playOf,
  srt,
  start,
  store,
  talk,
  told,
  MASTER,
} from "../../../db/test/caption-lab.ts";
import { admin, asWorker, rowOf, uuid } from "../../../db/test/drama-lab.ts";
import { until } from "../../../db/test/outbox-kit.ts";

/** @typedef {import("../../../db/test/caption-lab.ts").OnAir} OnAir */
/** @typedef {import("../../../db/test/caption-lab.ts").Place} Place */
/** Everything an earlier play may still ask for. @param {OnAir} now */
async function filesOf({ base, file }) {
  const names = (await store.list(base)).map(({ key }) => key);
  assert.ok(names.includes(base + file));
  return Object.fromEntries(
    await Promise.all(names.map(async (key) => [key, await store.text(key)])),
  );
}
/** The language's usual file, saved for the first time. @param {Place} place @param {string} language */
async function put(place, language) {
  const made = await captions(place, `PUT /${language}`, { body: srt(talk(language)) });
  assert.deepEqual(told(made), [200, "unchecked"]);
}
/** Video files that were written since the call with this number. @param {number} from */
const videos = (from) =>
  door.calls.slice(from).filter((call) => /^PUT .*\.(?:m4s|mp4|jpg)/u.test(call));
/** The whole way to a phone, at its slowest: what a save took to the API's answer, and how long caches may keep the old one. */
const inTime = (/** @type {number} */ took, /** @type {OnAir} */ { kept }) => {
  assert.ok(took + kept < 60, `${took.toFixed(1)} s and at most ${kept} s in caches`);
};

test("VD-217.08 one line of a live track is changed twenty times: on phones in time, under a new name, without a video file", async (t) => {
  start(t);
  const place = await scene();
  await put(place, "hi");
  await seconds(place, ({ texts }) => "hi" in texts);
  const first = await onAir(place);
  const before = await filesOf(first);
  const calls = door.calls.length;
  const names = new Set([first.file]);
  let longest = 0;
  for (let i = 1; i <= 20; i++) {
    const line = { number: 12, text: `बारहवीं पंक्ति, ${i}. बार` };
    const made = await captions(place, "PATCH /hi", { match: i, body: { lines: [line] } });
    assert.equal(made.status, 200);
    const took = await seconds(place, ({ texts }) => texts.hi?.includes(line.text) === true);
    longest = Math.max(longest, took);
    names.add((await onAir(place)).file);
  }
  t.diagnostic(
    `slowest change at the API after ${longest.toFixed(1)} s, then at most ${first.kept} s`,
  );
  inTime(longest, first);
  assert.equal(names.size, 21);
  assert.deepEqual(videos(calls), []);
  const after = await filesOf(first);
  assert.deepEqual({ ...after, ...before }, after, "a running play finds every file as it was");
});

test("VD-217.08 the playlist names the captions once, its qualities stay, and each file goes out for ever under its name", async (t) => {
  start(t);
  await signed("ta");
  const place = await scene();
  assert.equal((await onAir(place)).file, "master.m3u8");
  for (const language of ["hi", "ta"]) await put(place, language);
  await seconds(place, ({ texts }) => Object.keys(texts).length === 2);
  const { base, playlist } = await onAir(place);
  const without = playlist.replaceAll(/#EXT-X-MEDIA:.*\n|,SUBTITLES="[^"]*"/gu, "");
  assert.equal(without, MASTER);
  assert.equal(playlist.match(/,SUBTITLES="/gu)?.length, 2);
  // The row lists what the store holds, so that a second copy of the package is complete.
  const row = await rowOf("select files, manifest from app.media_assets where episode_id = $1", [
    place.episode,
  ]);
  const listed = Object.keys(row.files).map((name) => base + name);
  assert.deepEqual(new Set(listed), new Set((await store.list(base)).map(({ key }) => key)));
  assert.deepEqual(row.manifest.captions, ["hi", "ta"]);
});

test("VD-217.11 a removed track is gone from the phones' menu in time and the others stay", async (t) => {
  start(t);
  const place = await scene();
  for (const language of ["hi", "en"]) await put(place, language);
  await seconds(place, ({ texts }) => Object.keys(texts).length === 2);
  await captions(place, "DELETE /hi", { match: 1 });
  const took = await seconds(place, ({ texts }) => !("hi" in texts));
  const now = await onAir(place);
  inTime(took, now);
  assert.deepEqual(Object.keys(now.texts), ["en"]);
  await captions(place, "DELETE /en", { match: 1 });
  await seconds(place, ({ file }) => file === "master.m3u8");
});

test("VD-217.08 captions saved before the video go out with it, and a new video of the episode gets them too", async (t) => {
  start(t);
  const place = await scene({ released: 0, drafts: 1 });
  const video = "update app.episodes set media_id = $2 where id = $1";
  const { media_id: first } = await rowOf("select media_id from app.episodes where id = $1", [
    place.episode,
  ]);
  await admin.query(video, [place.episode, null]);
  await put(place, "hi");
  await settled(place);
  await asWorker(video, [place.episode, first]);
  const menu = "select manifest -> 'captions' as captions from app.media_assets where id = $1";
  const ready = async () => (await rowOf(menu, [first])).captions?.length === 1;
  assert.ok(await until(ready), "beside the video before it is out");
  await admin.query(
    "update app.episodes set state = 'published', published_at = now() where id = $1",
    [place.episode],
  );
  const { base, texts } = await onAir(place);
  assert.deepEqual(Object.keys(texts), ["hi"]);
  const name = uuid().replaceAll("-", "");
  const { id: second } = await rowOf(
    `insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest, duration_ms)
       select owner_id, drama_id, episode_id, kind, bytes, checksums, 'm/' || $2, state, sha256, $2, digest, '{"v": 1}', duration_ms
       from app.media_assets where id = $1 returning id`,
    [first, name],
  );
  await pack(place.drama, name);
  await asWorker(video, [place.episode, second]);
  assert.ok(await until(async () => (await playOf(place)).base !== base), "the new video is out");
  await seconds(place, (then) => "hi" in then.texts);
});
