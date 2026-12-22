import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { test } from "node:test";

const root = new URL("../app/src/test/screenshots/", import.meta.url);
const sizes = { small: [640, 1280], large: [824, 1830] };
const locales = ["hi", "en"];
const directions = [
  "astra",
  "tidal",
  "dune",
  "night",
  "stage",
  "film",
  "bloom",
  "warm",
  "sticker",
  "velocity",
];
const scenes = ["class", "club", "feed", "player", "paywall"];

/** @param {string[]} names */
function expectedCases(names) {
  return names.flatMap((name) =>
    locales.flatMap((lang) =>
      Object.entries(sizes).map(([size, pixels]) => ({
        file: name + "-" + lang + "-" + size + ".png",
        pixels,
      })),
    ),
  );
}

/** @param {string} folder @param {string[]} names @param {Set<string>} hashes */
async function checkImages(folder, names, hashes) {
  const dir = new URL(folder + "/", root);
  const expected = expectedCases(names);
  const actual = (await readdir(dir)).filter((file) => file.endsWith(".png")).sort();
  assert.deepEqual(actual, expected.map((item) => item.file).sort(), folder);
  for (const { file, pixels } of expected) {
    const body = await readFile(new URL(file, dir));
    assert.equal(body.subarray(0, 16).toString("hex"), "89504e470d0a1a0a0000000d49484452", file);
    assert.deepEqual([body.readUInt32BE(16), body.readUInt32BE(20)], pixels, file);
    assert.equal(body.subarray(-12).toString("hex"), "0000000049454e44ae426082", file);
    const digest = createHash("sha256").update(body).digest("hex");
    assert.ok(!hashes.has(digest), "Duplicate capture in " + folder + "/" + file);
    hashes.add(digest);
  }
}
test("P006 keeps 200 unique resting captures and eight separate menu cases", async () => {
  /** @type {Set<string>} */
  const hashes = new Set();
  for (const scene of scenes) await checkImages(scene, directions, hashes);
  assert.equal(hashes.size, 200);
  for (const menu of ["picker", "club-picker"]) await checkImages(menu, ["picker"], hashes);
  assert.equal(hashes.size, 208);
});
