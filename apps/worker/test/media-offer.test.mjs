// VD-214 to VD-216: the covers a creator can choose from, the pictures under the seek bar, and the first bytes of a play.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { finish } from "../dist/src/media/finish.js";
import { converted } from "../dist/test/media/converted.js";
import { clip, save, scratch } from "../dist/test/media/files.js";
import { judged, threeScenes } from "../dist/test/media/judged.js";
import { firstPicture } from "../dist/test/media/probe.js";

const root = await scratch("offer");
const one = await judged(await threeScenes(`${root}/one`));
const done = await finish(one);
/** @param {string} name */
const text = (name) => readFile(`${one.dir}/${name}`, "utf8");

test("VD-215 three sharp pictures from three scenes, none near a marked second, none without a judge", async () => {
  assert.equal(done.manifest.posters.length, 3);
  const scenes = one.posters.map((ms) => [4000, 7000, 11_000].findIndex((end) => ms < end));
  assert.deepEqual(scenes, [0, 1, 2], String(one.posters));
  // The bars of the last scene begin with a light grey corner: a judge that doubts exactly those pictures.
  const doubt = (/** @type {Uint8Array} */ rgb) =>
    new Set(rgb.subarray(0, 30)).size < 3 ? 0.5 : 0;
  const { verdict, posters } = await judged(one, doubt);
  assert.ok(
    verdict.marked.length > 4 && verdict.marked.every((ms) => ms >= 6900),
    String(verdict.marked),
  );
  assert.ok(posters.length > 0 && posters.every((ms) => ms < 6000), String(posters));
  assert.deepEqual((await judged(one, () => Number.NaN)).posters, [], "no judge, no offer");
  const dark = await converted(`${root}/dark`, null, (file) =>
    clip(file, {
      picture: "nullsrc",
      sound: null,
      out: "-vf geq=lum=16:cb=128:cr=128 -c:v libx264 -preset ultrafast",
    }),
  );
  assert.deepEqual((await judged(dark)).posters, [], "nothing to offer from a black film");
});

test("VD-216 the seek preview: a picture every 2 s, small, and the times lead to the right place", async () => {
  const cues = [
    ...(await text("strip.vtt")).matchAll(
      /^(\S+) --> (\S+)\n(strip-\d\d\.jpg)#xywh=(\d+),(\d+),(\d+),(\d+)$/gm,
    ),
  ];
  assert.equal(cues.length, 6);
  assert.deepEqual(cues[5]?.slice(1), [
    "00:00:10.000",
    "00:00:11.000",
    "strip-01.jpg",
    "600",
    "0",
    "120",
    "214",
  ]);
  assert.ok(Number(done.files["strip-01.jpg"]?.[0]) < 100_000);
});

test("VD-214 the first picture at 360 needs under 100 KB", async () => {
  const [init, first] = [
    await readFile(`${one.dir}/360/init.mp4`),
    await readFile(`${one.dir}/360/000.m4s`),
  ];
  await save(`${root}/start.mp4`, Buffer.concat([init, first]));
  const bytes =
    (await firstPicture(`${root}/start.mp4`)) +
    (await text("master.m3u8")).length +
    (await text("360/index.m3u8")).length;
  console.log(`bytes until the first picture at 360: ${bytes}`);
  assert.ok(bytes < 100_000);
});
