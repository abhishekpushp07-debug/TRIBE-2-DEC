// VD-211: loud and quiet uploads end at one loudness, and the noise of an empty room stays quiet.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { test } from "node:test";
import { level } from "../dist/src/media/loudness.js";
import { ffmpeg, scratch } from "../dist/test/media/files.js";
import { lufs } from "../dist/test/media/probe.js";

const root = await scratch("loudness");

const AM =
  "anoisesrc=color=pink:amplitude=0.6:seed=2,volume='0.1+0.9*gt(mod(t\\,2)\\,1)':eval=frame";
const SOUNDS = [
  "sine=frequency=440,volume=-25dB",
  "sine=frequency=300,volume=17dB",
  "anoisesrc=color=pink:amplitude=0.3:seed=1",
  "anoisesrc=color=brown:amplitude=0.8:seed=3,tremolo=f=4:d=0.9,volume=-15dB",
  "sine=frequency=700:sample_rate=44100",
  AM,
  "aevalsrc=0.2*sin(500*2*PI*t)|0.02*sin(900*2*PI*t)",
  "aevalsrc=0.1*sin(500*2*PI*t)|0.1*sin(600*2*PI*t)|0.2*sin(700*2*PI*t)|0.1*sin(60*2*PI*t)|0.1*sin(800*2*PI*t)|0.1*sin(900*2*PI*t):c=5.1",
  "sine=frequency=440,volume='0.2+t/8':eval=frame",
  "anoisesrc=color=pink:amplitude=0.02:seed=4",
];
/** The sound of one input after both passes. @param {string} name @param {string} sound */
async function levelled(name, sound) {
  const dir = `${root}/${name}`;
  await mkdir(dir);
  await ffmpeg(`-f lavfi -i ${sound} -t 5 -c:a aac -b:a 128k ${dir}/in.mov`);
  const made = await level(`${dir}/in.mov`, { demuxer: "mov", seconds: 5, audio: 0 }, { dir });
  await ffmpeg(`-i ${dir}/in.mov -af ${made.filter} -c:a aac -b:a 64k -f hls ${dir}/index.m3u8`);
  return { loudness: made.loudness, got: await lufs(dir) };
}
test("VD-211 ten mixed sounds land within 1 LU of -14 LUFS", async () => {
  const levels = [];
  for (const [i, sound] of SOUNDS.entries()) levels.push((await levelled(`s${i}`, sound)).got);
  console.log(`loudness of ten files: ${levels.join(" ")} LUFS`);
  for (const [i, got] of levels.entries()) assert.ok(Math.abs(got + 14) <= 1, `${i}: ${got}`);
});

test("VD-211 a file of near silence is not turned into loud noise", async () => {
  const { loudness, got } = await levelled("hush", "anoisesrc=amplitude=0.0008");
  assert.equal(loudness, null);
  assert.ok(got < -50, String(got));
});
