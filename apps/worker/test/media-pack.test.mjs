// VD-212 to VD-216: what a finished package holds, how it proves itself, and what a player can start from.
import assert from "node:assert/strict";
import { copyFile, readFile, writeFile } from "node:fs/promises";
import { before, test } from "node:test";
import * as pack from "../dist/src/media/pack.js";
import { finish } from "../dist/src/media/finish.js";
import { shows } from "../dist/src/media/same.js";
import { folderStore } from "../dist/src/media/store.js";
import { clip, converted, judged, save, scratch, threeScenes } from "../dist/test/media/judged.js";

const root = await scratch("pack");
/** @type {Awaited<ReturnType<typeof judged>>} */
let one;
/** @type {Awaited<ReturnType<typeof finish>>} */
let done;
before(async () => {
  one = await judged(await threeScenes(`${root}/one`));
  done = await finish(one);
});
/** @param {string} name */
const text = (name) => readFile(`${one.dir}/${name}`, "utf8");

test("VD-210 the main playlist starts with 540 and tells the measured rates, sizes and codecs", async () => {
  const lines = (await text("master.m3u8")).trim().split("\n");
  assert.deepEqual(
    lines.filter((l) => !l.startsWith("#")),
    ["540/index.m3u8", "270/index.m3u8", "360/index.m3u8"],
  );
  const first = lines.find((l) => l.startsWith("#EXT-X-STREAM-INF")) ?? "";
  for (const want of [
    /RESOLUTION=540x960/,
    /CODECS="avc1\.6400[0-9a-f]{2},mp4a\.40\.2"/,
    /FRAME-RATE=30\.000/,
  ])
    assert.match(first, want);
  const told = Number(/AVERAGE-BANDWIDTH=(\d+)/.exec(first)?.[1]);
  const { bytes } = done.manifest.renditions.find(({ w }) => w === 540) ?? { bytes: 0 };
  assert.ok(Math.abs((bytes * 8) / 11 / told - 1) < 0.1, `${told} against ${bytes} bytes`);
  assert.ok(Number(/[:,]BANDWIDTH=(\d+)/.exec(first)?.[1]) >= told);
});

test("VD-212 the public list holds only what a phone needs, and the record names every file", () => {
  const { manifest, files, digest } = done;
  assert.deepEqual(Object.keys(manifest).sort(), [
    "captions",
    "duration_ms",
    "height",
    "loudness",
    "posters",
    "renditions",
    "silent",
    "skipped",
    "strip",
    "v",
    "width",
  ]);
  assert.deepEqual(Object.keys(manifest.renditions[0] ?? {}).sort(), [
    "bytes",
    "codecs",
    "h",
    "kbps",
    "w",
  ]);
  assert.deepEqual([manifest.width, manifest.height, manifest.skipped], [540, 960, [720, 1080]]);
  const names = Object.keys(files);
  assert.equal(names.length, 1 + 3 * 4 + manifest.posters.length + 2);
  for (const [bytes, sha] of Object.values(files))
    assert.ok(bytes > 0 && /^[0-9a-f]{64}$/.test(sha));
  assert.equal(digest, pack.digestOf(files));
  const fewer = Object.fromEntries(Object.entries(files).slice(1));
  assert.notEqual(digest, pack.digestOf(fewer));
});

test("VD-212 playlists name only files of their own quality, by short names, and all of them", async () => {
  for (const w of [270, 360, 540]) {
    const named = (await text(`${w}/index.m3u8`)).match(/^\d+\.m4s$|(?<=URI=")[^"]+/gm);
    const own = Object.keys(done.files).filter((name) => name.startsWith(`${w}/`));
    assert.deepEqual(
      [...(named ?? []), "index.m3u8"].map((name) => `${w}/${name}`).sort(),
      own.sort(),
    );
  }
  const all = [await text("master.m3u8"), await text("360/index.m3u8"), await text("strip.vtt")];
  assert.ok(!/https?:|^\/|\.\./m.test(all.join("\n")), "a web player reads them from any address");
});

test("VD-213 a store that loses, cuts or changes one file is found out", async () => {
  const good = folderStore(`${root}/store`);
  const place = { store: good, folder: "p/d/a/", dir: one.dir };
  await pack.send(place, done.files);
  await pack.confirm(place, done.files);
  const victim = `${root}/store/p/d/a/360/001.m4s`;
  const bytes = await readFile(victim);
  const changed = Buffer.from(bytes);
  changed[900] = Number(changed[900]) ^ 1;
  for (const [why, now] of /** @type {const} */ ([
    ["cut", bytes.subarray(1)],
    ["changed", changed],
  ])) {
    await save(victim, now);
    await assert.rejects(pack.confirm(place, done.files), /360\/001\.m4s/, why);
  }
  await save(victim, bytes);
  await save(`${root}/store/p/d/a/extra.m4s`, "x");
  await assert.rejects(pack.confirm(place, done.files), /extra\.m4s/);
  await good.remove("p/d/a/");
  await assert.rejects(pack.confirm(place, done.files), /missing/);
});

test("VD-221 a quality that shows anything but the judged pictures is refused", async () => {
  assert.equal(await shows(one), true);
  const part = `${one.dir}/540/001.m4s`;
  const [own, start] = [await readFile(part), await readFile(`${one.dir}/540/000.m4s`)];
  await copyFile(`${one.dir}/540/000.m4s`, part);
  assert.equal(await shows(one), false, "another scene in one segment of one quality");
  await writeFile(part, own);
  const other = await converted(`${root}/other`, null, (file) =>
    clip(file, { size: "540x960", seconds: 7, picture: "smptehdbars" }),
  );
  await copyFile(`${other.dir}/540/000.m4s`, `${one.dir}/540/000.m4s`);
  assert.equal(await shows(one), false, "a segment of another episode with the same time");
  await writeFile(`${one.dir}/540/000.m4s`, start);
  assert.equal(await shows(one), true);
});

test("VD-206 after a stop no new upload begins, and one that runs is not left behind", async () => {
  const stop = new AbortController();
  let [begun, ended] = [0, 0];
  const store = {
    ...folderStore(`${root}/stopped`),
    put: async () => {
      begun++;
      stop.abort();
      await new Promise((ok) => setTimeout(ok, 50));
      ended++;
    },
  };
  const names = Array.from({ length: 40 }, (_, i) => [`360/${i}.m4s`, [1, "x"]]);
  const place = { store, folder: "p/a/b/", dir: one.dir, signal: stop.signal };
  const end = await pack.send(place, Object.fromEntries(names)).then(() => "sent", String);
  assert.match(end, /abort/i);
  assert.ok(begun < 10 && begun === ended, `${begun} begun, ${ended} ended`);
});
