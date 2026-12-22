import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

/** @param {string} path */
async function read(path) {
  try {
    return await readFile(new URL("../app/src/main/" + path, import.meta.url), "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return "";
    throw error;
  }
}

const home = await read("kotlin/dev/tribe/app/shell/Home.kt");

const activity = await read("kotlin/dev/tribe/app/MainActivity.kt");

const manifest = await read("AndroidManifest.xml");
const en = await read("res/values/strings.xml");
const hi = await read("res/values-hi/strings.xml");
const kit = await read("kotlin/dev/tribe/app/shell/ScreenState.kt");
const action = home.slice(home.indexOf("private fun Action("));
const icon = await read("res/mipmap-anydpi/ic_launcher.xml");
const store = await read("kotlin/dev/tribe/app/shell/PhoneStore.kt");
const network = await read("kotlin/dev/tribe/app/shell/NetworkStatus.kt");

test("P006 local launcher allows no backup, cleartext or external link", () => {
  assert.match(manifest, /android:allowBackup="false"/u);
  assert.match(manifest, /android:usesCleartextTraffic="false"/u);
  assert.match(manifest, /android:name="\.MainActivity"/u);
  assert.match(manifest, /android\.intent\.category\.LAUNCHER/u);
  assert.doesNotMatch(manifest, /android\.intent\.action\.VIEW/u);
  assert.deepEqual(manifest.match(/<uses-permission[^>]*>/gu), [
    '<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />',
  ]);
});

test("P006 every Home state and action has English and Hindi copy", () => {
  const keys = "loading empty ready failed access_changed retry change_language offline";
  for (const key of keys.split(" ")) {
    const pattern = new RegExp('<string name="' + key + '">([^<]+)</string>', "u");
    assert.match(en.match(pattern)?.[1] ?? "", /[A-Za-z]/u, key);
    assert.match(hi.match(pattern)?.[1] ?? "", /\p{Script=Devanagari}/u, key);
  }
  assert.match(en, /<string name="app_name" translatable="false">Tribe<\/string>/u);
  assert.doesNotMatch(hi, /name="app_name"/u);
});

test("P006 the dark launch window matches the static sky", async () => {
  const theme = await read("res/values/themes.xml");
  assert.match(theme, /name="space">#05060F</u);
  assert.match(theme, /android:windowBackground">@color\/space</u);
  assert.match(theme, /android:windowLightStatusBar">false</u);
  assert.match(activity, /setContent\s*\{/u);
  assert.match(home, /verticalScroll\(/u);
});

test("P006 state kit covers all five states and keeps data on Ready only", () => {
  for (const tag of ["Loading", "Empty", "AccessChanged"]) {
    assert.ok(kit.includes("data object " + tag + " : ScreenState<Nothing>"), tag);
  }
  assert.ok(kit.includes("class Failed private constructor("));
  assert.ok(kit.includes("val retry: (() -> Unit)?"));
  assert.ok(kit.includes("constructor(retry: () -> Unit) : this(R.string.failed, retry)"));
  assert.ok(kit.includes(") : ScreenState<Nothing> {"));
  assert.match(kit, /data class Ready<T>\(val data: T\)/u);
  assert.ok(home.includes("Title(stringResource(state.text))"));
  assert.ok(home.includes("state.retry?.let"));
  for (const key of ["loading", "empty", "ready", "access_changed"]) {
    assert.ok(home.includes("R.string." + key + ")"), key);
  }
});

const palette = await read("kotlin/dev/tribe/app/shell/Galaxy.kt");
/** @param {string} key */
function rgb(key) {
  const match = new RegExp("val " + key + " = Color\\(0xFF([A-F0-9]{6})\\)", "u").exec(palette);
  const hex = match?.[1];
  assert.ok(hex !== undefined, key);
  return [0, 2, 4].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
}
/** @param {number[]} channels */
function luminance(channels) {
  const [r = NaN, g = NaN, b = NaN] = channels.map((c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** @param {number[]} base @param {number} alpha */
function tint(base, alpha, cloud = rgb("Cloud")) {
  return base.map((c, i) => c * (1 - alpha) + (cloud[i] ?? NaN) * alpha);
}

const opacity = Number(/const val GlassAlpha = ([\d.]+)f/u.exec(palette)?.[1]);

test("P006 both text colours meet 4.5 to 1 over the brightest glass fill", () => {
  assert.ok(opacity >= 0.08 && opacity <= 0.14);
  const glass = tint(rgb("Nebula"), opacity);
  for (const ink of ["Star", "Muted"]) {
    assert.ok((luminance(rgb(ink)) + 0.05) / (luminance(glass) + 0.05) >= 4.5, ink);
  }
});

test("P006 Home action contrast survives stars and the retry panel", () => {
  assert.match(action, /\.background\(Galaxy\.Deep\)\s*\.background\(Galaxy\.Glass\)/u);
  assert.ok(action.includes(".border(1.dp, Galaxy.Cloud, CircleShape)"));
  assert.ok(action.includes("color = Galaxy.Star"));
  assert.ok(action.includes("textAlign = TextAlign.Center"), "center each wrapped action line");
  const starAlpha = Number(/point, alpha = ([\d.]+)f/u.exec(palette)?.[1]);
  const sky = tint(rgb("Nebula"), starAlpha);
  const fill = tint(rgb("Deep"), opacity);
  assert.ok(home.includes(".background(Galaxy.Deep.copy(alpha = 0.85f), shape)"));
  const panel = tint(tint(sky, 0.85, rgb("Deep")), opacity);
  assert.ok((luminance(rgb("Star")) + 0.05) / (luminance(fill) + 0.05) >= 4.5);
  for (const surface of [fill, sky, panel]) {
    assert.ok((luminance(rgb("Cloud")) + 0.05) / (luminance(surface) + 0.05) >= 3);
  }
});

test("P006 private landing IDs expose no URL, action or personal data", async () => {
  const routes = await read("kotlin/dev/tribe/app/shell/SessionRoutes.kt");
  const ids = [...routes.matchAll(/^ +[A-Z_]+\("([^"]+)"\)/gmu)].map(([, id]) => id);
  assert.deepEqual(ids, ["library", "studio", "account_notices"]);
});

test("P006 launcher uses an adaptive orbit on the same dark background", async () => {
  assert.match(manifest, /android:icon="@mipmap\/ic_launcher"/u);
  assert.match(icon, /<adaptive-icon/u);
  assert.match(icon, /@drawable\/orbit/u);
  assert.match(icon, /@color\/space/u);
  const planet = await read("res/drawable/orbit.xml");
  assert.match(planet, /android:viewportWidth="108"/u);
  assert.match(planet, /android:viewportHeight="108"/u);
});

test("P006 phone data uses AndroidKeyStore and app-private atomic storage", async () => {
  assert.match(store, /"AndroidKeyStore"/u);
  assert.match(store, /KeyProperties\.BLOCK_MODE_GCM/u);
  assert.match(store, /context\.noBackupFilesDir/u);
  assert.match(store, /AtomicFile\(/u);
  assert.doesNotMatch(store, /SharedPreferences|Log\.|println\(/u);
  const record = await read("kotlin/dev/tribe/app/shell/PhoneRecord.kt");
  assert.match(record, /"AES\/GCM\/NoPadding"/u);
  assert.doesNotMatch(record, /sharedToken|data class PhoneRecord/u);
});

test("P006 first launch initializes the device off the UI thread and allows retry", () => {
  assert.match(
    activity,
    /withContext\(Dispatchers\.IO\)\s*\{\s*PhoneStore\.update\(applicationContext\)/u,
  );
  assert.match(activity, /ScreenState\.Failed/u);
  assert.doesNotMatch(activity, /\.personalToken|\.device|printStackTrace|Log\./u);
});

test("P006 large type can extend the panel past a short viewport", () => {
  const styles = [...home.matchAll(/fontSize = (\d+)\.sp,\s*lineHeight = (\d+)\.sp/gu)];
  assert.equal(styles.length, home.match(/TextStyle\(/gu)?.length);
  assert.ok(styles.length > 0);
  for (const [, size, height] of styles) assert.ok(Number(height) >= 1.5 * Number(size));
  assert.doesNotMatch(home, /Box\(Modifier\.weight\(/u);
  assert.match(home, /verticalScroll\(rememberScrollState\(\)\)\s*\.heightIn\(min = maxHeight\)/u);
});

test("P006 an obsolete language preference cannot crash Home", () => {
  assert.ok(activity.includes("var choice by rememberSaveable { mutableStateOf<String?>(null) }"));
  assert.equal(activity.match(/rememberSaveable\s*\{/gu)?.length, 1);
  assert.ok(activity.includes("if (choice == null) choice = saved"));
  assert.doesNotMatch(activity, /settings\.getString\("language"/u);
  assert.match(activity, /settings\.all\["language"\] as\? String/u);
});

test("P006 offline status follows Home visibility and changes without polling", () => {
  assert.match(activity, /collectAsStateWithLifecycle/u);
  assert.match(home, /if \(offline\)/u);
  assert.match(home, /stringResource\(R\.string\.offline\)/u);
  assert.match(network, /registerDefaultNetworkCallback/u);
  assert.match(network, /unregisterNetworkCallback/u);
  assert.match(network, /NET_CAPABILITY_VALIDATED/u);
  assert.doesNotMatch(network, /Thread\.sleep|delay\(/u);
});

test("P006 bounded phone reads include the post-write verification", () => {
  assert.doesNotMatch(store, /file\.readFully\(/u);
  assert.match(store, /file\.openRead\(\)\.use\(PhoneRecord::readBounded\)/u);
  assert.match(store, /read\(file\)\.contentEquals\(encrypted\)/u);
});

test("P006 unavailable optional settings cannot prevent a local Home", () => {
  assert.match(activity, /displayOption \{ getPreferences\(MODE_PRIVATE\) \}/u);
  assert.match(activity, /displayOption \{ settings\?\.edit \{/u);
  assert.match(network, /displayOption \{ service\.unregisterNetworkCallback/u);
});

test("P006 problem responses yield local copy only in both languages", () => {
  /** @type {[string, string, string][]} */
  const copy = [
    [
      "limit",
      "Too many tries. Wait a little and try again.",
      "बहुत ज़्यादा कोशिशें हुईं। थोड़ी देर बाद फिर कोशिश करें।",
    ],
    [
      "unavailable",
      "Tribe is temporarily unavailable. Try again shortly.",
      "अभी ट्राइब नहीं खुल रहा है। थोड़ी देर में फिर कोशिश करें।",
    ],
    ["sign_in", "Please sign in again.", "फिर से साइन इन करें।"],
    ["forbidden", "You don’t have access to this.", "आप इसे नहीं देख सकते।"],
    ["missing", "This is no longer available.", "यह अब उपलब्ध नहीं है।"],
    ["invalid", "Check the details you entered.", "भरी हुई जानकारी जाँचें।"],
    ["size", "This is too large to send.", "आकार बहुत बड़ा है। इसे भेज नहीं सकते।"],
    ["generic", "Something went wrong. Try again later.", "कुछ गड़बड़ हुई। बाद में फिर कोशिश करें।"],
    ["network", "Check your connection and try again.", "अपना कनेक्शन जाँचें और फिर कोशिश करें।"],
  ];
  for (const [key, english, hindi] of copy) {
    const start = '<string name="problem_' + key + '">';
    assert.ok(en.includes(start + english + "</string>"), english);
    assert.ok(hi.includes(start + hindi + "</string>"), hindi);
  }
});

test("P006 problem mapping accepts no server copy and stores no raw problem fields", () => {
  assert.ok(kit.includes("fun problem(status: Int, code: String): Failed"));
  const fields = kit.split("class Failed private constructor(")[1]?.split(") : ScreenState")[0];
  assert.deepEqual(fields?.match(/val \w+/gu), ["val text", "val retry"]);
  assert.ok(fields.includes("@StringRes val text: Int"));
  assert.doesNotMatch(kit, /Log\.|println\(|printStackTrace|correlationId|Throwable/u);
});

test("P006 the language action wraps before it can squeeze the brand", () => {
  const header = home.slice(home.indexOf("internal fun Home("), home.indexOf("if (offline)"));
  assert.ok(header.includes("FlowRow("), "use measured wrapping for the language action");
  assert.match(header, /verticalArrangement = Arrangement\.spacedBy\([1-9]\d*\.dp\)/u);
  assert.doesNotMatch(header, /weight\(|maxLines|ellipsis|autoSize/iu);
  assert.match(
    header,
    /R\.string\.app_name[\s\S]+R\.string\.other_language[\s\S]+R\.string\.change_language/u,
  );
});

test("P006 a touch target has one spoken label and keeps its click action", () => {
  assert.ok(action.includes("sizeIn(minWidth = 48.dp, minHeight = 48.dp)"));
  const click = action.indexOf(".clickable(role = Role.Button, onClick = onClick)");
  const spoken = action.indexOf(".clearAndSetSemantics { contentDescription = description }");
  assert.ok(click >= 0 && spoken > click, "keep the click and replace the child label");
});

test("P006 no app data domain is eligible for backup or device transfer", async () => {
  assert.ok(manifest.includes('android:fullBackupContent="false"'));
  assert.ok(manifest.includes('android:dataExtractionRules="@xml/data_extraction_rules"'));
  assert.doesNotMatch(manifest, /android:backupAgent/u);
  const rules = await read("res/xml/data_extraction_rules.xml");
  const local = ["root", "file", "database", "sharedpref"];
  const domains = [...local, "external", ...local.map((name) => "device_" + name)];
  const modes = ["cloud-backup", "device-transfer", 'cross-platform-transfer platform="ios"'];
  const blocks = modes.map((mode) =>
    [
      "<" + mode + ">",
      ...domains.map((name) => '<exclude domain="' + name + '" path="." />'),
      "</" + mode.replace(' platform="ios"', "") + ">",
    ].join(""),
  );
  assert.equal(
    rules.trim().replace(/>\s+</gu, "><"),
    "<data-extraction-rules>" + blocks.join("") + "</data-extraction-rules>",
  );
});

test("P006 both languages install together and switching uses a nonblocking edit", async () => {
  const build = await readFile(new URL("../app/build.gradle.kts", import.meta.url), "utf8");
  assert.ok(build.includes("bundle.language.enableSplit = false"));
  assert.ok(activity.includes("import androidx.core.content.edit"));
  assert.ok(activity.includes('displayOption { settings?.edit { putString("language", next) } }'));
});

test("P006 the adaptive launcher reuses the orbit for themed icons", () => {
  assert.ok(icon.includes('<background android:drawable="@color/space" />'));
  for (const layer of ["foreground", "monochrome"]) {
    assert.ok(icon.includes("<" + layer + ' android:drawable="@drawable/orbit" />'), layer);
  }
});
