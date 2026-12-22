// The studio's part for picking files, episodes, plans, covers, captions and the release, read from its source: its words
// stand in Hindi and in English, and none stands in the code.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const main = fileURLToPath(new URL("../app/src/main/", import.meta.url));
const FILES = ["studio_episodes", "studio_covers", "studio_release", "studio_captions"];
/** The pages of this part; each is drawn from words that its caller or a language file gives. */
const PAGES = [
  "BulkPick",
  "EpisodeList",
  "Plan",
  "ReleaseList",
  "Held",
  "Cover",
  "Picks",
  "CaptionEditor",
];

/** @param {string} text @param {RegExp} what @returns {string[][]} */
const all = (text, what) => [...text.matchAll(what)].map((found) => found.slice(1));

/** @param {string} folder @param {string} file @returns {Map<string, string>} */
function words(folder, file) {
  const path = join(main, "res", folder, `${file}.xml`);
  assert.ok(existsSync(path), `${folder}/${file}.xml is there`);
  const text = readFileSync(path, "utf8");
  const single = all(text, /<(string) name="([^"]+)"[^>]*>([^<]*)</gu);
  const counted = all(text, /<plurals name="([^"]+)"[^>]*>([\s\S]*?)<\/plurals>/gu).flatMap(
    ([name = "", items = ""]) =>
      all(items, /quantity="(\w+)">([^<]*)</gu).map(([amount = "", value = ""]) => [
        "",
        `${name} ${amount}`,
        value,
      ]),
  );
  return new Map([...single, ...counted].map(([, name = "", value = ""]) => [name, value]));
}
/** The places that the app fills, in any order. @param {string} text */
const places = (text) =>
  [...text.matchAll(/%\d+\$[ds]|%[ds]/gu)].map(([place]) => place).toSorted();

test("VD-821.16 every word of these studio pages stands in Hindi and in English, with the same places", () => {
  for (const file of FILES) {
    const english = words("values", file);
    const hindi = words("values-hi", file);
    assert.ok(english.size > 0, file);
    assert.deepEqual([...hindi.keys()].toSorted(), [...english.keys()].toSorted(), file);
    for (const [name, text] of english) {
      const translated = hindi.get(name) ?? "";
      assert.ok(name.startsWith("studio_"), name);
      assert.deepEqual(places(translated), places(text), `${name}: ${translated}`);
      assert.match(text, /[A-Za-z]/u, name);
      assert.match(translated, /\p{Script=Devanagari}/u, `${name}: ${translated}`);
    }
  }
});

test("these studio pages hold no word of their own and nothing of the Material look", () => {
  const studio = join(main, "kotlin/dev/tribe/app/studio");
  for (const page of PAGES) {
    const path = join(studio, `${page}Page.kt`);
    assert.ok(existsSync(path), `${page}Page.kt is there`);
  }
  for (const file of readdirSync(studio)) {
    const code = readFileSync(join(studio, file), "utf8");
    assert.doesNotMatch(code, /androidx\.compose\.material/u, file);
    if (file.endsWith("Page.kt"))
      assert.doesNotMatch(code, /"[^"$]*[A-Za-z]+ [A-Za-z]+[^"]*"/u, file);
  }
});
