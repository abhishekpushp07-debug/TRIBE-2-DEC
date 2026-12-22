import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const main = new URL("../app/src/main/", import.meta.url);
const folder = "kotlin/dev/tribe/app/";
/** @param {string} name */
function source(name) {
  return readFile(new URL(name, main), "utf8");
}
const activity = await source(folder + "MainActivity.kt");
const home = await source(folder + "shell/Home.kt");
const en = await source("res/values/strings.xml");
const hi = await source("res/values-hi/strings.xml");
const picker = await source("kotlin/dev/tribe/app/shell/LanguageSettings.kt");

test("P006 Settings language mode follows device changes and keeps the shortcut", () => {
  assert.ok(activity.includes("Home(state, offline, choice.supportedLanguage()) { next ->"));
  assert.ok(activity.includes("choice = next.orEmpty()"));
  assert.ok(activity.includes('settings?.edit { putString("language", next) }'));
  assert.ok(activity.includes("choice.supportedLanguage()?.let { config.setLocale("));
  assert.ok(home.includes("choose(shortcut)"));
  assert.doesNotMatch(activity, /config\.locales\[0\]/u);
});

test("P006 Settings uses the visible translation for the shortcut and names every choice", () => {
  assert.ok(home.includes("val shortcut = stringResource(R.string.language_target)"));
  assert.ok(en.includes('<string name="language_target">hi</string>'));
  assert.ok(hi.includes('<string name="language_target">en</string>'));
  for (const { name, english, hindi } of [
    { name: "settings", english: "Settings", hindi: "सेटिंग्स" },
    { name: "back", english: "Back", hindi: "वापस" },
    { name: "language", english: "Language", hindi: "भाषा" },
    { name: "phone_language", english: "Phone language", hindi: "फ़ोन की भाषा" },
  ]) {
    assert.ok(en.includes(`name="${name}">${english}</string>`));
    assert.ok(hi.includes(`name="${name}">${hindi}</string>`));
  }
  assert.ok(picker.includes("Option(R.string.phone_language, null)"));
  assert.ok(picker.includes('Option(R.string.language_en, "en")'));
  assert.ok(picker.includes('Option(R.string.language_hi, "hi")'));
});

test("P006 Settings exposes a single selected option and exits without changing Home", () => {
  assert.ok(home.includes("BackHandler(settings) { settings = false }"));
  assert.ok(home.includes("settings = !settings"));
  assert.match(
    home,
    /LanguageSettings\(language\) \{ next ->\s*settings = false\s*choose\(next\)/u,
  );
  assert.ok(picker.includes("paneTitle = title"));
  assert.ok(picker.includes("heading()"));
  assert.ok(picker.includes("selectableGroup()"));
  assert.ok(picker.includes("val selected = language == tag"));
  assert.ok(picker.includes("Role.RadioButton"));
  assert.ok(picker.includes("heightIn(min = 48.dp)"));
  assert.ok(picker.includes("choose(tag)"));
  assert.doesNotMatch(picker, /maxLines|ellipsis|android\.net|android\.content/u);
});

test("P006 Settings restores once without delaying startup or retry", () => {
  const read = activity.indexOf("LaunchedEffect(Unit)");
  const start = activity.indexOf("LaunchedEffect(attempt)");
  assert.ok(read >= 0 && start > read, "language and phone startup need separate effects");
  const restore = activity.slice(read, start);
  assert.ok(restore.includes("withContext(languageIO)"));
  assert.ok(restore.includes('settings.all["language"]'));
  assert.ok(restore.includes("if (choice == null) choice = saved"));
  assert.ok(activity.slice(start).includes("PhoneStore.update(applicationContext)"));
  assert.doesNotMatch(activity.slice(start), /settings\.all/u);
});

test("P006 Settings keeps ordered language edits off the UI thread", () => {
  assert.ok(activity.includes("val languageIO = Dispatchers.IO.limitedParallelism(1)"));
  assert.ok(activity.includes("val languageEdits = CoroutineScope(SupervisorJob() + languageIO)"));
  assert.match(
    activity,
    /choice = next\.orEmpty\(\)\s*languageEdits\.launch \{\s*displayOption \{ settings\?\.edit \{/u,
  );
  assert.doesNotMatch(activity, /\.commit\(|runBlocking/u);
});

const galaxy = await source(folder + "shell/Galaxy.kt");
const ring = galaxy.slice(galaxy.indexOf("internal fun Modifier.focusOutline("));

test("P006 Settings focus ring follows keyboard focus without covering labels", () => {
  assert.ok(ring.includes("onFocusChanged { focused = it.isFocused }"));
  assert.match(ring, /\.drawBehind \{\s*if \(focused\) \{/u);
  assert.ok(ring.includes("val offset = 3.dp.toPx()"));
  assert.ok(ring.includes("Offset(-offset, -offset)"));
  assert.ok(ring.includes("Size(size.width + 2 * offset, size.height + 2 * offset)"));
  assert.ok(ring.includes("style = Stroke(2.dp.toPx())"));
  assert.match(ring, /drawRoundRect\(\s*color = Galaxy\.Star,/u);
  assert.doesNotMatch(ring, /padding\(|sizeIn\(|semantics\s*\{|focusable\(/u);
});

test("P006 Settings and Home actions share a focus ring before their input targets", () => {
  const action = home.slice(home.indexOf("private fun Action("));
  assert.match(action, /\.focusOutline\(\)\s*\.clip\(CircleShape\)/u);
  assert.match(picker, /\.focusOutline\(8\.dp\)\s*\.selectable\(selected,/u);
  assert.ok(picker.includes("if (selected) drawCircle(Galaxy.Blue, 6.dp.toPx())"));
  assert.doesNotMatch(picker, /requestFocus\(/u);
  assert.doesNotMatch(home + picker, /focusOrder\(|onKeyEvent\(/u);
});

test("P006 Settings keeps the focused control and outline in view after a resize", () => {
  assert.ok(ring.includes("remember { BringIntoViewRequester() }"));
  assert.ok(ring.includes("bringIntoViewRequester(requester)"));
  assert.ok(ring.includes("onSizeChanged { bounds = it }"));
  assert.ok(ring.includes("val margin = with(LocalDensity.current) { 4.dp.toPx() }"));
  assert.ok(ring.includes("LaunchedEffect(focused, bounds, margin)"));
  assert.ok(ring.includes("if (focused && bounds != IntSize.Zero)"));
  assert.ok(
    ring.includes("requester.bringIntoView(Rect(Offset.Zero, bounds.toSize()).inflate(margin))"),
  );
});

test("P006 Settings returns keyboard focus to the opener after a pane closes", () => {
  assert.ok(home.includes("val opener = remember { FocusRequester() }"));
  assert.ok(home.includes("var wasOpen by remember { mutableStateOf(false) }"));
  assert.match(
    home,
    /LaunchedEffect\(settings\) \{\s*if \(wasOpen && !settings && input.inputMode == InputMode.Keyboard\) \{\s*opener.requestFocus\(\)\s*\}\s*wasOpen = settings/u,
  );
  assert.match(
    home,
    /R.string.back else R.string.settings\),\s*modifier = Modifier.focusRequester\(opener\)/u,
  );
  assert.equal(home.match(/requestFocus\(/gu)?.length, 1);
});
