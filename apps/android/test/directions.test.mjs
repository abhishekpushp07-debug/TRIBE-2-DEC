import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const root = new URL("../app/src/debug/kotlin/dev/tribe/app/glass/", import.meta.url);

/** @param {string} file */
async function source(file) {
  try {
    return await readFile(new URL(file, root), "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return "";
    throw error;
  }
}

const document = await readFile(
  new URL("../../../specs/P006-2/directions.md", import.meta.url),
  "utf8",
);
const recipes = [
  ...document.matchAll(
    /^\| ([A-Z]+) · (.*?) \| [^|]+ \| #(\w+) \| (\d+)%, (\d+)%, \d+ \| (\d+)\/(\d+), (\d+) \|/gmu,
  ),
];

test("P006 debug directions match the ten written recipes", async () => {
  const code = await source("Direction.kt");
  assert.equal(recipes.length, 10);
  const actual = [
    ...code.matchAll(
      /^ +([A-Z]+)\("([^"]+)", Glass\.(\w+), (\d+), (\d+), (\d+), FontWeight\.(\w+)\)/gmu,
    ),
  ].map((match) => match.slice(1));
  const expected = recipes.map(([, id, name, hex, fill, rim, size, line, weight]) => {
    assert.ok(hex === "59BEFD" || hex === "64C5FC");
    assert.ok(weight === "600" || weight === "500");
    assert.equal(Number(line), Number(size) * 1.5);
    return [
      id,
      name,
      hex === "59BEFD" ? "Blue" : "Sky",
      fill,
      rim,
      size,
      weight === "600" ? "SemiBold" : "Medium",
    ];
  });
  assert.deepEqual(actual, expected);
  assert.equal(new Set(actual.map(([id]) => id)).size, 10);
  assert.match(code, /0xFF628DEC/u);
  assert.match(code, /0xFF4854B7/u);
});

test("P006 static skies cache every direction without frame scheduling", async () => {
  const sky = await source("GalaxyBackdrop.kt");
  assert.match(sky, /Modifier\.galaxy\(direction: Direction\)/u);
  assert.match(sky, /drawWithCache\s*\{/u);
  assert.match(sky, /\.record\s*\{ paintSky\(direction\) \}/u);
  assert.match(sky, /onDrawBehind\s*\{ drawLayer\(sky\) \}/u);
  assert.match(sky, /Random\(18\)/u);
  assert.doesNotMatch(
    sky,
    /Random\.Default|System\.|Clock|withFrame|InfiniteTransition|LaunchedEffect|RenderEffect|\.blur\(/u,
  );
  const cases = [...sky.matchAll(/Direction\.([A-Z]+) ->/gu)].map((match) => match[1]);
  assert.deepEqual(
    cases,
    recipes.map((match) => match[1]),
  );
});
