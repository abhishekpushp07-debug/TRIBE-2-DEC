// What follows an episode (VD-409, VD-410, VD-504, VD-609), read from its source: it takes a second and needs neither Java nor
// Android. What the parts do is shown by the tests under app/src/test.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const main = fileURLToPath(new URL("../app/src/main/", import.meta.url));

/** @param {string} folder @returns {Map<string, string>} */
function words(folder) {
  const file = join(main, "res", folder, "player_end.xml");
  assert.ok(existsSync(file), `${folder} has no words for the end of an episode`);
  const found = readFileSync(file, "utf8").matchAll(
    /name="([^"]+)"[^>]*>([^]*?)<\/(?:string|plurals)>/gu,
  );
  return new Map([...found].map(([, name, text]) => [name ?? "", text ?? ""]));
}

test("what follows an episode has its rules and its cards on the phone", () => {
  const parts = [
    "play/NextEpisode",
    "play/WhatFollows",
    "play/Autoplay",
    "player/EndPage",
    "player/NextCard",
  ];
  assert.deepEqual(
    parts.filter((part) => !existsSync(join(main, "kotlin/dev/tribe/app", `${part}.kt`))),
    [],
  );
});

test("each of its sentences stands in English and in Hindi", () => {
  const english = words("values");
  const hindi = words("values-hi");
  assert.deepEqual([...hindi.keys()].toSorted(), [...english.keys()].toSorted());
  for (const [name, text] of hindi) assert.match(text, /[\u0900-\u097F]/u, `${name} is not Hindi`);
});

test("a changed shared example runs the phone's test again and gets no answer from Gradle's cache", () => {
  const build = readFileSync(join(main, "../../build.gradle.kts"), "utf8");
  assert.ok(build.includes('inputs.file("../../../packages/policy/test/next.json")'));
});
