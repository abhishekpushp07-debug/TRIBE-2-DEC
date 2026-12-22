// VD-211: a steady tone, played as a player plays it: segment after segment from changing qualities, episode after episode.
import assert from "node:assert/strict";
import { appendFile, readFile, writeFile } from "node:fs/promises";
import { test } from "node:test";
import { converted } from "../dist/test/media/converted.js";
import { ffmpeg, scratch } from "../dist/test/media/files.js";
import { sound } from "../dist/test/media/sounds.js";
import { several } from "../dist/test/media/several.js";

const HZ = 440;
const FRAME = 1024; // samples of one AAC frame
const root = await scratch("click");
/** The loudness and the length of each upload, and the quality its player takes for each segment. */
const EPISODES = [
  { level: -28, seconds: 29.6, played: [360, 360, 540, 540, 540] },
  { level: -16, seconds: 30, played: [540, 270, 270, 720, 720] },
  { level: -6, seconds: 28.3, played: [720, 720, 720, 1080, 1080] },
];
/** The left side of what a player sends to the speaker: one decoder for all segments, heard from the first picture on; the
 * frame before that only fills the decoder. @param {string} dir @param {number[]} played */
async function heardFrom(dir, played) {
  for (const [i, w] of played.entries()) {
    const file = (/** @type {string} */ name) => readFile(`${dir}/${w}/${name}`);
    const segment = [await file("init.mp4"), await file(`00${i}.m4s`)];
    await writeFile(`${dir}/part.mp4`, Buffer.concat(segment));
    await ffmpeg(`-i ${dir}/part.mp4 -map 0:a -c copy ${dir}/part.aac`);
    await appendFile(`${dir}/played.aac`, await readFile(`${dir}/part.aac`));
  }
  await ffmpeg(`-i ${dir}/played.aac -af pan=mono|c0=c0 -f f32le ${dir}/played.pcm`);
  const pcm = await readFile(`${dir}/played.pcm`);
  return new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4).subarray(FRAME);
}

test(
  "VD-211 a steady tone through 15 segments, 4 changes of quality and 3 episodes has no click and no gap",
  { timeout: 400_000 },
  async () => {
    /** @type {Float32Array[]} */
    const waves = [];
    await several(EPISODES, async ({ level, seconds, played }, i) => {
      const from = await sound(`${root}/tone${i}.mov`, ["tone", level], { seconds });
      const { dir } = await converted(`${root}/e${i}`, null, (file) =>
        ffmpeg(
          `-f lavfi -i color=gray:size=1080x1920:rate=24 -i ${from} -shortest -c:v libx264 -preset ultrafast -c:a copy ${file}`,
        ),
      );
      waves[i] = await heardFrom(dir, played);
    });
    const all = EPISODES.flatMap(({ played }) => played);
    assert.equal(all.length, 15);
    assert.equal(all.filter((w, i) => i > 0 && w !== all[i - 1]).length, 4);

    const wave = Float32Array.from(waves.flatMap((part) => [...part]));
    let top = 0;
    for (const x of wave) top = Math.max(top, Math.abs(x));
    /** What a sample differs from what the two before it say of a tone. */
    const turn = 2 * Math.cos((2 * Math.PI * HZ) / 48_000);
    let jump = 0;
    let quiet = 0;
    let gap = 0;
    for (let i = 2; i < wave.length; i++) {
      const [a = 0, b = 0, c = 0] = wave.subarray(i - 2, i + 1);
      jump = Math.max(jump, Math.abs(c - turn * b + a) / top);
      quiet = Math.abs(c) < top / 2 ? quiet + 1 : 0;
      gap = Math.max(gap, quiet);
    }
    console.log(
      `largest jump ${(100 * jump).toFixed(3)} percent, longest gap ${(gap / 48).toFixed(1)} ms`,
    );
    assert.ok(jump < 0.01, `a jump of ${jump}`);
    assert.ok(gap / 48 < 20, `a gap of ${gap / 48} ms`);
  },
);
