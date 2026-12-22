import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

/** @param {string} path */
async function source(path) {
  try {
    return await readFile(new URL("../app/" + path, import.meta.url), "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return "";
    throw error;
  }
}

test("P006 normal debug and release installs keep their own launcher", async () => {
  const build = await source("build.gradle.kts");
  assert.ok(build.includes('providers.gradleProperty("tribeCompare").orNull == "true"'));
  assert.ok(build.includes('buildTypes.getByName("debug").applicationIdSuffix = ".compare"'));
  assert.ok(
    build.includes(
      'sourceSets.getByName("debug").manifest.srcFile("src/debug/compare/AndroidManifest.xml")',
    ),
  );
  const main = await source("src/main/AndroidManifest.xml");
  assert.doesNotMatch(main, /CompareActivity/u);
  const demo = await source("src/debug/compare/AndroidManifest.xml");
  assert.ok(demo.includes('android:name=".MainActivity" tools:node="remove"'));
  assert.ok(demo.includes('android:name=".glass.CompareActivity"'));
  assert.ok(
    demo.includes('android:name="android.permission.ACCESS_NETWORK_STATE" tools:node="remove"'),
  );
  assert.equal(demo.match(/android.intent.category.LAUNCHER/gu)?.length, 1);
  assert.doesNotMatch(demo, /android\.permission\.INTERNET|android.intent.action.VIEW/u);
});

test("P006 the local picker preserves the lesson and needs no stored identity", async () => {
  const activity = await source("src/debug/kotlin/dev/tribe/app/glass/CompareActivity.kt");
  assert.ok(activity.includes("ClassScene(direction)"));
  assert.ok(activity.includes("Direction.entries"));
  assert.ok(activity.includes("Dialog(onDismissRequest = dismiss)"));
  assert.ok(activity.includes("48.dp"));
  assert.doesNotMatch(
    activity,
    /getPreferences|rememberSaveable|PhoneStore|intent\.|TribeApplication|android\.net|key\(direction/u,
  );
  const en = await source("src/debug/res/values/compare.xml");
  const hi = await source("src/debug/res/values-hi/compare.xml");
  assert.ok(en.includes(">Choose a design<"));
  assert.ok(hi.includes(">डिज़ाइन चुनें<"));
  assert.ok(en.includes(">हिन्दी<"));
  assert.ok(hi.includes(">English<"));
});
