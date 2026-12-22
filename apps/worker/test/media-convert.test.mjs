// VD-210: five qualities on one key frame grid, never larger than the source, without a trace of where it was filmed.
import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import { test } from "node:test";
import { converted } from "../dist/test/media/converted.js";
import { clip, ffmpeg, run, save, scratch } from "../dist/test/media/files.js";
import { facts, interleaving, keyTimes, list, lufs, pictures } from "../dist/test/media/probe.js";

const root = await scratch("convert");
const TAG = "AI digitalsourcetype/trainedAlgorithmicMedia episode 0196f0aa";
/** The largest average of any one segment in kbit/s, sound included. @param {string} dir @param {number} w */
async function peak(dir, w) {
  const text = await readFile(list(dir, w), "utf8");
  const parts = [...text.matchAll(/#EXTINF:([\d.]+),\n(\S+)/g)];
  const sizes = await Promise.all(parts.map(([, , name]) => stat(`${dir}/${w}/${String(name)}`)));
  return Math.max(...sizes.map(({ size }, i) => (size * 8) / Number(parts[i]?.[1]) / 1000));
}

/** Everything a player relies on in one quality. @param {string} dir @param {{ w: number, h: number }} size */
async function checked(dir, { w, h }) {
  const about = await facts(list(dir, w), "v:0");
  const picture = `width=${w} height=${h} codec_name=h264 profile=High pix_fmt=yuv420p r_frame_rate=30/1 color_space=bt709 sample_aspect_ratio=1:1`;
  for (const want of picture.split(" ")) assert.ok(about.includes(want), `${w}: ${want}`);
  assert.ok(
    !about.some((line) => line.startsWith("rotation")),
    "the turn is applied, not passed on",
  );
  const sound = await facts(list(dir, w), "a:0");
  for (const want of ["codec_name=aac", "sample_rate=48000", "channels=2"])
    assert.ok(sound.includes(want), want);
}

test("VD-210 a phone video, turned by 90 degrees: five upright qualities, no trace of the place", async () => {
  const { dir, renditions, skipped } = await converted(`${root}/phone`, TAG, async (file) => {
    const flat = await clip(`${root}/flat.mp4`, { size: "1920x1080", rate: "60", seconds: 1 });
    await ffmpeg(
      `-display_rotation 90 -i ${flat} -c copy -metadata location=+28.61+77.20/ ${file}`,
    );
  });
  assert.deepEqual(
    renditions.map(({ w, h }) => `${w}x${h}`),
    ["270x480", "360x640", "540x960", "720x1280", "1080x1920"],
  );
  assert.deepEqual(skipped, []);
  for (const size of renditions) await checked(dir, size);
  const all = await Promise.all(
    (await readdir(`${dir}/270`)).map((f) => readFile(`${dir}/270/${f}`)),
  );
  assert.ok(!Buffer.concat(all).includes("28.61"), "the place is gone");
  for (const { w } of renditions)
    assert.ok((await readFile(`${dir}/${w}/init.mp4`)).includes(TAG), `${w} carries our AI tag`);
});

/** Rows and columns of the first picture that hold nothing brighter than black. @param {string} file @param {{ w: number, h: number }} size */
async function black(file, { w, h }) {
  const args = `-v error -i ${file} -frames:v 1 -pix_fmt gray -f rawvideo -`.split(" ");
  const { stdout } = await run("ffmpeg", args, { encoding: "buffer", maxBuffer: 2 ** 24 });
  assert.equal(stdout.length, w * h);
  const [rows, columns] = [new Uint8Array(h), new Uint8Array(w)];
  for (const [i, light] of stdout.entries()) {
    const [x, y] = [i % w, Math.floor(i / w)];
    rows[y] = Math.max(Number(rows[y]), light);
    columns[x] = Math.max(Number(columns[x]), light);
  }
  return [...rows, ...columns].filter((light) => light < 40).length;
}
test(
  "VD-210 3:4 and 10:16 keep their shape in five qualities: even sides, under 0.5 percent off, no bars",
  { timeout: 300_000 },
  async () => {
    for (const size of ["1080x1440", "1206x1930"]) {
      const { dir, renditions } = await converted(`${root}/${size}`, null, (file) =>
        clip(file, { size, seconds: 1, sound: null }),
      );
      const [width = 0, height = 0] = size.split("x").map(Number);
      assert.deepEqual(
        renditions.map(({ w }) => w),
        [270, 360, 540, 720, 1080],
      );
      for (const { w, h } of renditions) {
        const about = await facts(list(dir, w), "v:0");
        assert.ok(about.includes(`width=${w}`) && about.includes(`height=${h}`), `${size} at ${w}`);
        assert.deepEqual([w % 2, h % 2], [0, 0]);
        assert.ok(Math.abs((w * height) / (h * width) - 1) < 0.005, `${size} became ${w}x${h}`);
        assert.equal(await black(list(dir, w), { w, h }), 0, `${size} at ${w}`);
      }
    }
  },
);

test("VD-210 one grid for all: a key frame every 2 s, segments of 6 s, 270 with its sound under 320 kbit/s in each", async () => {
  const { dir, seen, renditions } = await converted(`${root}/busy`, TAG, (file) =>
    clip(file, {
      size: "540x960",
      picture: "testsrc2",
      seconds: 8,
      out: "-vf noise=alls=60:allf=t -c:v libx264 -preset ultrafast -c:a aac",
    }),
  );
  for (const told of seen) {
    assert.ok(told.every((share, i) => share >= (told[i - 1] ?? 0) && share <= 1));
    assert.ok(told.filter((share) => share > 0 && share < 0.9).length > 1, `moves: ${told.join()}`);
  }
  /** @type {Record<number, number>} */
  const most = { 270: 320, 360: 600, 540: 1200 };
  for (const { w } of renditions) {
    assert.deepEqual(await keyTimes(list(dir, w)), [0, 2, 4, 6]);
    assert.equal(await pictures(list(dir, w)), 240);
    assert.deepEqual((await readFile(list(dir, w), "utf8")).match(/#EXTINF:[\d.]+/g), [
      "#EXTINF:6.000000",
      "#EXTINF:2.000000",
    ]);
    const got = await peak(dir, w);
    assert.ok(got <= Number(most[w]), `${w}: ${got.toFixed(0)} of ${String(most[w])} kbit/s`);
  }
  assert.ok(Math.abs((await lufs(`${dir}/360`)) + 14) <= 1, "the level reaches the file");
});

test("VD-214 picture and sound lie in turns, so a play starts after the first bytes and not after the whole file", async () => {
  for (const w of [270, 360, 540]) {
    const init = await readFile(`${root}/busy/${w}/init.mp4`);
    for (const name of ["000.m4s", "001.m4s"]) {
      const part = await readFile(`${root}/busy/${w}/${name}`);
      const file = await save(`${root}/part.mp4`, Buffer.concat([init, part]));
      const { behind, start } = await interleaving(file);
      assert.ok(behind <= 1, `${w}/${name}: sound ${behind.toFixed(2)} s behind the picture`);
      assert.ok(w > 360 || start < 150_000, `${w}/${name}: ${start} bytes before the first sound`);
    }
  }
});

test("VD-210 a small silent source: nothing larger than itself, and the left-out qualities are named", async () => {
  const { dir, renditions, skipped } = await converted(`${root}/small`, TAG, (file) =>
    clip(file, { size: "480x854", rate: "25", seconds: 4, sound: null }),
  );
  assert.deepEqual(
    renditions.map(({ w }) => w),
    [270, 360],
  );
  assert.deepEqual(skipped, [540, 720, 1080]);
  assert.deepEqual(await facts(list(dir, 360), "a:0"), []);
  assert.ok((await facts(list(dir, 360), "v:0")).includes("r_frame_rate=25/1"));
  assert.deepEqual(await keyTimes(list(dir, 360)), [0, 2]);
});

test("VD-210 a bright HDR picture becomes an ordinary one of sane brightness", async () => {
  const { dir } = await converted(`${root}/hdr`, TAG, (file) =>
    clip(file, {
      seconds: 1,
      out: "-pix_fmt yuv420p10le -c:v libx265 -preset ultrafast -x265-params log-level=none:colorprim=bt2020:transfer=smpte2084:colormatrix=bt2020nc -color_trc smpte2084 -color_primaries bt2020 -colorspace bt2020nc -c:a aac",
    }),
  );
  const about = await facts(list(dir, 360), "v:0");
  assert.ok(about.includes("color_transfer=bt709") && about.includes("pix_fmt=yuv420p"));
  await ffmpeg(`-i ${list(dir, 360)} -frames:v 1 -vf scale=1:1,format=gray -f rawvideo ${dir}/dot`);
  const [level = 0] = await readFile(`${dir}/dot`);
  assert.ok(level > 40 && level < 220, `level ${level}`);
});

test("VD-210 a trimmed video is converted, not called damaged", async () => {
  const { renditions } = await converted(`${root}/cut`, null, async (file) => {
    const long = await clip(`${root}/long.mp4`, {
      seconds: 8,
      out: "-c:v libx264 -preset ultrafast -g 60 -c:a aac",
    });
    await ffmpeg(`-ss 1.5 -i ${long} -t 4 -c copy ${file}`);
  });
  assert.equal(renditions.length, 2);
});

test("VD-216 sound that changes its format on the way moves no picture", async () => {
  const at = `${root}/two-sounds`;
  await ffmpeg(
    `-f lavfi -i sine=sample_rate=44100 -t 6 -ac 1 -write_xing 0 -id3v2_version 0 ${at}-1.mp3`,
  );
  await ffmpeg(
    `-f lavfi -i sine=sample_rate=48000 -t 6 -ac 2 -write_xing 0 -id3v2_version 0 ${at}-2.mp3`,
  );
  await save(
    `${at}.mp3`,
    Buffer.concat([await readFile(`${at}-1.mp3`), await readFile(`${at}-2.mp3`)]),
  );
  // The picture grows brighter by one step in every second.
  const steps =
    "color=black:size=36x64:rate=30,format=yuv420p,geq=lum=40+12*floor(T+0.5):cb=128:cr=128,scale=360:640";
  const { dir } = await converted(at, null, (file) =>
    ffmpeg(
      `-f lavfi -i ${steps} -i ${at}.mp3 -t 12 -c:v libx264 -preset ultrafast -c:a copy -f matroska ${file}`,
    ),
  );
  assert.equal(await pictures(list(dir, 360)), 360);
  const row = "crop=iw:ih/5:0:0,scale=9:1:flags=area,format=gray";
  await ffmpeg(`-i ${dir}/sheet-01.png -vf ${row} -f rawvideo ${dir}/row`);
  const tiles = [...(await readFile(`${dir}/row`))].slice(0, 6);
  assert.ok(
    tiles.every((grey, i) => i === 0 || grey > Number(tiles[i - 1]) + 10),
    tiles.join(" "),
  );
});
