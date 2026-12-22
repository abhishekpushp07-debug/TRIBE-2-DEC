// VD-711.04: the stretch that two files share is found at both places, and a short quote is none.
import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import { test } from "node:test";
import { copies, film, folder, pictures } from "../../../db/test/clips.ts";
import { heardIn, song, wav } from "../../../db/test/songs.ts";
import { overlap } from "../dist/src/safety/overlap.js";
import { PRINT_FILTER, printOf } from "../dist/src/safety/print.js";
import { heard } from "../dist/src/safety/sounds.js";

const LENGTHS = [4, 5, 12, 13, 14, 16, 18, 20, 24, 28, 32, 36, 40];
/** A clip of a minute with `length` seconds of another film and its sound in it. @param {string} dir @param {number} n @param {{ frames: Buffer[], tune: Float32Array }} work */
async function planted(dir, n, { frames, tune }) {
  const length = LENGTHS[n % LENGTHS.length] ?? 0;
  const [at, from] = [3 + (n % 7) * 2, 1 + (n % 5) * 3];
  const mine = [...film(2000 + n, 60)];
  mine.splice(at * 4, length * 4, ...frames.slice(from * 4, (from + length) * 4));
  const quote = length === 4 && n % 2 === 1; // these few seconds have a sound of their own
  const own = song(2000 + n, 60);
  const second = own.length / 60;
  if (!quote) own.set(tune.subarray(from * second, (from + length) * second), at * second);
  const made = await copies(dir, mine, ["original"]);
  const [out = ""] = await pictures(made, PRINT_FILTER);
  const pcm = await heardIn(await wav(`${out}/own.wav`, own));
  return { length, at, from, mine: printOf(await readFile(`${out}/print.gray`), pcm) };
}
/** @param {number} seed */
async function whole(seed) {
  const dir = await folder();
  const [frames, tune] = [[...film(seed, 60)], song(seed, 60)];
  const [out = ""] = await pictures(await copies(dir, frames, ["original"]), PRINT_FILTER);
  const pcm = await heardIn(await wav(`${out}/own.wav`, tune));
  const made = printOf(await readFile(`${out}/print.gray`), pcm);
  await rm(dir, { recursive: true });
  return { frames, tune, made };
}

test("VD-711.04 fifty clips with a planted stretch of 4 to 40 s: every one of 12 s and more is found at both places to the second, none of 5 s, and a quote of 4 s with new sound passes", async () => {
  const works = await Promise.all(Array.from({ length: 10 }, (_, i) => whole(3000 + i)));
  const tally = { found: 0, heard: 0, passed: 0 };
  for (let n = 0; n < 50; n++) {
    const dir = await folder();
    const work = works[n % 10];
    assert.ok(work);
    const { length, at, from, mine } = await planted(dir, n, work);
    await rm(dir, { recursive: true });
    const { where } = overlap(mine, work.made.hashes);
    const tune = heard(mine.sound, work.made.sound.stored);
    const told = `clip ${String(n)}, ${String(length)} s: ${JSON.stringify({ where, tune })}`;
    if (length <= 5) {
      assert.deepEqual([where, tune], [null, null], told);
      tally.passed++;
      continue;
    }
    /** @param {{ at: number, otherAt: number } | null} found */
    const right = (found) =>
      found !== null && Math.abs(found.at - at) <= 1 && Math.abs(found.otherAt - from) <= 1;
    assert.ok(right(where), told);
    tally.found++;
    if (length < 15) continue;
    assert.ok(right(tune), told);
    tally.heard++;
  }
  console.log("planted stretches", tally);
  assert.equal(tally.found + tally.passed, 50);
});
