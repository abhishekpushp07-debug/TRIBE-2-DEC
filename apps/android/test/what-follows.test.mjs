// What follows an episode (VD-409, VD-410, VD-504, VD-609), read from its source: it takes a second and needs neither Java nor
// Android. What the parts do is shown by the tests under app/src/test.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const main = fileURLToPath(new URL("../app/src/main/", import.meta.url));

test("what follows an episode has its rules on the phone", () => {
  const parts = ["play/NextEpisode", "play/WhatFollows", "play/Autoplay", "play/OtherDramas"];
  assert.deepEqual(
    parts.filter((part) => !existsSync(join(main, "kotlin/dev/tribe/app", `${part}.kt`))),
    [],
  );
});

test("a changed shared example runs the phone's test again and gets no answer from Gradle's cache", () => {
  const build = readFileSync(join(main, "../../build.gradle.kts"), "utf8");
  assert.ok(build.includes('inputs.file("../../../packages/policy/test/next.json")'));
});
