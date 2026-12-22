// What holds for the whole app, read from its source: it takes a second and needs neither Java nor Android.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const main = fileURLToPath(new URL("../app/src/main/", import.meta.url));
const code = join(main, "kotlin/dev/tribe/app");

/** @param {string} dir @param {RegExp} name @returns {string[]} */
function files(dir, name) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((file) => name.test(file))
    .map((file) => join(dir, file));
}

/** @param {string} file */
const read = (file) => readFileSync(file, "utf8");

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
