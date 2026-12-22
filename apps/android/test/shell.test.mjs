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

const manifest = await read("AndroidManifest.xml");
const icon = await read("res/mipmap-anydpi/ic_launcher.xml");
const store = await read("kotlin/dev/tribe/app/shell/PhoneStore.kt");

test("P006 local launcher allows no backup, cleartext or external link", () => {
  assert.match(manifest, /android:allowBackup="false"/u);
  assert.match(manifest, /android:usesCleartextTraffic="false"/u);
  assert.match(manifest, /android:name="\.MainActivity"/u);
  assert.match(manifest, /android\.intent\.category\.LAUNCHER/u);
  assert.doesNotMatch(manifest, /android\.intent\.action\.VIEW/u);
});

test("P006 the dark launch window matches the static sky", async () => {
  const theme = await read("res/values/themes.xml");
  assert.match(theme, /name="space">#05060F</u);
  assert.match(theme, /android:windowBackground">@color\/space</u);
  assert.match(theme, /android:windowLightStatusBar">false</u);
  assert.match(
    await read("kotlin/dev/tribe/app/ui/Galaxy.kt"),
    /val void: Color = Color\(0xFF05060F\)/u,
  );
});

test("P006 both languages install together, so the switch needs no download", async () => {
  const build = await readFile(new URL("../app/build.gradle.kts", import.meta.url), "utf8");
  assert.ok(build.includes("bundle.language.enableSplit = false"));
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

test("P006 the adaptive launcher reuses the orbit for themed icons", () => {
  assert.ok(icon.includes('<background android:drawable="@color/space" />'));
  for (const layer of ["foreground", "monochrome"]) {
    assert.ok(icon.includes("<" + layer + ' android:drawable="@drawable/orbit" />'), layer);
  }
});
