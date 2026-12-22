import assert from "node:assert/strict";
import { test } from "node:test";
import { source, folder } from "./glass-source.ts";

const host = await source(folder + "CompareActivity.kt");
test("P006 the demo routes to all five scenes and keeps feed state when returning", async () => {
  const history = await source(folder + "SceneHistory.kt");
  for (const scene of ["CLASS", "CLUB", "FEED", "PLAYER", "PAYWALL"]) {
    assert.ok(host.includes("Scene." + scene + " ->"), scene);
    assert.ok(history.includes(scene), scene);
  }
  assert.ok(host.includes("remember { mutableStateOf(FeedState()) }"));
  assert.ok(host.includes("Scene.entries.forEach"));
  assert.ok(host.includes("history.open("));
  assert.ok(host.includes("history.back()"));
  assert.ok(host.includes("history.canGoBack && !showing"));
  assert.ok(host.includes("onDismissRequest = dismiss"));
  assert.doesNotMatch(
    host + history,
    /rememberSaveable|PhoneStore|android\.net|getPreferences|intent\.|java\.io/u,
  );
});
test("P006 scene picker offers localized scene labels and a reachable close action", async () => {
  const button = await source(folder + "DesignButton.kt");
  assert.ok(button.includes("48.dp"));
  assert.ok(button.includes("Role.Button"));
  assert.ok(button.includes("contentDescription"));
  const picker = host.slice(host.indexOf("internal fun DesignPicker("));
  assert.ok(picker.includes("R.string.comparison_close"));
  assert.ok(picker.indexOf("R.string.comparison_close") < picker.indexOf(".verticalScroll("));
  for (const name of ["class", "club", "feed", "player", "paywall", "choose", "designs"]) {
    const re = new RegExp('<string name="scenes_' + name + '">([^<]+)</string>', "u");
    for (const lang of ["values", "values-hi"]) {
      const text = await source("res/" + lang + "/scenes.xml");
      assert.match(
        text.match(re)?.[1] ?? "",
        lang === "values" ? /[a-z]/iu : /\p{Script=Devanagari}/u,
        name,
      );
    }
  }
});

test("P006 screen picker outlines only the active radio row", () => {
  const list = host.slice(
    host.indexOf("private fun ScreenList("),
    host.indexOf("private fun DesignList("),
  );
  assert.ok(list.includes("val active = scene == current"));
  assert.ok(
    list.includes("if (active) Modifier.border(2.dp, selected.action, shape) else Modifier"),
  );
  assert.ok(list.includes(".background(if (active) selected.fill else Glass.Deep, shape)"));
  assert.ok(list.includes(".selectable(selected = active, role = Role.RadioButton)"));
  assert.ok(list.includes(".sizeIn(minHeight = 48.dp)"));
  assert.equal(list.match(/\.selectable\(/gu)?.length, 1);
  assert.doesNotMatch(list, /contentDescription|\.clickable|\.semantics/u);
});

test("P006 gives the active scene one localized accessibility pane title", () => {
  const scene = host.slice(
    host.indexOf("LocalConfiguration provides localized.resources.configuration"),
    host.indexOf("if (showing)"),
  );
  assert.equal(host.match(/paneTitle\s*=/gu)?.length ?? 0, 1);
  assert.ok(scene.includes("val title = stringResource(history.current.label)"));
  assert.match(
    scene,
    /Box\(Modifier\.semantics \{ paneTitle = title \}, propagateMinConstraints = true\) \{\s+when \(history\.current\)/u,
  );
  assert.ok(host.includes("stringResource(scene.label)"));
  for (const key of ["class", "club", "feed", "player", "paywall"]) {
    assert.ok(host.includes("Scene." + key.toUpperCase() + " -> R.string.scenes_" + key));
  }
  assert.doesNotMatch(
    host,
    /announceForAccessibility|requestFocus\(|mergeDescendants|clearAndSetSemantics/u,
  );
});

test("P006 comparison dialogs inherit the language selected in the app", () => {
  const comparison = host.slice(
    host.indexOf("internal fun Comparison()"),
    host.indexOf("internal fun DesignPicker("),
  );
  assert.ok(comparison.includes("remember(context, system, language)"));
  assert.ok(comparison.includes("config.setLocale(Locale.forLanguageTag(language))"));
  assert.ok(comparison.includes("LocalResources provides localized.resources,"));
  assert.ok(comparison.indexOf("LocalResources provides") < comparison.indexOf("DesignPicker("));
  assert.doesNotMatch(comparison, /Locale\.setDefault|updateConfiguration|recreate\(/u);
});
