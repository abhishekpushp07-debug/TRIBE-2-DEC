// What holds for every folder of the app, read from its source: it takes a second and needs neither Java nor Android.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const main = fileURLToPath(new URL("../app/src/main/", import.meta.url));
const code = join(main, "kotlin/dev/tribe/app");
const tests = fileURLToPath(new URL("../app/src/test/kotlin/dev/tribe/app", import.meta.url));
/** Each draws one part of the app and knows none of the others. */
const PARTS = (
  "home feed drama search channel library social comments account settings safety push links " +
  "offline upload studio cast"
).split(" ");
/** Rules and stores: they run on any thread and draw nothing. */
const RULES = ["net", "watch", "play"];

/** @param {string} dir @param {RegExp} name @returns {string[]} */
function files(dir, name) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((file) => name.test(file))
    .map((file) => join(dir, file));
}

/** @param {string} file */
const read = (file) => readFileSync(file, "utf8");

/** @param {string} part @param {string} folder */
function words(part, folder) {
  const file = join(main, "res", folder, `${part}.xml`);
  return existsSync(file)
    ? [...read(file).matchAll(/<(?:string|plurals) name="([^"]+)"/gu)].map(([, name]) => name)
    : [];
}

test("every part of the app has a screen, words in both languages and a test", () => {
  for (const part of PARTS) {
    assert.notEqual(files(join(code, part), /Screen\.kt$/u).length, 0, `${part} has no screen`);
    assert.notEqual(files(join(tests, part), /Test\.kt$/u).length, 0, `${part} has no test`);
    const english = words(part, "values");
    assert.notEqual(english.length, 0, `${part} has no words`);
    assert.deepEqual(words(part, "values-hi"), english, `${part}: Hindi and English differ`);
    const strange = english.filter((name) => name?.startsWith(`${part}_`) !== true);
    assert.deepEqual(strange, [], `${part}: a name begins with its folder`);
  }
});

test("the rules draw nothing, and no part of the app reaches into another", () => {
  for (const folder of RULES) {
    const all = files(join(code, folder), /\.kt$/u);
    assert.notEqual(all.length, 0, `${folder} is empty`);
    for (const file of all) {
      assert.doesNotMatch(
        read(file),
        /import androidx\.compose|import dev\.tribe\.app\.ui/u,
        relative(code, file),
      );
    }
  }
  // The stage of the player is for everybody who shows a video; the player itself knows no part.
  for (const part of [...PARTS, "player"]) {
    for (const file of files(join(code, part), /\.kt$/u)) {
      const used = [...read(file).matchAll(/^import dev\.tribe\.app\.([a-z]+)\./gmu)].map(
        ([, name]) => name ?? "",
      );
      const other = used.filter((name) => name !== part && [...PARTS, "shell"].includes(name));
      assert.deepEqual(other, [], relative(code, file));
    }
  }
});

test("VD-802.01 no screen holds a colour, a text size or a corner of its own", () => {
  const all = files(code, /\.kt$/u);
  assert.ok(existsSync(join(code, "ui/Galaxy.kt")), "the token file is missing");
  const raw =
    /Color\(0x|Color\.(?:White|Black|Red|Green|Blue|Gray|Yellow|Cyan|Magenta)\b|\d\.sp\b|CornerShape\(\d|#[0-9A-Fa-f]{6}\b/u;
  const found = all.filter((file) => !file.endsWith("ui/Galaxy.kt") && raw.test(read(file)));
  assert.deepEqual(
    found.map((file) => relative(code, file)),
    [],
  );
});

test("VD-801.03 the app's own manifest asks for the rights on the written list", () => {
  const list = fileURLToPath(new URL("../app/rights.txt", import.meta.url));
  assert.ok(existsSync(list), "the list is missing");
  const written = read(list)
    .split("\n")
    .filter((line) => line !== "" && !line.startsWith("#"));
  const manifest = read(join(main, "AndroidManifest.xml"));
  const asked = [...manifest.matchAll(/<uses-permission[^>]*android:name="([^"]+)"/gu)].map(
    ([, name]) => name ?? "",
  );
  assert.notEqual(asked.length, 0);
  assert.deepEqual(
    asked.filter((name) => !written.includes(name)),
    [],
  );
});

test("what the design replaced is gone", () => {
  const old = ["QueryCache", "QueryFiles", "DraftFiles", "HealthBody", "QualitySession"];
  assert.deepEqual(
    files(code, /\.kt$/u).filter((file) => old.some((name) => file.endsWith(`/${name}.kt`))),
    [],
  );
});
