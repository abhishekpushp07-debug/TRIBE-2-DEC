// @ts-check
// P001-A.I version 2, opt-in integration test: the real script installs from Google's servers into a temporary HOME and
// ANDROID_HOME (about 300 MB downloaded and 800 MB written, all deleted afterwards). It registers no test unless asked:
//   ANDROID_SDK_INTEGRATION=1 node --test --test-reporter=spec scripts/test/p001-android-sdk.integration.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SCRIPT = join(import.meta.dirname, "..", "p001", "android-sdk.sh");
const SECRET_VARIABLES = ["JAVA_TOOL_OPTIONS", "_JAVA_OPTIONS", "JDK_JAVA_OPTIONS", "HTTPS_PROXY", "https_proxy", "HTTP_PROXY",
  "http_proxy", "ALL_PROXY", "all_proxy", "NO_PROXY", "no_proxy", "GH_TOKEN", "GITHUB_TOKEN", "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY", "CLOUDSDK_AUTH_ACCESS_TOKEN", "CLOUDSDK_PROXY_ADDRESS"];

if (process.env.ANDROID_SDK_INTEGRATION === "1") {
  test("I1 from zero on Google's servers: installed and checked, a no-op second run, nothing outside the SDK, no metrics", (t) => {
    const dir = mkdtempSync(join(tmpdir(), "p001-sdk-integration-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const home = join(dir, "home");
    const sdk = join(dir, "sdk");
    mkdirSync(home);
    /** @type {Record<string, string | undefined>} */
    const env = { ...process.env, HOME: home, ANDROID_HOME: sdk, ANDROID_USER_HOME: undefined, ANDROID_SDK_ROOT: undefined };
    const run = (/** @type {string[]} */ args) => spawnSync("bash", [SCRIPT, ...args], { encoding: "utf8", timeout: 900_000, env });
    const first = run([]);
    assert.equal(first.status, 0, first.stdout);  // stdout holds only the script's own lines; stderr is never printed here
    assert.deepEqual(first.stdout.split("\n"), ["android-sdk: downloading commandlinetools-linux-17093898_latest.zip",
      "android-sdk: downloading android-cli", "android-sdk: installing: platform-tools platforms;android-37.2 build-tools;36.0.0",
      `android-sdk: installed (${sdk})`, ""]);
    const out = first.stdout + first.stderr;
    const leaked = SECRET_VARIABLES.filter((k) => (process.env[k] ?? "").length >= 8 && out.includes(process.env[k] ?? ""));
    assert.deepEqual(leaked, [], "the output holds the values of these variables");
    assert.equal(/^(NOTE: )?Picked up /m.test(out), false, "a JVM banner reached the output");
    assert.deepEqual(readdirSync(home), [], "the caller's HOME is not written");
    assert.equal(existsSync(join(sdk, ".android", "cli", "analytics")), false, "the CLI recorded usage metrics");
    assert.equal(run(["--check"]).stdout, `android-sdk: complete (${sdk})\n`);
    const second = run([]);
    assert.deepEqual([second.status, second.stdout, second.stderr], [0, `android-sdk: already installed (${sdk})\n`, ""]);
    const revision = (/** @type {string} */ p) => readFileSync(join(sdk, p, "source.properties"), "utf8").match(/^Pkg\.Revision=(.*)$/m)?.[1];
    t.diagnostic(`installed: cmdline-tools ${revision("cmdline-tools/latest")}, platform-tools ${revision("platform-tools")} (newest at install time), build-tools ${revision("build-tools/36.0.0")}`);
  });
}
