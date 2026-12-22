// VD-211: what a viewer hears from one episode to the next and from one language to the other: one loudness, the range of each
// episode kept, and the voice of a film with six channels still in front.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { test } from "node:test";
import { RATES, soundFile } from "../dist/src/media/ladder.js";
import { level } from "../dist/src/media/loudness.js";
import { ffmpeg, scratch } from "../dist/test/media/files.js";
import { heard, kinds, sound } from "../dist/test/media/voices.js";
import { several } from "../dist/test/media/several.js";

const root = await scratch("dramas");
/** What the worker makes of one uploaded sound: its two finished files, heard. @param {string} file @param {number} seconds */
async function finished(file, seconds) {
  const dir = `${file}.made`;
  await mkdir(dir);
  await level(file, { demuxer: "mov", seconds, audio: 0 }, { dir });
  return Promise.all(RATES.map((kbps) => heard(`${dir}/${soundFile(kbps)}`)));
}
/** The largest loudness less the smallest. @param {{ loudness: number }[]} all */
const spread = (all) =>
  Math.max(...all.map((h) => h.loudness)) - Math.min(...all.map((h) => h.loudness));

test(
  "VD-211 ten dramas of ten episodes: each drama within 1 LU, the range of each episode at most 3 LU smaller",
  { timeout: 600_000 },
  async () => {
    /** @type {Awaited<ReturnType<typeof finished>>[][]} */
    const dramas = Array.from({ length: 10 }, () => []);
    /** @type {number[]} */
    const lost = [];
    await several([...Array(100).keys()], async (i) => {
      const [drama, episode] = [Math.floor(i / 10), i % 10];
      const kind = kinds[(drama + episode) % 10] ?? "awb";
      const file = `${root}/d${i}.mov`;
      await sound(file, [kind, -27 + 2 * ((3 * episode + drama) % 10)], { seconds: 12 });
      const made = await finished(file, 12);
      dramas[drama]?.push(made);
      const { range } = await heard(file);
      lost.push(...made.map((after) => range - after.range));
    });
    const spreads = dramas.map((episodes) => spread(episodes.flat()));
    console.log(`spread of ten dramas: ${spreads.map((s) => s.toFixed(1)).join(" ")} LU`);
    console.log(`most range lost of ${lost.length}: ${Math.max(...lost).toFixed(1)} LU`);
    assert.equal(lost.length, 200);
    assert.ok(Math.max(...spreads) <= 1);
    assert.ok(Math.max(...lost) <= 3);
  },
);

test("VD-211 five episodes with three sound tracks each at -28, -16 and -6 LUFS: the languages lie under 1 LU apart", async () => {
  /** @type {number[]} */
  const gaps = [];
  await several([0, 1, 2, 3, 4], async (episode) => {
    const tracks = [-28, -16, -6].map(async (loudness, i) => {
      const from = await sound(`${root}/t${episode}-${i}.mov`, [
        kinds[(episode + i) % 5] ?? "awb",
        loudness,
      ]);
      return finished(from, 6);
    });
    gaps.push(spread((await Promise.all(tracks)).flat()));
  });
  console.log(`largest gap in five episodes: ${gaps.map((g) => g.toFixed(1)).join(" ")} LU`);
  assert.equal(gaps.length, 5);
  assert.ok(gaps.every((gap) => gap < 1));
});

/** A filter's result, heard. @param {string} file @param {string} filter */
async function part(file, filter) {
  const out = `${root}/${filter.replaceAll(/\W/gu, "_")}.wav`;
  await ffmpeg(`-i ${file} -af ${filter} ${out}`);
  return (await heard(out)).loudness;
}
test("VD-211 a film with six channels and speech only in the middle: the voice keeps its level, both sides are equal", async () => {
  const voice = await sound(`${root}/voice.mov`, ["slt", -14]);
  const hall = [5200, 6100, 7000, 7900].map((hz) => `0.03*sin(${2 * hz}*PI*t)`);
  const ROUND = `aevalsrc=${[...hall.slice(0, 2), 0, 0, ...hall.slice(2)].join("|")}:c=5.1`;
  const films = /** @type {const} */ ([
    ["alone", "anullsrc=cl=5.1"],
    ["hall", ROUND],
  ]);
  for (const [name, others] of films) {
    const film = `${root}/${name}.mov`;
    const mix = "[0]pan=5.1|FC=1.41*c0[v];[v][1]amix=2:normalize=0:duration=first";
    await ffmpeg(
      `-i ${voice} -f lavfi -i ${others} -filter_complex ${mix} -c:a aac -b:a 384k ${film}`,
    );
    const source = await part(film, "lowpass=4000:p=2,lowpass=4000:p=2");
    await finished(film, 6);
    for (const kbps of RATES) {
      const made = `${film}.made/${soundFile(kbps)}`;
      const got = await part(made, "lowpass=4000:p=2,lowpass=4000:p=2");
      console.log(`${name}: the voice at ${source} LUFS in the middle is at ${got} in stereo`);
      assert.ok(Math.abs(got - source) <= 2, `${source} became ${got}`);
      const [left, right] = [
        await part(made, "pan=mono|c0=c0"),
        await part(made, "pan=mono|c0=c1"),
      ];
      if (name === "alone") assert.ok(Math.abs(left - right) <= 0.1, `${left} and ${right}`);
    }
  }
});
