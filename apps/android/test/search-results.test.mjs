// VD-417, VD-812.03 (plan 07): what holds for the page of results, read from its source.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const main = fileURLToPath(new URL("../app/src/main/", import.meta.url));
const code = join(main, "kotlin/dev/tribe/app/search");
/** The parts of the page, each in a file of its own. */
const PARTS =
  "Asked Mine Arrange Results ResultsPage DramaRow ChannelCard Titles Filters FilterChips FilterSheet EmptyResult".split(
    " ",
  );

/** The words of the page in one language, by name. @param {string} folder */
function words(folder) {
  const file = join(main, "res", folder, "search_results.xml");
  assert.ok(existsSync(file), `${folder} has no words for the page of results`);
  const found = readFileSync(file, "utf8").matchAll(/<string name="([^"]+)"[^>]*>([^<]+)</gu);
  return new Map(Array.from(found, ([, name = "", text = ""]) => [name, text]));
}

test("VD-812.03 each of the four things that leave a search empty has a sentence of its own in Hindi and English", () => {
  const cases = ["none", "tight", "offline", "ours"].map((one) => `search_results_${one}`);
  const [english, hindi] = [words("values"), words("values-hi")];
  assert.deepEqual([...hindi.keys()], [...english.keys()]);
  for (const [list, letters] of [
    [english, /[a-z]{3}/iu],
    [hindi, /[\u0900-\u097f]{3}/u],
  ]) {
    const said = cases.map((name) => list.get(name) ?? "");
    assert.equal(new Set(said).size, cases.length);
    for (const sentence of said) assert.match(sentence, letters);
  }
});

test("the page of results stands in small files, and every word on it comes from the language files", () => {
  for (const part of PARTS) {
    const file = join(code, `${part}.kt`);
    assert.ok(existsSync(file), `${part}.kt is missing`);
    const source = readFileSync(file, "utf8");
    assert.ok(source.split("\n").length <= 300, `${part}.kt is too long`);
    assert.doesNotMatch(source, /(?:Text|Heading|Notice)\(\s*"[^"$]*\p{L}/u, `${part}.kt`);
  }
});
