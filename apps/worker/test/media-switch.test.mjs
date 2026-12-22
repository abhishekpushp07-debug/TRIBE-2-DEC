// VD-313.07: a phone that changes the size takes the next segment from another folder, with that folder's start file. Every pair
// of the five sizes is joined at the border of two segments and decoded, as a player does it.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { before, test } from "node:test";
import { converted } from "../dist/test/media/converted.js";
import { ffmpeg, run, save, scratch } from "../dist/test/media/files.js";
import { soundTimes, times } from "../dist/test/media/probe.js";

const WIDTHS = [270, 360, 540, 720, 1080];
const [RATE, SAMPLES] = [30, 1024];
const root = await scratch("switch");
const dir = `${root}/one`;
/** @typedef {{ pictures: number[], sound: number[], colours: Buffer, adts: Buffer }} Part one segment of one size, decoded */
/** @type {Map<string, Part>} */
const parts = new Map();
/** @param {number} w @param {number} n */
function part(w, n) {
  const one = parts.get(`${w}/${n}`);
  assert.ok(one, `${w}/${n} is there`);
  return one;
}

/** @param {string} file @param {string} args */
async function out(file, args) {
  const all = ["-v", "error", "-i", file, ...args.split(" "), "-"];
  return (await run("ffmpeg", all, { encoding: "buffer", maxBuffer: 2 ** 26 })).stdout;
}
/** @param {number} w @param {number} n @returns {Promise<Part>} */
async function read(w, n) {
  const names = [`${dir}/${w}/init.mp4`, `${dir}/${w}/00${n}.m4s`];
  const file = await save(
    `${root}/${w}-${n}.mp4`,
    Buffer.concat(await Promise.all(names.map((name) => readFile(name)))),
  );
  return {
    pictures: await times(file),
    sound: await soundTimes(file),
    colours: await out(
      file,
      "-an -vf scale=90:160:flags=area,scale=4:4:flags=area,format=yuv444p -fps_mode passthrough -f rawvideo",
    ),
    adts: await out(file, "-vn -c:a copy -f adts"),
  };
}
before(
  async () => {
    // Every picture has a brightness of its own, so that one too many or too few shows; the colours differ from place to place.
    const picture =
      "color=black:size=36x64:rate=30,format=yuv444p,geq=lum=40+5*mod(N\\,30)+X:cb=90+Y:cr=170-2*X,scale=1080:1920,format=yuv420p";
    await converted(dir, null, (file) =>
      ffmpeg(
        `-f lavfi -i ${picture} -f lavfi -i sine=frequency=441:sample_rate=48000 -t 12 -c:v libx264 -preset ultrafast -crf 10 -c:a pcm_s16le ${file}`,
      ),
    );
    for (const w of WIDTHS) for (const n of [0, 1]) parts.set(`${w}/${n}`, await read(w, n));
  },
  { timeout: 300_000 },
);
const pairs = WIDTHS.flatMap((from) =>
  WIDTHS.filter((to) => to !== from).map((to) => ({ from, to })),
);

test("VD-313.07 20 of 20 changes between two sizes: no picture missing, double or black, and the same colours", () => {
  assert.equal(pairs.length, 20);
  for (const { from, to } of pairs) {
    const [a, b] = [part(from, 0), part(to, 1)];
    const [first = 0] = a.pictures;
    const seen = [...a.pictures, ...b.pictures].map((at) => Math.round((at - first) * RATE));
    assert.deepEqual(
      seen,
      Array.from({ length: 12 * RATE }, (_, i) => i),
      `${from} to ${to}`,
    );
    // What the new size shows is what the old one would have shown at the same moment.
    const [shown, old] = [b.colours, part(from, 1).colours];
    assert.equal(shown.length, 6 * RATE * 48);
    const most = Math.max(...shown.map((level, i) => Math.abs(level - Number(old[i]))));
    assert.ok(most <= 3, `${from} to ${to}: brightness or colour is off by ${most} of 255`);
  }
});

test("VD-313.07 20 of 20 changes between two sizes: the sound goes on with a gap of 0 samples and without a click", async () => {
  for (const { from, to } of pairs) {
    const [a, b] = [part(from, 0), part(to, 1)];
    const starts = [...a.sound, ...b.sound].map((at) => Math.round(at * 48_000));
    const gaps = starts.slice(1).map((at, i) => at - Number(starts[i]) - SAMPLES);
    assert.deepEqual(
      gaps.filter((gap) => gap !== 0),
      [],
      `${from} to ${to}`,
    );
    const file = await save(`${root}/joined.aac`, Buffer.concat([a.adts, b.adts]));
    const pcm = await out(file, "-ac 1 -f s16le");
    const wave = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length / 2);
    assert.ok(wave.length >= starts.length * SAMPLES - SAMPLES, `${wave.length} samples`);
    // A tone climbs by the same steepest step in every wave: a click is a steeper one.
    const steps = wave.subarray(1).map((level, i) => Math.abs(level - Number(wave[i])));
    const join = a.sound.length * SAMPLES;
    const calm = Math.max(...steps.subarray(48_000, 96_000));
    const near = Math.max(...steps.subarray(join - 3 * SAMPLES, join + 3 * SAMPLES));
    assert.ok(near <= 1.05 * calm, `${from} to ${to}: a step of ${near}, elsewhere ${calm}`);
  }
});
