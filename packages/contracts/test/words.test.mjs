import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { ERROR_CODES } from "@tribe/policy";

/** @param {string} folder @returns {Promise<Map<string, string>>} */
async function sentences(folder) {
  const file = new URL(
    `../../../apps/android/app/src/main/res/${folder}/problems.xml`,
    import.meta.url,
  );
  const xml = await readFile(file, "utf8").catch(() => {
    assert.fail(`${folder}/problems.xml is missing. Run npm run contract:gen`);
  });
  const found = xml.matchAll(/<string name="problem_(\w+)">([^<]+)<\/string>/gu);
  return new Map([...found].map(([, name = "", text = ""]) => [name.toUpperCase(), text]));
}

test("VD-124.05 every error code has one English and one Hindi sentence, and none is left over", async () => {
  const codes = Object.keys(ERROR_CODES).toSorted();
  const [english, hindi] = await Promise.all([sentences("values"), sentences("values-hi")]);
  assert.deepEqual([...english.keys()].toSorted(), codes);
  assert.deepEqual([...hindi.keys()].toSorted(), codes);
  for (const code of codes) {
    assert.match(english.get(code) ?? "", /^[A-Z][^\u0900-\u097f]+[.?]$/u, code);
    assert.match(hindi.get(code) ?? "", /^\p{Script=Devanagari}.+[।.?]$/u, code);
  }
});
