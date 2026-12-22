import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { access, constants, readFile } from "node:fs/promises";
import { test } from "node:test";

const files = new URL("../", import.meta.url);

/** @param {string} path */
async function source(path) {
  const file = new URL(path, files);
  await assert.doesNotReject(access(file, constants.R_OK), path);
  return readFile(file, "utf8");
}

test("P006-A.1B keeps one native client and one profile producer", async () => {
  const settings = await source("settings.gradle.kts");
  assert.deepEqual(settings.match(/include\(.+\)/gu), ['include(":app", ":baselineprofile")']);
  assert.match(settings, /RepositoriesMode\.FAIL_ON_PROJECT_REPOS/u);
  assert.doesNotMatch(await source("build.gradle.kts"), /multiplatform/iu);
  assert.match(await source("baselineprofile/build.gradle.kts"), /targetProjectPath = ":app"/u);
  const app = await source("app/build.gradle.kts");
  assert.match(app, /baselineProfile\(project\(":baselineprofile"\)\)/u);
  assert.match(app, /compose = true/u);
  assert.match(app, /implementation\(libs\.compose\.foundation\)/u);
});

test("P006-A.1B pins the wrapper, dependencies and metadata verification", async () => {
  const wrapper = await source("gradle/wrapper/gradle-wrapper.properties");
  assert.match(wrapper, /gradle-9\.9\.3-bin\.zip$/mu);
  assert.match(
    wrapper,
    /^distributionSha256Sum=4f2135b741f272acc88c168a52202a0a63fceee0cd61ee753da79694cd2b1e4b$/mu,
  );
  await access(new URL("gradlew", files), constants.X_OK);
  const jar = await readFile(new URL("gradle/wrapper/gradle-wrapper.jar", files));
  assert.equal(
    createHash("sha256").update(jar).digest("hex"),
    "7d3a4ac4de1c32b59bc6a4eb8ecb8e612ccd0cf1ae1e99f66902da64df296172",
  );
  const checksums = await source("gradle/verification-metadata.xml");
  assert.match(checksums, /<verify-metadata>true<\/verify-metadata>/u);
  assert.doesNotMatch(checksums, /<trusted-artifact/u);
  const catalog = await source("gradle/libs.versions.toml");
  for (const [, version] of catalog.matchAll(/^\w+ = "([\d.]+)"$/gmu)) {
    assert.ok(version !== undefined);
    assert.ok(checksums.includes(`version="${version}"`), version);
  }
});

test("a fresh machine finds the checksum of each pinned Guava and of its parent file", async () => {
  const checksums = await source("gradle/verification-metadata.xml");
  /** @param {string} name */
  const versions = (name) =>
    [...checksums.matchAll(/<component group="([^"]+)" name="([^"]+)" version="([^"]+)">/gu)]
      .filter(([, , found]) => found === name)
      .map(([, , , version]) => version);
  const parents = versions("guava-parent");
  assert.ok(parents.length > 0);
  assert.deepEqual(
    versions("guava").filter((version) => !parents.includes(version)),
    [],
  );
});

test("P006-A.1B shrinks release builds without a debug signing key", async () => {
  const app = await source("app/build.gradle.kts");
  assert.match(app, /release \{\s+isMinifyEnabled = true\s+isShrinkResources = true/u);
  assert.match(app, /getDefaultProguardFile\("proguard-android-optimize\.txt"\)/u);
  assert.doesNotMatch(app, /signingConfig/u);
  assert.match(app, /warningsAsErrors = true/u);
  assert.match(app, /checkDependencies = true/u);
  assert.match(app, /allWarningsAsErrors\.set\(true\)/u);
  assert.doesNotMatch(await source("gradle.properties"), /verification=(off|lenient)/u);
  assert.match(await source(".gitignore"), /^build\/$/mu);
});

test("P006-A.1Q records useful content and excludes the loading frame", async () => {
  const main = await source("app/src/main/kotlin/dev/tribe/app/MainActivity.kt");
  assert.match(
    main,
    /ReportDrawnWhen\s*\{\s*state is ScreenState\.Empty \|\| state is ScreenState\.Ready\s*\}/u,
  );
});

test("P006-A.1Q the baseline and five cold launches require the localized Home", async () => {
  const launch = await source(
    "baselineprofile/src/main/kotlin/dev/tribe/app/baselineprofile/Startup.kt",
  );
  assert.match(launch, /BaselineProfileRule\(/u);
  assert.match(launch, /StartupTimingMetric\(/u);
  assert.match(launch, /startupMode = StartupMode\.COLD/u);
  assert.match(launch, /iterations = 5,/u);
  const config = await source("app/build.gradle.kts");
  const appId = /applicationId = "([^"]+)"/u.exec(config)?.[1];
  assert.ok(appId !== undefined && launch.includes('"' + appId + '"'));
  for (const folder of ["values", "values-hi"]) {
    const file = await source("app/src/main/res/" + folder + "/strings.xml");
    const label = /name="empty">([^<]+)</u.exec(file)?.[1];
    assert.ok(label !== undefined && launch.includes(label));
  }
  assert.match(launch, /startActivityAndWait\(\)/u);
  assert.match(launch, /Until\.hasObject/u);
});
