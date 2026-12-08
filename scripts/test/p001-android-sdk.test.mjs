// @ts-check
// P001-A.I version 2: the Android SDK installer against fixture SDK folders and a stub Android CLI. No network: every
// proxy variable points at a .invalid host, and a copy of the script downloads only fixture files (file:// URLs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

const SCRIPT = join(import.meta.dirname, "..", "p001", "android-sdk.sh");
/** What --check requires, in its order: the tools and the CLI (both pinned), then the packages (platform-tools unpinned). */
const ITEMS = ["cmdline-tools;latest", "android-cli;1.1.17123800", "platform-tools", "platforms;android-37.2", "build-tools;36.0.0"];
const PACKAGES = ITEMS.slice(2);
const CLI_BYTES = "fixture android-cli\n";
const FAKE_TOKEN = ["gh", "p_", "Fake0123456789fake0123456789FAKE0123"].join("");  // assembled, so no token sits in the source
/** A canary for every secret-bearing variable; the proxies point at .invalid hosts, so nothing reaches the network. */
const CANARIES = {
  JAVA_TOOL_OPTIONS: "-Dhttps.proxyHost=canary-jto.invalid -Dhttps.proxyPort=9 -Djavax.net.ssl.trustStore=/canary/jto/trust.jks",
  _JAVA_OPTIONS: "-Dcanary.java.options=canary-underscore-java-options",
  JDK_JAVA_OPTIONS: "-Dcanary.jdk.options=canary-jdk-java-options",
  HTTPS_PROXY: "http://canary-https-proxy.invalid:9", https_proxy: "http://canary-https-proxy-lower.invalid:9",
  HTTP_PROXY: "http://canary-http-proxy.invalid:9", http_proxy: "http://canary-http-proxy-lower.invalid:9",
  ALL_PROXY: "http://canary-all-proxy.invalid:9", all_proxy: "http://canary-all-proxy-lower.invalid:9",
  NO_PROXY: "canary-no-proxy.invalid", no_proxy: "canary-no-proxy-lower.invalid",
  GH_TOKEN: "canary-gh-token-0123456789", GITHUB_TOKEN: "canary-github-token-0123456789",
  AWS_SECRET_ACCESS_KEY: "canary-aws-secret-access-key-0123456789",
};

/** @typedef {{ dir: string, sdk: string, home: string, calls: string }} Fixture */
/** @typedef {{ mode?: "install" | "none" | "fail", delay?: number }} StubOptions */
/** @typedef {{ home: string, userHome: string, cli: string, args: string[] }} Call */

/** A fresh folder (its name has a space, as a path may) holding an empty HOME; removed after the test. */
function fixture(/** @type {import("node:test").TestContext} */ t) {
  const dir = mkdtempSync(join(tmpdir(), "p001 sdk-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "home"));
  return { dir, sdk: join(dir, "sdk"), home: join(dir, "home"), calls: join(dir, "calls.tsv") };
}

function put(/** @type {string} */ file, /** @type {string} */ text, mode = 0o644) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text, { mode });
  return file;
}

const sh = (/** @type {string} */ s) => `'${s.replaceAll("'", "'\\''")}'`;
const digest = (/** @type {string} */ algo, /** @type {string | Buffer} */ data) => createHash(algo).update(data).digest("hex");
const url = (/** @type {string} */ file) => pathToFileURL(file).href;

/** The stub launcher: records each call (HOME, ANDROID_USER_HOME, whether the CLI is where the launcher looks, the
 * arguments), prints the JVM's banners with the real values of their variables plus a fake token, then installs each
 * package by writing its package.xml. "none" installs nothing, prints "Package … not found." on stdout for each package
 * and exits 0, as the real CLI does for an unknown package; "fail" installs nothing and exits 7. */
function stub(/** @type {Fixture} */ fx, /** @type {StubOptions} */ { mode = "install", delay = 0 } = {}) {
  return [
    "#!/usr/bin/env bash",
    'cli=no; [ -x "${ANDROID_USER_HOME:-$HOME/.android}/bin/android-cli" ] && cli=yes',
    `printf '%s\\t' "\${HOME:-}" "\${ANDROID_USER_HOME:-}" "$cli" "$@" >> ${sh(fx.calls)}; echo >> ${sh(fx.calls)}`,
    `echo "Picked up JAVA_TOOL_OPTIONS: \${JAVA_TOOL_OPTIONS:-} ${FAKE_TOKEN}" >&2`,
    'echo "Picked up _JAVA_OPTIONS: ${_JAVA_OPTIONS:-}" >&2',
    'echo "NOTE: Picked up JDK_JAVA_OPTIONS: ${JDK_JAVA_OPTIONS:-}" >&2',
    'echo "Unpacking embedded installation..." >&2',
    `sleep ${delay}`,
    `case ${mode} in fail) exit 7 ;; esac`,
    'sdk=; after=; for a in "$@"; do',
    '  case "$a" in --sdk=*) sdk="${a#--sdk=}" ;; esac',
    `  if [ -n "$after" ] && [ ${mode} = none ]; then echo "Package \${a//;//} not found."`,
    '  elif [ -n "$after" ]; then mkdir -p "$sdk/${a//;//}"; echo "<localPackage path=\\"$a\\"/>" > "$sdk/${a//;//}/package.xml"; fi',
    '  [ "$a" = install ] && after=1',
    "done",
    "exit 0",
    "",
  ].join("\n");
}

/** Writes an installed SDK into the fixture, leaving out the items named in `leave`. */
function installed(/** @type {Fixture} */ fx, /** @type {{ leave?: string[] } & StubOptions} */ options = {}) {
  const leave = options.leave ?? [];
  if (!leave.includes(ITEMS[0])) {
    put(join(fx.sdk, "cmdline-tools", "latest", "bin", "android"), stub(fx, options), 0o755);
    put(join(fx.sdk, "cmdline-tools", "latest", "source.properties"), "Pkg.Revision=24.0\nPkg.Path=cmdline-tools;24.0\n");
  }
  if (!leave.includes(ITEMS[1])) put(join(fx.sdk, ".android", "bin", "android-cli"), CLI_BYTES, 0o755);
  for (const p of PACKAGES) if (!leave.includes(p)) put(join(fx.sdk, ...p.split(";"), "package.xml"), `<localPackage path="${p}"/>\n`);
}

/** A copy of the script with the named lines replaced; a line the script does not have is left alone. */
function copy(/** @type {Fixture} */ fx, /** @type {Record<string, string>} */ lines) {
  let text = readFileSync(SCRIPT, "utf8");
  for (const [name, value] of Object.entries(lines)) text = text.replace(new RegExp(`^${name}=.*$`, "m"), `${name}="${value}"`);
  return put(join(fx.dir, "android-sdk.sh"), text, 0o755);
}

/** The copy that accepts the fixture CLI as the pinned one. */
const pinnedToFixture = (/** @type {Fixture} */ fx) => copy(fx, { CLI_SHA256: digest("sha256", CLI_BYTES) });

/** The copy that installs from zero: an archive shaped like Google's (holding the stub) and a CLI, both fixture files. */
function fromZero(/** @type {Fixture} */ fx, /** @type {{ cli?: string } & StubOptions} */ options = {}) {
  const stage = join(fx.dir, "stage");
  put(join(stage, "cmdline-tools", "bin", "android"), stub(fx, options), 0o755);
  put(join(stage, "cmdline-tools", "source.properties"), "Pkg.Revision=24.0\n");
  const zip = join(fx.dir, "tools.zip");
  assert.equal(spawnSync("zip", ["-q", "-r", zip, "cmdline-tools"], { cwd: stage }).status, 0, "zip builds the fixture archive");
  const cli = put(join(fx.dir, "served", "android-cli"), options.cli ?? CLI_BYTES);
  return copy(fx, { ZIP_URL: url(zip), ZIP_SHA1: digest("sha1", readFileSync(zip)), CLI_URL: url(cli),
    CLI_SHA256: digest("sha256", CLI_BYTES) });
}

/** The environment of a run: canaries, the fixture's HOME and SDK; `extra` adds variables, or removes them (undefined). */
function env(/** @type {Fixture} */ fx, /** @type {Record<string, string | undefined>} */ extra = {}) {
  /** @type {Record<string, string>} */
  const e = { PATH: process.env.PATH ?? "/usr/bin:/bin", LANG: "C.UTF-8", TMPDIR: tmpdir(), HOME: fx.home, ANDROID_HOME: fx.sdk,
    ...CANARIES };
  for (const [k, v] of Object.entries(extra)) if (v === undefined) delete e[k]; else e[k] = v;
  return e;
}

const run = (/** @type {string} */ script, /** @type {string[]} */ args, /** @type {Fixture} */ fx,
  /** @type {Record<string, string | undefined>} */ extra = {}) =>
  spawnSync("bash", [script, ...args], { encoding: "utf8", timeout: 120_000, env: env(fx, extra) });

/** @returns {Promise<{ status: number | null, out: string }>} */
function runAsync(/** @type {string} */ script, /** @type {Fixture} */ fx) {
  return new Promise((resolve) => {
    const p = spawn("bash", [script], { env: env(fx) });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("close", (status) => resolve({ status, out }));
  });
}

/** @returns {Call[]} */
function calls(/** @type {Fixture} */ fx) {
  if (!existsSync(fx.calls)) return [];
  return readFileSync(fx.calls, "utf8").split("\n").filter(Boolean).map((line) => {
    const [home = "", userHome = "", cli = "", ...args] = line.split("\t").slice(0, -1);  // printf leaves a tab at the end
    return { home, userHome, cli, args };
  });
}

/** Every path under a folder with its size and time: a write shows up as a difference. */
function tree(/** @type {string} */ dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, encoding: "utf8" }).sort()
    .map((p) => { const s = statSync(join(dir, p)); return `${p} ${s.size} ${s.mtimeMs}`; });
}

const paths = (/** @type {string} */ dir) => (existsSync(dir) ? readdirSync(dir, { recursive: true, encoding: "utf8" }).sort() : []);

test("R1 a download whose SHA-1 does not match is refused before anything is unpacked", (t) => {
  const fx = fixture(t);
  const bad = put(join(fx.dir, "served", "not the real tools.zip"), "this is not Google's archive");
  const r = run(copy(fx, { ZIP_URL: url(bad) }), [], fx);
  assert.equal(r.status, 3, r.stdout + r.stderr);
  assert.match(r.stdout, /checksum mismatch for commandlinetools-linux-17093898_latest\.zip/);
  assert.deepEqual(paths(fx.sdk), [], "nothing is unpacked and nothing is left behind, not even a lock file");
});

test("R1 a CLI whose SHA-256 does not match is refused and never run", (t) => {
  const fx = fixture(t);
  const r = run(fromZero(fx, { cli: "a different android-cli\n" }), [], fx);
  assert.equal(r.status, 3, r.stdout + r.stderr);
  assert.match(r.stdout, /checksum mismatch for android-cli/);
  assert.equal(existsSync(join(fx.sdk, ".android", "bin", "android-cli")), false);
  assert.deepEqual(calls(fx), []);
});

test("R1 a failed download exits 4 and says so", (t) => {
  const fx = fixture(t);
  const r = run(copy(fx, { ZIP_URL: url(join(fx.dir, "served", "no such archive.zip")) }), [], fx);
  assert.equal(r.status, 4, r.stdout + r.stderr);
  assert.match(r.stdout, /^android-sdk: download failed: file:/m);
  assert.deepEqual(paths(fx.sdk), [], "nothing is left behind, not even a lock file");
});

test("R1 from zero, the tools and the pinned CLI are checked, unpacked and installed into the SDK", (t) => {
  const fx = fixture(t);
  const script = fromZero(fx);
  const r = run(script, [], fx);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.deepEqual(r.stdout.split("\n"), ["android-sdk: downloading commandlinetools-linux-17093898_latest.zip",
    "android-sdk: downloading android-cli", `android-sdk: installing: ${PACKAGES.join(" ")}`, `android-sdk: installed (${fx.sdk})`, ""]);
  const cli = join(fx.sdk, ".android", "bin", "android-cli");
  assert.equal(readFileSync(cli, "utf8"), CLI_BYTES);
  assert.equal(statSync(cli).mode & 0o777, 0o755);
  assert.equal(existsSync(join(fx.sdk, "cmdline-tools", "latest", "bin", "android")), true);
  assert.deepEqual(paths(fx.sdk).filter((p) => p.startsWith(".download")), [], "the download folder is removed");
  assert.equal(run(script, ["--check"], fx).stdout, `android-sdk: complete (${fx.sdk})\n`);
});

test("R1 with ANDROID_HOME unset the SDK is $HOME/android-sdk", (t) => {
  const fx = fixture(t);
  const r = run(SCRIPT, ["--check"], fx, { ANDROID_HOME: undefined });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal(r.stdout, `android-sdk: missing in ${join(fx.home, "android-sdk")}: ${ITEMS.join(" ")}\n`);
  assert.deepEqual(paths(fx.home), []);
});

test("R1 with neither HOME nor ANDROID_HOME set it stops and says so", (t) => {
  const fx = fixture(t);
  const r = run(SCRIPT, ["--check"], fx, { HOME: undefined, ANDROID_HOME: undefined });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /set HOME or ANDROID_HOME/);
  assert.equal(r.stdout, "");
});

test("R2 on a complete SDK a second run prints one line, runs the CLI zero times and writes nothing", (t) => {
  const fx = fixture(t);
  installed(fx);
  const script = pinnedToFixture(fx);
  const before = [tree(fx.sdk), tree(fx.home)];
  const r = run(script, [], fx);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.stdout, `android-sdk: already installed (${fx.sdk})\n`);
  assert.equal(r.stderr, "");
  assert.deepEqual(calls(fx), []);
  assert.deepEqual([tree(fx.sdk), tree(fx.home)], before);
});

test("R3 --check passes on a complete SDK and writes nothing", (t) => {
  const fx = fixture(t);
  installed(fx);
  const script = pinnedToFixture(fx);
  const before = tree(fx.sdk);
  const r = run(script, ["--check"], fx);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.stdout, `android-sdk: complete (${fx.sdk})\n`);
  assert.deepEqual(calls(fx), []);
  assert.deepEqual(tree(fx.sdk), before);
});

test("R3 --check on an empty SDK names exactly the five items and creates nothing", (t) => {
  const fx = fixture(t);
  const r = run(SCRIPT, ["--check"], fx);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal(r.stdout, `android-sdk: missing in ${fx.sdk}: ${ITEMS.join(" ")}\n`);
  assert.equal(existsSync(fx.sdk), false);
});

test("R3 --check names each missing or wrong item on its own", (t) => {
  /** @type {[string, (fx: Fixture) => void][]} */
  const cases = [
    [ITEMS[0], (fx) => rmSync(join(fx.sdk, "cmdline-tools", "latest"), { recursive: true })],
    [ITEMS[0], (fx) => put(join(fx.sdk, "cmdline-tools", "latest", "source.properties"), "Pkg.Revision=16.0\n")],
    [ITEMS[1], (fx) => rmSync(join(fx.sdk, ".android", "bin", "android-cli"))],
    [ITEMS[1], (fx) => put(join(fx.sdk, ".android", "bin", "android-cli"), "a different android-cli\n", 0o755)],
    ...PACKAGES.map((p) => /** @type {[string, (fx: Fixture) => void]} */ ([p, (fx) => rmSync(join(fx.sdk, ...p.split(";")), { recursive: true })])),
    [PACKAGES[2], (fx) => put(join(fx.sdk, "build-tools", "36.0.0", "package.xml"), "")],
    [PACKAGES[1], (fx) => put(join(fx.sdk, "platforms", "android-37.2", "package.xml"), '<localPackage path="platforms;android-37.0"/>\n')],
  ];
  for (const [item, spoil] of cases) {
    const fx = fixture(t);
    installed(fx);
    spoil(fx);
    const r = run(pinnedToFixture(fx), ["--check"], fx);
    assert.equal(r.status, 1, `${item}: ${r.stdout}${r.stderr}`);
    assert.equal(r.stdout, `android-sdk: missing in ${fx.sdk}: ${item}\n`);
  }
});

test("R3 the checksums and URLs pinned in the script are Google's published values", () => {
  const text = readFileSync(SCRIPT, "utf8");
  const value = (/** @type {string} */ name) => text.match(new RegExp(`^${name}="([^"]*)"`, "m"))?.[1];
  assert.deepEqual(["ZIP_NAME", "ZIP_URL", "ZIP_SHA1", "CLI_VERSION", "CLI_URL", "CLI_SHA256"].map(value), [
    "commandlinetools-linux-17093898_latest.zip", "https://dl.google.com/android/repository/$ZIP_NAME",
    "004febf4fc1c08a429c3a8bb9811ce5b48c69652", "1.1.17123800",
    "https://dl.google.com/android/cli/$CLI_VERSION/linux_x86_64/android-cli",
    "1350e4f182015b833f5e9e80ca7cde8d14f9f6078d110d44fbef87b21556c93f"]);
});

test("R4 the install path's output holds no secret value and no Picked up line", (t) => {
  const fx = fixture(t);
  const r = run(fromZero(fx), [], fx);
  assert.equal(r.status, 0, "the install runs");  // the output is never printed here: it may hold the values
  const out = r.stdout + r.stderr;
  const leaked = Object.entries({ ...CANARIES, FAKE_TOKEN }).filter(([, v]) => out.includes(v)).map(([k]) => k);
  assert.deepEqual(leaked, [], "the output holds the values of these variables");
  assert.equal(/Picked up|proxyHost|trustStore|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN/.test(out), false,
    "the output holds a JVM banner or a secret-looking value");
  assert.equal(/^Unpacking embedded installation\.\.\.$/m.test(r.stderr), true, "the CLI's other messages are still shown");
});

test("R7 every CLI call carries --no-metrics", (t) => {
  const fx = fixture(t);
  installed(fx, { leave: PACKAGES });
  const r = run(pinnedToFixture(fx), [], fx);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const all = calls(fx);
  assert.notEqual(all.length, 0, "the CLI ran");
  assert.deepEqual(all.filter((c) => !c.args.includes("--no-metrics")), []);
});

test("R7 the CLI runs with HOME and ANDROID_USER_HOME inside the SDK and the caller's HOME is not written", (t) => {
  const fx = fixture(t);
  installed(fx, { leave: PACKAGES });
  const r = run(pinnedToFixture(fx), [], fx);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const inside = join(fx.sdk, ".android");
  assert.deepEqual(calls(fx).map(({ home, userHome, cli }) => ({ home, userHome, cli })), [{ home: inside, userHome: inside, cli: "yes" }]);
  assert.deepEqual(paths(fx.home), []);
});

test("R8 a CLI that installs nothing makes the install exit 5, name what is missing and pass on the CLI's message", (t) => {
  const fx = fixture(t);
  installed(fx, { leave: PACKAGES, mode: "none" });
  const r = run(pinnedToFixture(fx), [], fx);
  assert.equal(r.status, 5, r.stdout + r.stderr);
  assert.ok(r.stdout.split("\n").includes(`android-sdk: install did not produce: ${PACKAGES.join(" ")}`), r.stdout);
  assert.ok(r.stderr.split("\n").includes("Package platforms/android-37.2 not found."), "the CLI's own message reaches stderr");
  assert.equal(r.stdout.includes("not found"), false, "stdout holds only the script's own lines");
});

test("R8 a CLI that fails makes the install exit 5 and say so", (t) => {
  const fx = fixture(t);
  installed(fx, { leave: PACKAGES, mode: "fail" });
  const r = run(pinnedToFixture(fx), [], fx);
  assert.equal(r.status, 5, r.stdout + r.stderr);
  assert.ok(r.stdout.split("\n").includes("android-sdk: the Android CLI failed (exit 7)"), r.stdout);
  assert.ok(r.stdout.split("\n").includes(`android-sdk: install did not produce: ${PACKAGES.join(" ")}`), r.stdout);
});

test("R9 any argument other than none or --check prints usage and exits 2, writing nothing", (t) => {
  const fx = fixture(t);
  const script = fromZero(fx);
  for (const args of [["--help"], ["-h"], ["--chek"], ["check"], ["--verbose", "--check"], ["--check", "--check"], [""]]) {
    const r = run(script, args, fx);
    assert.equal(r.status, 2, `${JSON.stringify(args)}: ${r.stdout}${r.stderr}`);
    assert.equal(r.stderr, "usage: bash scripts/p001/android-sdk.sh [--check]\n");
    assert.equal(r.stdout, "");
  }
  assert.equal(existsSync(fx.sdk), false);
  assert.deepEqual(calls(fx), []);
});

test("R10 two installs racing into one SDK both exit 0, the CLI runs once and the layout is right", async (t) => {
  const fx = fixture(t);
  const script = fromZero(fx, { delay: 2 });  // the CLI is slow, so without a lock the second run would overlap it
  const [a, b] = await Promise.all([runAsync(script, fx), runAsync(script, fx)]);
  assert.deepEqual([a.status, b.status], [0, 0], a.out + b.out);
  assert.equal(calls(fx).length, 1);
  assert.equal(existsSync(join(fx.sdk, "cmdline-tools", "latest", "bin", "android")), true);
  assert.equal(existsSync(join(fx.sdk, "cmdline-tools", "latest", "cmdline-tools")), false);
  assert.equal(run(script, ["--check"], fx).stdout, `android-sdk: complete (${fx.sdk})\n`);
});

test("R11 a cmdline-tools/latest that is not 24.0 is refused with exit 6 and left as it was", (t) => {
  const fx = fixture(t);
  const script = fromZero(fx);
  const old = join(fx.sdk, "cmdline-tools", "latest");
  put(join(old, "source.properties"), "Pkg.Revision=16.0\n");
  put(join(old, "bin", "sdkmanager"), "#!/bin/sh\n", 0o755);
  const before = tree(old);
  const r = run(script, [], fx);
  assert.equal(r.status, 6, r.stdout + r.stderr);
  assert.ok(r.stdout.includes(`${old} is not command-line tools 24.0`), r.stdout);
  assert.deepEqual(tree(old), before);
  assert.deepEqual(calls(fx), []);
});
