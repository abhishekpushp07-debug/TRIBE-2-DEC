import assert from "node:assert/strict";
import { test } from "node:test";
import { folder, source } from "./glass-source.ts";

const host = await source(folder + "CompareActivity.kt");
const player = await source(folder + "PlayerScene.kt");
const feed = await source(folder + "FeedScene.kt");
const mini = await source(folder + "MiniPlayer.kt");

test("P006 minimizes the current paused episode into one Feed card", async () => {
  assert.ok(player.includes("minimize(state)"));
  assert.ok(player.includes("remember { mutableStateOf(initial) }"));
  assert.ok(host.includes("history.minimize(it)"));
  assert.ok(host.includes("history.snapshot ?: PlayerState()"));
  assert.ok(host.includes("snapshot = history.snapshot"));
  assert.ok(host.includes("history.dismiss()"));
  assert.equal(feed.match(/MiniPlayer\(/gu)?.length, 1);
  assert.ok(feed.includes("if (snapshot != null)"));
  assert.ok(feed.includes("MiniPlayer(direction, snapshot, openEpisode, dismiss)"));
  assert.ok(mini.includes("state.seconds, state.speed.factor"));
  assert.doesNotMatch(
    mini + player + (await source(folder + "SceneHistory.kt")),
    /rememberSaveable|android\.net|java\.io|LaunchedEffect|MediaPlayer|delay\(|PhoneStore|0xFF/u,
  );
});

test("P006 mini player exposes separate bilingual open and dismiss controls", async () => {
  assert.ok(player.includes("FlowRow("));
  assert.ok(player.includes("R.string.mini_minimize"));
  assert.ok(mini.includes("contentDescription = close"));
  assert.equal(mini.match(/role = Role.Button/gu)?.length, 2);
  assert.ok(mini.includes(".size(48.dp)"));
  assert.ok(mini.includes(".heightIn(min = 48.dp)"));
  assert.doesNotMatch(mini, /maxLines|\.blur\(/u);
  const en = await source("res/values/mini_player.xml");
  const hi = await source("res/values-hi/mini_player.xml");
  for (const [key, english, hindi] of /** @type {const} */ ([
    ["minimize", "Minimize", "छोटा करें"],
    ["open", "Open player", "प्लेयर खोलें"],
    ["dismiss", "Dismiss mini player", "छोटा प्लेयर बंद करें"],
    ["paused", "Paused · 00:%1$02d · %2$s", "रुका है · 00:%1$02d · %2$s"],
  ])) {
    const tag = '<string name="mini_' + key + '">';
    assert.ok(en.includes(tag + english + "</string>"));
    assert.ok(hi.includes(tag + hindi + "</string>"));
    assert.ok((player + mini).includes("R.string.mini_" + key));
  }
});

test("P006 mini player reserves taps and handles only one uninterrupted swipe", () => {
  assert.ok(mini.includes("awaitFirstDown(pass = PointerEventPass.Initial)"));
  assert.ok(mini.includes("awaitPointerEvent(PointerEventPass.Initial)"));
  assert.ok(mini.includes("viewConfiguration.touchSlop"));
  assert.ok(mini.includes("changes.singleOrNull()"));
  assert.ok(mini.includes("change.id != down.id"));
  assert.ok(mini.includes("change.isConsumed"));
  assert.ok(mini.includes("size != bounds"));
  assert.ok(mini.includes("change.changedToUp()"));
  assert.ok(mini.includes("change.consume()"));
  assert.ok(mini.includes("if (dragged && swipe == MiniSwipe.READY) closeCard()"));
  assert.ok(mini.includes("finally"));
  assert.ok(mini.includes("onClick = open"));
  assert.ok(mini.includes("onClick = dismiss"));
  assert.doesNotMatch(mini, /animate|rememberSaveable|LaunchedEffect|delay\(/u);
});
