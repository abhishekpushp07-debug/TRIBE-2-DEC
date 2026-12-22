import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const debug = new URL("../app/src/debug/", import.meta.url);
const folder = "kotlin/dev/tribe/app/glass/";

/** @param {string} name */
async function text(name) {
  try {
    return await readFile(new URL(name, debug), "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return "";
    throw error;
  }
}

test("P006 CLASS keeps practice local while changing the sky", async () => {
  const scene = await text(folder + "ClassScene.kt");
  const lesson = await text(folder + "Lesson.kt");
  const art = await text(folder + "RecordCover.kt");
  assert.ok(scene.includes("fun ClassScene("), "missing debug class scene");
  assert.ok(lesson.includes("class Lesson"));
  assert.match(scene, /remember \{ mutableStateOf\(Lesson\(\)\) \}/u);
  assert.ok(scene.includes(".galaxy(direction)"));
  assert.ok(scene.includes(".verticalScroll("));
  assert.ok(scene.includes("48.dp"));
  assert.ok(scene.includes("Role.Button"));
  assert.ok(scene.includes("repeat(lesson.total)"));
  assert.ok(art.includes("drawWithCache"));
  assert.doesNotMatch(
    scene + lesson + art,
    /rememberSaveable|android\.net|java\.io|AudioRecord|MediaPlayer|PhoneStore|android\.accounts|HealthClient|LaunchedEffect|0xFF/gu,
  );
  const main = await text("../main/kotlin/dev/tribe/app/MainActivity.kt");
  assert.doesNotMatch(main, /ClassScene|app\.glass/u);
});

test("P006 CLASS has the same localized actions and prompts in both scripts", async () => {
  const en = await text("res/values/lesson.xml");
  const hi = await text("res/values-hi/lesson.xml");
  const keys = [
    "demo",
    "title",
    "progress",
    "open",
    "finish",
    "close",
    "undo",
    "reset",
    "done",
    "change",
    "pulse",
    "pause",
    "rhythm",
  ];
  for (const key of keys) {
    const pattern = new RegExp('<string name="lesson_' + key + '">([^<]+)</string>', "u");
    const english = en.match(pattern)?.[1] ?? "";
    const hindi = hi.match(pattern)?.[1] ?? "";
    assert.match(english, /[a-z]/iu, key);
    assert.match(hindi, /\p{Script=Devanagari}/u, key);
    assert.deepEqual(hindi.match(/%\d\$[ds]/gu)?.sort(), english.match(/%\d\$[ds]/gu)?.sort(), key);
  }
});

test("P006 CLASS gives the design button a minimum 48 dp hit area", async () => {
  const scene = await text(folder + "ClassScene.kt");
  const selector = scene.slice(scene.indexOf("val description"), scene.indexOf("Spacer("));
  assert.ok(selector.includes(".clickable(role = Role.Button, onClick = changeDirection)"));
  assert.ok(selector.includes(".sizeIn(minWidth = 48.dp, minHeight = 48.dp)"));
  assert.ok(selector.includes("contentAlignment = Alignment.Center"));
  assert.ok(selector.includes("clearAndSetSemantics { contentDescription = description }"));
});

test("P006 CLASS outlines pending lessons and fills completed lessons without new speech", async () => {
  const scene = await text(folder + "ClassScene.kt");
  const bar = scene.slice(
    scene.indexOf("repeat(lesson.total)"),
    scene.indexOf("if (lesson.practicing)"),
  );
  assert.ok(bar.includes("if (step < lesson.completed)"));
  assert.ok(bar.includes(".background(direction.action, CircleShape)"));
  assert.ok(bar.includes(".border(1.dp, Glass.Muted, CircleShape)"));
  assert.ok(bar.includes(".height(6.dp)"));
  assert.doesNotMatch(bar, /direction\.rim|\.clickable|contentDescription|\.semantics/u);
  assert.equal(scene.match(/R\.string\.lesson_progress/gu)?.length, 1);
});
