// VD-417, VD-812.03 (plan 07): what holds for the pages of the search, read from their source.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const main = fileURLToPath(new URL("../app/src/main/", import.meta.url));

/** The text of every file in one folder, by its name. @param {string} folder */
function files(folder) {
  const path = join(main, folder);
  return new Map(readdirSync(path).map((name) => [name, readFileSync(join(path, name), "utf8")]));
}

/** What the app says in one language, by name. @param {string} folder */
function words(folder) {
  const found = [...files(`res/${folder}`).values()].flatMap((text) =>
    Array.from(text.matchAll(/<string name="([^"]+)"[^>]*>([^<]+)</gu)),
  );
  return new Map(found.map(([, name = "", text = ""]) => [name, text]));
}

test("VD-812.03 each of the four things that leave a search empty has a sentence of its own in Hindi and English", () => {
  const cases = [
    "search_results_none",
    "search_results_tight",
    "ui_fault_offline",
    "problem_internal",
  ];
  for (const [folder, letters] of /** @type {const} */ ([
    ["values", /[a-z]{3}/iu],
    ["values-hi", /[\u0900-\u097f]{3}/u],
  ])) {
    const list = words(folder);
    const said = cases.map((name) => list.get(name) ?? "");
    assert.equal(new Set(said).size, cases.length);
    for (const sentence of said) assert.match(sentence, letters);
  }
});

test("the pages of the search stand in small files, and every word on them comes from the language files", () => {
  for (const [name, source] of files("kotlin/dev/tribe/app/search")) {
    assert.ok(source.split("\n").length <= 300, `${name} is too long`);
    assert.doesNotMatch(source, /(?:Text|Heading|Notice)\(\s*"[^"$]*\p{L}/u, name);
  }
});
