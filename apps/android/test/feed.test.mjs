import assert from "node:assert/strict";
import { test } from "node:test";
import { source, folder } from "./glass-source.ts";

const scene = await source(folder + "FeedScene.kt");

test("P006 FEED opens the three local scenes with stable item identity", async () => {
  assert.ok(scene.includes("DesignButton(direction, changeDirection)"));
  assert.ok(scene.includes("items(state.tab.items, key = { it.name })"));
  for (const [cover, title, action] of /** @type {const} */ ([
    ["recordCover", "lesson_title", "openLesson"],
    ["episodeCover", "player_title", "openEpisode"],
    ["clubCover", "club_title", "openClub"],
  ])) {
    assert.ok(scene.includes("." + cover + "(direction)"));
    assert.ok(scene.includes("R.string." + title));
    assert.ok(scene.includes("onClick = " + action));
  }
  const state = await source(folder + "FeedState.kt");
  assert.doesNotMatch(
    scene + state,
    /mutableStateOf|rememberSaveable|android\.net|java\.io|PhoneStore|0xFF|rememberInfiniteTransition/u,
  );
});

test("P006 FEED exposes selected tabs and a distinct episode like action", () => {
  assert.ok(scene.includes(".selectableGroup()"));
  assert.ok(scene.includes("role = Role.Tab"));
  assert.ok(scene.includes("role = Role.Checkbox"));
  assert.ok(scene.includes("contentDescription = description"));
  assert.ok(scene.includes("update(state.copy(tab = it))"));
  assert.ok(scene.includes("update(state.copy(episodeLiked = it))"));
  assert.equal(scene.match(/\.toggleable\(/gu)?.length, 1);
  assert.ok(scene.includes("48.dp"));
});

test("P006 FEED localizes both tabs, episode and spoken like count", async () => {
  const en = await source("res/values/feed.xml");
  const hi = await source("res/values-hi/feed.xml");
  for (const [key, english, hindi] of /** @type {const} */ ([
    ["for_you", "For you", "आपके लिए"],
    ["latest", "Latest", "नया"],
    ["episode", "Episode", "एपिसोड"],
    ["like", "Like this episode, %1$d likes", "एपिसोड पसंद करें, %1$d पसंद"],
  ])) {
    assert.ok(en.includes('<string name="feed_' + key + '">' + english + "</string>"));
    assert.ok(hi.includes('<string name="feed_' + key + '">' + hindi + "</string>"));
    assert.ok(scene.includes("R.string.feed_" + key));
  }
});
