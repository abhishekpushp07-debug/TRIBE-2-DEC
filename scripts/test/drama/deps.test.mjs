// VD-102.04 (ruling 18): no service and no library enters the tree without a written measurement.
import assert from "node:assert/strict";
import { test } from "node:test";
import { check, copyOf, read } from "./tree.ts";

const SCRIPT = "deps-check.ts";
const LIST = "scripts/drama/deps-allowed.json";
const API = "apps/api/package.json";
const CATALOGUE = "apps/android/gradle/libs.versions.toml";
const APP = "apps/android/app/build.gradle.kts";
const HOST = ".do/app.yaml";
const ALL = ["package.json", LIST, API, CATALOGUE, APP, HOST];

test("VD-102.04 every library of the tree is on the list", () => {
  const { status, said } = check(SCRIPT);
  console.log(said.at(-1));
  assert.match(said[0] ?? "", /^deps-check: \d+ files, \d{2,} names, 0 not allowed$/u);
  assert.equal(status, 0);
});

test("VD-102.04 redis, a video SDK, a second database engine and a disguised name are each named", (t) => {
  const { dir, edit } = copyOf(t, ALL);
  assert.equal(check(SCRIPT, dir).status, 0, "the copy itself is clean");
  /** After which text of which file, what is added, and the name that must be told. @type {[string, string, string, string][]} */
  const plants = [
    [API, '"dependencies": {', '"redis": "5.10.0",', "redis"],
    [API, '"dependencies": {', '"zod": "npm:ioredis@5.8.2",', "zod"],
    ["package.json", '"devDependencies": {', '"@mux/mux-node": "1.0.0",', "@mux/mux-node"],
    [CATALOGUE, "[libraries]", '\nm = { module = "com.mux:player" }', "com.mux:player"],
    [APP, "dependencies {", '\nimplementation("io.livekit:android:2.0")', "io.livekit:android"],
    [HOST, "engine: PG", "\n    engine: VALKEY", "VALKEY"],
  ];
  for (const [file, was, added, name] of plants) {
    assert.ok(read(file).includes(was), `${file} holds ${was}`);
    edit(file, (text) => text.replace(was, was + added));
    const { status, said } = check(SCRIPT, dir);
    assert.equal(status, 1, name);
    assert.ok(said[0]?.startsWith(`${file}: ${name} `) === true, said[0]);
    edit(file);
  }
});

test("VD-102.04 media3 is allowed, and a name on the list without its measurement is not", (t) => {
  const { dir, edit } = copyOf(t, ALL);
  const player = 'exo = { module = "androidx.media3:media3-exoplayer", version = "1.11.1" }';
  edit(CATALOGUE, (text) => text.replace("[libraries]", `[libraries]\n${player}`));
  assert.equal(check(SCRIPT, dir).status, 0);
  edit(LIST, (text) => text.replace('"npm": {', '"npm": {\n    "redis": "we want it",'));
  const { status, said } = check(SCRIPT, dir);
  assert.equal(status, 1);
  assert.ok(said[0]?.startsWith(`${LIST}: redis `) === true, said[0]);
});
