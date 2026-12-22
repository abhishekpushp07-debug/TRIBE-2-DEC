import assert from "node:assert/strict";
import { test } from "node:test";
import { folder, source } from "./glass-source.ts";

const host = await source(folder + "CompareActivity.kt");
const guide = await source(folder + "DesignGuide.kt");

test("P006 the guide opens in the picker and returns without pushing a scene", async () => {
  const picker = host.slice(
    host.indexOf("internal fun DesignPicker("),
    host.indexOf("private fun ScreenList("),
  );
  assert.match(picker, /DesignGuide\(selected\) \{ guide = false \}/u);
  assert.match(picker, /R\.string\.guide_title\), selected, \{ guide = true \}/u);
  assert.doesNotMatch(await source(folder + "SceneHistory.kt"), /GUIDE/u);
  assert.match(guide, /onDismissRequest = back/u);
  assert.match(guide, /usePlatformDefaultWidth = false/u);
  assert.ok(guide.includes("R.string.guide_back"));
  assert.ok(guide.indexOf("R.string.guide_back") < guide.indexOf(".verticalScroll("));
  assert.doesNotMatch(
    guide,
    /getPreferences|android\.net|rememberSaveable|PhoneStore|java\.io|SceneHistory/u,
  );
});

test("P006 the guide displays live token values and resets its own timeline", () => {
  for (const symbol of [
    "direction.action",
    "Glass.Star",
    "Glass.Deep",
    "direction.display.fontSize",
    "Glass.Body.fontSize",
    ".toArgb()",
    ".galaxy(direction)",
    "direction.rim",
    "direction.fill",
  ])
    assert.ok(guide.includes(symbol), symbol);
  assert.doesNotMatch(guide, /0x[\dA-F]{6}|\d+\.sp\b/iu);
  assert.ok(guide.includes("remember { mutableStateOf(PlayerState()) }"));
  assert.ok(guide.includes("Timeline(direction, sample) { sample = it }"));
  assert.ok(guide.includes("sample = PlayerState()"));
  assert.ok(guide.includes("sample.seconds, PlayerState.DURATION"));
});

test("P006 both scripts describe the guide and keep matching format arguments", async () => {
  const en = await source("res/values/guide.xml");
  const hi = await source("res/values-hi/guide.xml");
  for (const key of [
    "title",
    "back",
    "colours",
    "ink",
    "surface",
    "action",
    "type",
    "sizes",
    "timeline",
    "reset",
  ]) {
    const pattern = new RegExp('<string name="guide_' + key + '">([^<]+)</string>', "u");
    const a = en.match(pattern)?.[1] ?? "";
    const b = hi.match(pattern)?.[1] ?? "";
    assert.match(a, /[a-z]/iu, key);
    assert.match(b, /\p{Script=Devanagari}/u, key);
    assert.deepEqual(a.match(/%\d+\$[ds]/gu), b.match(/%\d+\$[ds]/gu));
    if (key === "sizes") {
      for (const copy of [a, b]) {
        assert.ok(copy.includes("\\u00a0%1$d\\u00a0sp"), copy);
        assert.ok(copy.includes("\\u00a0%2$d\\u00a0sp"), copy);
      }
    }
    assert.ok((host + guide).includes("R.string.guide_" + key));
  }
});

test("P006 the Home preview advances independently and retries locally", () => {
  assert.ok(guide.includes("StateSample(direction)"));
  assert.ok(guide.indexOf("StateSample(direction)") > guide.indexOf("TimelineSample(direction)"));
  const sample = guide.slice(guide.indexOf("private fun StateSample("));
  assert.ok(sample.includes("remember { mutableIntStateOf(0) }"));
  assert.ok(sample.includes("ScreenState.Failed { step = 2 }"));
  assert.ok(sample.includes("(step + 1) % 5"));
  assert.doesNotMatch(sample, /rememberSaveable|LaunchedEffect|Handler|SessionRoutes|PlayerState/u);
});

test("P006 the glass panel replaces content across all five shell states", () => {
  assert.ok(guide.includes("import dev.tribe.app.shell.ScreenState"));
  const panel = guide.slice(guide.indexOf("internal fun GlassState("));
  assert.ok(panel.includes("when (state)"));
  assert.ok(panel.includes("LiveRegionMode.Polite"));
  for (const name of ["Loading", "Empty", "Ready", "AccessChanged", "Failed"]) {
    assert.ok(panel.includes("ScreenState." + name + " ->"), name);
  }
  for (const key of ["loading", "empty", "empty_detail", "ready", "access_changed", "retry"]) {
    assert.ok(panel.includes("R.string." + key + ")"), key);
  }
  assert.ok(panel.includes("state.retry?.let"));
  assert.ok(panel.includes("stringResource(state.text)"));
  assert.equal(panel.match(/state\.data/gu)?.length, 1);
  assert.ok(panel.includes("Skeleton("));
  assert.doesNotMatch(
    panel,
    /AnimatedContent|Crossfade|rememberInfiniteTransition|rememberSaveable/u,
  );
});

test("P006 state preview copy includes the current step in both languages", async () => {
  for (const folderName of ["values", "values-hi"]) {
    const copy = await source("res/" + folderName + "/guide.xml");
    assert.match(copy, /name="guide_states">[^<]*%1\$d\/5<\/string>/u);
    const next = /name="guide_next_state">([^<]+)<\/string>/u.exec(copy)?.[1] ?? "";
    assert.equal(next, folderName === "values" ? "Next state" : "अगली स्थिति");
  }
});
