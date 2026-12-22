// VD-211: uploads from -29 to -5 LUFS end at one loudness in every quality, with no peak over -1 dB after AAC; a quieter one
// is lifted by 15 dB at most and named.
import assert from "node:assert/strict";
import { test } from "node:test";
import { converted } from "../dist/test/media/converted.js";
import { ffmpeg, scratch } from "../dist/test/media/files.js";
import { list } from "../dist/test/media/probe.js";
import { heard, kinds, sound } from "../dist/test/media/voices.js";
import { several } from "../dist/test/media/several.js";

const root = await scratch("loudness");
/** @typedef {import("../dist/test/media/voices.js").Kind} Kind */

/** A still picture of full size with a sound, through the whole conversion. @param {string} name @param {string} from */
const episode = (name, from) =>
  converted(`${root}/${name}`, null, (file) =>
    ffmpeg(
      `-f lavfi -i color=gray:size=1080x1920:rate=24 -i ${from} -shortest -c:v libx264 -preset ultrafast -c:a copy ${file}`,
    ),
  );
/** The meter's words on each of the five qualities. @param {string} dir */
const five = (dir) => Promise.all([270, 360, 540, 720, 1080].map((w) => heard(list(dir, w))));

/** Every kind at three levels between -29 and -5 LUFS; only a dense sound can be louder than -11. */
const DENSE = /** @type {const} */ (["music", "street", "drums", "over music", "tone"]);
/** @type {[Kind, number][]} */
const MIXED = Array.from({ length: 30 }, (_, i) => {
  const level = -29 + (i * 24) / 29;
  return [(level > -11 ? DENSE[i % DENSE.length] : kinds[i % kinds.length]) ?? "awb", level];
});
/** Quiet voices with bangs as loud as a file can hold. @type {[Kind, number][]} */
const BANGED = Array.from({ length: 10 }, (_, i) => [kinds[i % 6] ?? "awb", -29 + i]);

/** @type {{ before: import("../dist/test/media/voices.js").Heard, after: Awaited<ReturnType<typeof five>> }[]} */
const forty = [];
test(
  "VD-211 forty mixed sounds from -29 to -5 LUFS, ten of them quiet with full peaks: all within 1 LU of -14 in five qualities",
  { timeout: 900_000 },
  async () => {
    await several([...MIXED, ...BANGED], async (about, i) => {
      const from = await sound(`${root}/s${i}.mov`, about, { bangs: i >= MIXED.length });
      const { dir } = await episode(`e${i}`, from);
      forty[i] = { before: await heard(from), after: await five(dir) };
    });
    for (const [i, { before, after }] of forty.entries())
      console.log(
        `${i}: ${before.loudness} LUFS, peak ${before.peak} -> ${after.map((a) => a.loudness).join(" ")}`,
      );
    assert.equal(forty.length, 40);
    assert.ok(forty.every(({ before }) => before.loudness >= -29.5 && before.loudness <= -4.5));
    assert.ok(forty.slice(30).every(({ before }) => before.loudness < -17 && before.peak > -1.5));
    const far = forty.flatMap(({ after }) => after.map((a) => Math.abs(a.loudness + 14)));
    assert.equal(far.length, 200);
    assert.ok(Math.max(...far) <= 1, `${Math.max(...far)} LU off`);
  },
);

test("VD-211 the same forty sounds: none of the 200 true peaks is over -1 dB", () => {
  const peaks = forty.flatMap(({ after }) => after.map(({ peak }) => peak));
  console.log(`highest true peak of ${peaks.length}: ${Math.max(...peaks)} dB`);
  assert.equal(peaks.length, 200);
  assert.ok(Math.max(...peaks) <= -1);
});

test("VD-211 two voices and a street at -35 LUFS come out 15 dB louder and are named as too quiet", async () => {
  const quiet = /** @type {const} */ (["awb", "slt", "street"]);
  await several(quiet, async (kind, i) => {
    const from = await sound(`${root}/q${i}.mov`, [kind, -35]);
    const made = await episode(`q${i}`, from);
    const before = await heard(from);
    assert.ok(Math.abs(before.loudness + 35) <= 0.5, `${kind}: ${before.loudness}`);
    for (const { loudness } of await five(made.dir))
      assert.ok(Math.abs(loudness - before.loudness - 15) <= 1, `${kind} became ${loudness}`);
    assert.equal(made.tooQuiet, true, kind);
    assert.ok(Math.abs(made.loudness + 20) <= 1);
  });
  assert.equal((await episode("loud", await sound(`${root}/l.mov`, ["slt", -20]))).tooQuiet, false);
});
