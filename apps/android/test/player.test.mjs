import assert from "node:assert/strict";
import { test } from "node:test";
import { source, folder } from "./glass-source.ts";

const scene = await source(folder + "PlayerScene.kt");
test("P006 PLAYER shows the paused full-width episode without sampling media", async () => {
  const art = await source(folder + "EpisodeCover.kt");
  assert.ok(art.includes("drawWithCache"));
  assert.ok(scene.includes(".fillMaxWidth().height(frameHeight).episodeCover(direction)"));
  assert.ok(scene.includes("DesignButton(direction, changeDirection)"));
  assert.ok(scene.includes(".shadow("));
  assert.ok(scene.includes(".verticalScroll("));
  assert.ok(scene.includes("Dialog(onDismissRequest = dismiss)"));
  assert.ok(scene.includes("Role.RadioButton"));
  assert.ok(scene.includes("R.string.player_paused"));
  assert.doesNotMatch(
    scene + art + (await source(folder + "Timeline.kt")),
    /\.blur\(|android\.net|MediaPlayer|SurfaceView|RenderEffect|rememberSaveable|LaunchedEffect|0xFF/u,
  );
});
test("P006 PLAYER lets touch, keyboard and accessibility seek on the same rail", async () => {
  const rail = await source(folder + "Timeline.kt");
  for (const feature of [
    "setProgress",
    "progressBarRangeInfo",
    "Key.DirectionLeft",
    "Key.DirectionRight",
    "stateDescription",
    "focusable()",
    "detectTapGestures",
    "detectHorizontalDragGestures",
    "48.dp",
    "scrub(",
  ])
    assert.ok(rail.includes(feature), feature);
  assert.ok(scene.includes("Timeline("));
});
test("P006 PLAYER localizes the paused state, speed, timestamp and scrub label", async () => {
  const en = await source("res/values/player.xml");
  const hi = await source("res/values-hi/player.xml");
  for (const key of ["title", "paused", "speed", "choose", "scrub", "elapsed", "position"]) {
    const re = new RegExp('<string name="player_' + key + '">([^<]+)</string>', "u");
    const a = en.match(re)?.[1],
      b = hi.match(re)?.[1];
    assert.ok(a !== undefined, key);
    assert.ok(b !== undefined, key);
    if (key !== "elapsed") assert.match(b, /\p{Script=Devanagari}/u, key);
    assert.deepEqual(
      b.match(/%\d\$[0-9]*[ds]/gu)?.sort(),
      a.match(/%\d\$[0-9]*[ds]/gu)?.sort(),
      key,
    );
  }
  assert.ok(hi.includes(">आगे या पीछे करें<"));
});
