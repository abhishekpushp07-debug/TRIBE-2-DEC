// VD-313.02, VD-313.04 and VD-314.01: what fifty episodes with fast cuts, dark rooms and one loud scene among quiet ones weigh
// in the sizes for a weak line. Each lasts twelve seconds: the encoder's first burst weighs more there than in a whole minute.
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { before, test } from "node:test";
import { finish } from "../dist/src/media/finish.js";
import { convertedOnce } from "../dist/test/media/converted.js";
import { episode, KINDS } from "../dist/test/media/episodes.js";
import { scratch } from "../dist/test/media/files.js";
import { list, weights } from "../dist/test/media/probe.js";

const COUNT = 50;
const root = await scratch("sizes");
/** @typedef {{ name: string, bytes: number[], seconds: number[] }} Size what lies in the folder of one size */
/** @type {{ kind: string, dir: string, sizes: Map<number, Size>, playlist: string }[]} */
const packages = [];
/** @param {number[]} list */
const sum = (list) => list.reduce((all, one) => all + one, 0);

/** The segments of one size as they lie on the disk. @param {string} dir @param {number} w @returns {Promise<Size>} */
async function read(dir, w) {
  const text = await readFile(list(dir, w), "utf8");
  const parts = [...text.matchAll(/#EXTINF:([\d.]+),\n(\S+)/g)];
  const files = await Promise.all(parts.map(([, , name]) => stat(`${dir}/${w}/${String(name)}`)));
  const seconds = parts.map(([, length]) => Number(length));
  return {
    name: `${dir.slice(root.length + 1)}/${w}`,
    bytes: files.map(({ size }) => size),
    seconds,
  };
}
/** @param {number} n */
async function pack(n) {
  const one = await convertedOnce(`${root}/${n}`, (file) => episode(n, file));
  await finish({ ...one, skipped: [], loudness: 0, posters: [1000] });
  const sizes = new Map();
  for (const { w } of one.renditions) sizes.set(w, await read(one.dir, w));
  const playlist = await readFile(`${one.dir}/master.m3u8`, "utf8");
  packages.push({ kind: String(KINDS[n % KINDS.length]), dir: one.dir, sizes, playlist });
}
before(
  async () => {
    const todo = Array.from({ length: COUNT }, (_, n) => n);
    const line = async () => {
      for (let n = todo.pop(); n !== undefined; n = todo.pop()) await pack(n);
    };
    await Promise.all([line(), line(), line()]);
  },
  { timeout: 900_000 },
);
const all = () => packages.flatMap(({ sizes }) => [...sizes.values()]);
/** @param {number} w */
const at = (w) => packages.map(({ sizes }) => sizes.get(w)).filter((one) => one !== undefined);

test("VD-313.02 50 episodes with fast cuts and dark rooms: the heaviest 270 segment has at most 240,000 bytes", () => {
  assert.equal(at(270).length, COUNT);
  assert.ok(
    packages.some(({ kind }) => kind === "fast cuts") &&
      packages.some(({ kind }) => kind === "a dark room"),
  );
  const heaviest = Math.max(...at(270).flatMap(({ bytes }) => bytes));
  assert.ok(heaviest <= 240_000, `${heaviest} bytes`);
  assert.ok(heaviest > 180_000, `the episodes are hard: ${heaviest} bytes`);
});

test("VD-313.02 a 270 that comes out above 240,000 bytes is made again before anybody gets it", async () => {
  const wish = 400;
  const { dir, renditions } = await convertedOnce(
    `${root}/wish`,
    (file) => episode(0, file),
    (rungs) => rungs.slice(0, 1).map((one) => ({ ...one, video: wish })),
  );
  const { bytes } = await read(dir, 270);
  assert.ok(Math.max(...bytes) <= 240_000, `${Math.max(...bytes)} bytes`);
  assert.equal(bytes.length, renditions[0]?.segments.length);
  assert.ok(Number(renditions[0]?.video) < wish, "with a lower ceiling than the wish");
});

test("VD-313.04 50 packages name the measured peak and average within 5%, and no segment is above 1.5 times the average", () => {
  assert.equal(packages.length, COUNT);
  for (const { sizes, playlist } of packages)
    for (const [w, { name, bytes, seconds }] of sizes) {
      const told = new RegExp(`:BANDWIDTH=(\\d+),AVERAGE-BANDWIDTH=(\\d+),RESOLUTION=${w}x`).exec(
        playlist,
      );
      const [peak, average] = [Number(told?.[1]), Number(told?.[2])];
      const heaviest = Math.max(...bytes.map((size, i) => (size * 8) / Number(seconds[i])));
      const whole = (sum(bytes) * 8) / sum(seconds);
      assert.ok(Math.abs(peak / heaviest - 1) <= 0.05, `${name} names ${peak}, has ${heaviest}`);
      assert.ok(Math.abs(average / whole - 1) <= 0.05, `${name} names ${average}, has ${whole}`);
      assert.ok(
        heaviest <= 1.5 * whole,
        `${name}: ${(heaviest / whole).toFixed(2)} times the average`,
      );
    }
  const uneven = all().filter(({ bytes }) => Math.max(...bytes) > 1.3 * Math.min(...bytes));
  assert.ok(uneven.length >= 10, "loud scenes among quiet ones are among them");
});

test("VD-314.01 50 episodes at 360: picture at most 450 kbit/s, sound 64 within 5%, a minute under 3.7 MB in each", async () => {
  assert.equal(at(360).length, COUNT);
  for (const { dir, kind, sizes } of packages) {
    const { bytes = [], seconds = [] } = sizes.get(360) ?? {};
    const length = sum(seconds);
    const picture = (await weights(list(dir, 360), "v:0")) / length;
    const about = `${kind} in ${dir.slice(root.length + 1)}`;
    assert.ok(picture <= 450_000, `${about}: picture ${picture.toFixed(0)} bit/s`);
    for (const w of [270, 360]) {
      const sound = (await weights(list(dir, w), "a:0")) / length;
      assert.ok(
        Math.abs(sound / 64_000 - 1) <= 0.05,
        `${about}: sound ${sound.toFixed(0)} bit/s at ${w}`,
      );
    }
    const minute = (sum(bytes) / length) * 60;
    assert.ok(minute < 3_700_000, `${about}: ${minute.toFixed(0)} bytes a minute`);
  }
});
