// @ts-check
// P001-A.I version 3c, opt-in integration test: the real script installs from Google's servers into a temporary HOME and
// ANDROID_HOME (about 300 MB downloaded and 800 MB written, all deleted afterwards). It registers no test unless asked:
//   ANDROID_SDK_INTEGRATION=1 node --test --test-reporter=spec scripts/test/p001-android-sdk.integration.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CANARIES } from "./p001-android-sdk.canaries.mjs";

const SCRIPT = join(import.meta.dirname, "..", "p001", "android-sdk.sh");

if (process.env.ANDROID_SDK_INTEGRATION === "1") {
  test("I1 from zero on Google's servers: installed, a no-op second run, the caller's HOME and its XDG folders untouched, no secret value or JVM banner in the output, no metrics", (t) => {
    const dir = mkdtempSync(join(tmpdir(), "p001-sdk-integration-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const home = join(dir, "home");
    const sdk = join(dir, "sdk");
    mkdirSync(home);
    // The caller's XDG folders are inside its HOME, and JAVA_TOOL_OPTIONS gets a second line, which the JVM echoes alone.
    /** @type {Record<string, string | undefined>} */
    const env = { ...process.env, HOME: home, ANDROID_HOME: sdk, ANDROID_USER_HOME: undefined, ANDROID_SDK_ROOT: undefined,
      XDG_CACHE_HOME: join(home, ".cache"), XDG_CONFIG_HOME: join(home, ".config"), XDG_DATA_HOME: join(home, ".local", "share"),
      JAVA_TOOL_OPTIONS: `${process.env.JAVA_TOOL_OPTIONS ?? ""}\n-Dcanary.second=canary-second-line` };
    const run = () => spawnSync("bash", [SCRIPT], { encoding: "utf8", timeout: 900_000, env });
    const first = run();
    assert.equal(first.status, 0, first.stdout);  // stdout holds only the script's own lines; stderr is never printed here
    assert.deepEqual(first.stdout.split("\n"), ["android-sdk: downloading commandlinetools-linux-17093898_latest.zip",
      "android-sdk: downloading android-cli", "android-sdk: installing: platform-tools platforms;android-37.2 build-tools;36.0.0",
      "android-sdk: Android SDK terms of service and license agreement: https://developer.android.com/studio/terms",
      `android-sdk: installed (${sdk})`, ""]);
    // Every part of 8 or more characters of each value, split at spaces, newlines and URL separators, is looked for; the
    // SDK's own path, which the script prints, is taken out first (a caller's JVM options may name the same folders).
    const out = (first.stdout + first.stderr).replaceAll(sdk, "<sdk>");
    const leaked = Object.keys(CANARIES).filter((k) => (env[k] ?? "").split(/[\s:/@=,;]+/).some((part) => part.length >= 8 && out.includes(part)));
    assert.deepEqual(leaked, [], "the output holds a part of the values of these variables");
    assert.equal(/Picked up /.test(out), false, "a JVM banner reached the output");
    assert.deepEqual(readdirSync(home), [], "the caller's HOME is not written");
    assert.equal(existsSync(join(sdk, ".android", "cli", "analytics")), false, "the CLI recorded usage metrics");
    const second = run();
    assert.deepEqual([second.status, second.stdout, second.stderr], [0, `android-sdk: already installed (${sdk})\n`, ""]);
    const revision = (/** @type {string} */ p) => readFileSync(join(sdk, p, "source.properties"), "utf8").match(/^Pkg\.Revision=(.*)$/m)?.[1];
    t.diagnostic(`installed: cmdline-tools ${revision("cmdline-tools/latest")}, platform-tools ${revision("platform-tools")} (newest at install time), build-tools ${revision("build-tools/36.0.0")}`);
  });
}
