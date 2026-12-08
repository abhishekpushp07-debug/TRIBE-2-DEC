// @ts-check
// P001-A.I version 3: the Android SDK installer against fixture SDK folders and a stub Android CLI. No network: every
// proxy variable points at a .invalid host, and each run uses a copy of the script whose downloads are fixture files, a
// local HTTP server or a .invalid host. Every run has a timeout, so a held lock fails a test instead of hanging it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { CANARIES } from "./p001-android-sdk.canaries.mjs";

const SCRIPT = join(import.meta.dirname, "..", "p001", "android-sdk.sh");
const PACKAGES = ["platform-tools", "platforms;android-37.2", "build-tools;36.0.0"];
const INSTALLING = `android-sdk: installing: ${PACKAGES.join(" ")}`;
const CLI_BYTES = "fixture android-cli\n";
const TIMEOUT = 120_000;

/** @typedef {{ dir: string, sdk: string, home: string, calls: string }} Fixture */
/** @typedef {{ mode?: "install" | "none" | "fail", delay?: number }} StubOptions */

/** A fresh folder whose name holds a space, $(, ) and ', with an empty HOME; removed after the test. */
function fixture(/** @type {import("node:test").TestContext} */ t) {
  const dir = mkdtempSync(join(tmpdir(), "p001 sdk $(false) '-"));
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

/** The stub launcher. It refuses to run without --sdk=<path> as its second argument, so it never writes outside the
 * fixture; records HOME, ANDROID_USER_HOME, the XDG folders, whether the CLI is where the launcher looks, and its
 * arguments; prints the JVM's banners with the values of their variables on stderr and its own line on stdout; then
 * installs each package by writing its package.xml. "none" installs nothing and prints "Package … not found." on
 * stdout, with exit 0, as the real CLI does; "fail" installs everything and exits 7. */
function stub(/** @type {Fixture} */ fx, /** @type {StubOptions} */ { mode = "install", delay = 0 } = {}) {
  return [
    "#!/usr/bin/env bash",
    'case "$2" in --sdk=/*) sdk="${2#--sdk=}" ;; *) exit 99 ;; esac',
    'cli=no; [ -x "${ANDROID_USER_HOME:-$HOME/.android}/bin/android-cli" ] && cli=yes',
    `printf '%s\\t' "$HOME" "$ANDROID_USER_HOME" "$XDG_CACHE_HOME" "$XDG_CONFIG_HOME" "$XDG_DATA_HOME" "$cli" "$@" >> ${sh(fx.calls)}`,
    `echo >> ${sh(fx.calls)}`,
    'echo "Picked up JAVA_TOOL_OPTIONS: $JAVA_TOOL_OPTIONS" >&2',
    'echo "Picked up _JAVA_OPTIONS: $_JAVA_OPTIONS" >&2',
    'echo "NOTE: Picked up JDK_JAVA_OPTIONS: $JDK_JAVA_OPTIONS" >&2',
    'echo "Unpacking embedded installation..."',
    `sleep ${delay}`,
    'for p in "${@:5}"; do',
    `  if [ ${mode} = none ]; then echo "Package \${p//;//} not found."`,
    '  else mkdir -p "$sdk/${p//;//}"; echo "<localPackage path=\\"$p\\"/>" > "$sdk/${p//;//}/package.xml"; fi',
    "done",
    `[ ${mode} != fail ] || exit 7`,
    "",
  ].join("\n");
}

/** Writes the tools (holding the stub) and the CLI into the fixture's SDK, and the packages unless `packages` is false. */
function installed(/** @type {Fixture} */ fx, /** @type {{ packages?: boolean } & StubOptions} */ { packages = true, ...options } = {}) {
  put(join(fx.sdk, "cmdline-tools", "latest", "bin", "android"), stub(fx, options), 0o755);
  put(join(fx.sdk, "cmdline-tools", "latest", "source.properties"), "Pkg.Revision=24.0\nPkg.Path=cmdline-tools;24.0\n");
  put(join(fx.sdk, ".android", "bin", "android-cli"), CLI_BYTES, 0o755);
  if (packages) for (const p of PACKAGES) put(join(fx.sdk, ...p.split(";"), "package.xml"), `<localPackage path="${p}"/>\n`);
}

/** A copy of the script with the named lines replaced, each value single-quoted for bash. */
function copy(/** @type {Fixture} */ fx, /** @type {Record<string, string>} */ lines) {
  let text = readFileSync(SCRIPT, "utf8");
  for (const [name, value] of Object.entries(lines)) text = text.replace(new RegExp(`^${name}=.*$`, "m"), () => `${name}=${sh(value)}`);
  return put(join(fx.dir, "android-sdk.sh"), text, 0o755);
}

/** A copy of the script that downloads fixture files: an archive shaped like Google's, holding the stub, and a CLI
 * (`cli`; by default the bytes the copy pins). */
function served(/** @type {Fixture} */ fx, /** @type {{ cli?: string } & StubOptions} */ { cli = CLI_BYTES, ...options } = {}) {
  const stage = join(fx.dir, "stage");
  put(join(stage, "cmdline-tools", "bin", "android"), stub(fx, options), 0o755);
  put(join(stage, "cmdline-tools", "source.properties"), "Pkg.Revision=24.0\n");
  const zip = join(fx.dir, "tools.zip");
  assert.equal(spawnSync("zip", ["-q", "-r", zip, "cmdline-tools"], { cwd: stage }).status, 0, "zip builds the fixture archive");
  return copy(fx, { ZIP_URL: url(zip), ZIP_SHA1: digest("sha1", readFileSync(zip)),
    CLI_URL: url(put(join(fx.dir, "served", "android-cli"), cli)), CLI_SHA256: digest("sha256", CLI_BYTES) });
}

/** A run's environment: the canaries, the fixture's HOME and SDK, then `extra` (undefined removes a variable). */
const env = (/** @type {Fixture} */ fx, /** @type {Record<string, string | undefined>} */ extra) =>
  ({ PATH: process.env.PATH, LANG: "C.UTF-8", TMPDIR: tmpdir(), HOME: fx.home, ANDROID_HOME: fx.sdk, ...CANARIES, ...extra });

const run = (/** @type {string} */ script, /** @type {Fixture} */ fx, /** @type {Record<string, string | undefined>} */ extra = {},
  /** @type {string[]} */ args = []) => spawnSync("bash", [script, ...args], { encoding: "utf8", timeout: TIMEOUT, env: env(fx, extra) });

/** Runs the script without blocking this process (for the race, and for the local server to answer).
 * @returns {Promise<{ status: number | null, stdout: string, stderr: string, ms: number }>} */
function runAsync(/** @type {string} */ script, /** @type {Fixture} */ fx, /** @type {Record<string, string | undefined>} */ extra = {}) {
  const start = Date.now();
  const p = spawn("bash", [script], { timeout: TIMEOUT, env: env(fx, extra) });
  let stdout = "";
  let stderr = "";
  p.stdout.on("data", (d) => (stdout += d));
  p.stderr.on("data", (d) => (stderr += d));
  return new Promise((resolve) => p.on("close", (status) => resolve({ status, stdout, stderr, ms: Date.now() - start })));
}

/** Each CLI call: HOME, ANDROID_USER_HOME, XDG_CACHE_HOME, XDG_CONFIG_HOME, XDG_DATA_HOME, "yes" when the CLI is where
 * the launcher looks, then the arguments. */
const calls = (/** @type {Fixture} */ fx) =>
  existsSync(fx.calls) ? readFileSync(fx.calls, "utf8").split("\n").filter(Boolean).map((line) => line.split("\t").slice(0, -1)) : [];

/** Every path under a folder with its size and time: a write shows up as a difference. */
const tree = (/** @type {string} */ dir) => (existsSync(dir)
  ? readdirSync(dir, { recursive: true, encoding: "utf8" }).sort().map((p) => { const s = statSync(join(dir, p)); return `${p} ${s.size} ${s.mtimeMs}`; })
  : []);

test("R1 from zero, the tools and the pinned CLI are checked, unpacked and installed into the SDK", (t) => {
  const fx = fixture(t);
  const script = served(fx);
  const r = run(script, fx);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.stdout, ["android-sdk: downloading commandlinetools-linux-17093898_latest.zip", "android-sdk: downloading android-cli",
    INSTALLING, `android-sdk: installed (${fx.sdk})`, ""].join("\n"));
  const cli = join(fx.sdk, ".android", "bin", "android-cli");
  assert.equal(readFileSync(cli, "utf8"), CLI_BYTES);
  assert.equal(statSync(cli).mode & 0o777, 0o755);
  assert.equal(existsSync(join(fx.sdk, "cmdline-tools", "latest", "bin", "android")), true);
  assert.deepEqual(tree(fx.sdk).filter((p) => p.startsWith(".download")), [], "the download folder is removed");
  assert.equal(run(script, fx).stdout, `android-sdk: already installed (${fx.sdk})\n`, "the SDK is complete");
});

test("R1 a download whose SHA-1 does not match is refused before anything is unpacked", (t) => {
  const fx = fixture(t);
  const r = run(copy(fx, { ZIP_URL: url(put(join(fx.dir, "served", "not the real tools.zip"), "this is not Google's archive")) }), fx);
  assert.equal(r.status, 3, r.stdout + r.stderr);
  assert.match(r.stdout, /checksum mismatch for commandlinetools-linux-17093898_latest\.zip/);
  assert.deepEqual(tree(fx.sdk), [], "nothing is unpacked and nothing is left behind, not even a lock file");
});

test("R1 a CLI whose SHA-256 does not match is refused and never run", (t) => {
  const fx = fixture(t);
  const r = run(served(fx, { cli: "a different android-cli\n" }), fx);
  assert.equal(r.status, 3, r.stdout + r.stderr);
  assert.match(r.stdout, /checksum mismatch for android-cli/);
  assert.equal(existsSync(join(fx.sdk, ".android", "bin", "android-cli")), false);
  assert.deepEqual(calls(fx), []);
});

test("R1 an HTTP 404 exits 4 with one line naming the URL and curl's exit code, and leaves nothing", { timeout: TIMEOUT }, async (t) => {
  const server = createServer((_, res) => res.writeHead(404).end()).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const address = server.address();
  assert.ok(address !== null && typeof address === "object");
  const fx = fixture(t);
  const zip = `http://127.0.0.1:${address.port}/tools.zip`;
  const r = await runAsync(copy(fx, { ZIP_URL: zip }), fx, { NO_PROXY: "127.0.0.1", no_proxy: "127.0.0.1" });
  assert.deepEqual([r.status, r.stdout, r.stderr], [4,
    `android-sdk: downloading commandlinetools-linux-17093898_latest.zip\nandroid-sdk: download failed: ${zip} (curl exit 22)\n`, ""]);
  assert.deepEqual(tree(fx.sdk), [], "nothing is left behind, not even a lock file");
});

test("R1 with ANDROID_HOME unset the SDK is $HOME/android-sdk", (t) => {
  const fx = fixture(t);
  const sdk = join(fx.home, "android-sdk");
  installed({ ...fx, sdk });
  const r = run(served(fx), fx, { ANDROID_HOME: undefined });
  assert.equal(r.stdout, `android-sdk: already installed (${sdk})\n`, r.stderr);
});

test("R1 with neither HOME nor ANDROID_HOME set it exits 1 and says so", (t) => {
  const fx = fixture(t);
  const r = run(SCRIPT, fx, { HOME: undefined, ANDROID_HOME: undefined });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /: HOME: set HOME or ANDROID_HOME\n$/);
  assert.equal(r.stdout, "");
});

test("R2 on a complete SDK a second run prints one line, runs the CLI zero times and writes nothing", (t) => {
  const fx = fixture(t);
  installed(fx);
  const script = served(fx);
  const before = [tree(fx.sdk), tree(fx.home)];
  const r = run(script, fx);
  assert.deepEqual([r.status, r.stdout, r.stderr], [0, `android-sdk: already installed (${fx.sdk})\n`, ""]);
  assert.deepEqual(calls(fx), []);
  assert.deepEqual([tree(fx.sdk), tree(fx.home)], before);
});

test("R3 only the pinned items count: a CLI with other bytes is fetched again, a package.xml that is empty or names another package is installed again", (t) => {
  for (const { file, text, lines } of [
    { file: [".android", "bin", "android-cli"], text: "a different android-cli\n", lines: ["android-sdk: downloading android-cli", INSTALLING] },
    { file: ["build-tools", "36.0.0", "package.xml"], text: "", lines: [INSTALLING] },
    { file: ["platforms", "android-37.2", "package.xml"], text: '<localPackage path="platforms;android-37.0"/>\n', lines: [INSTALLING] },
  ]) {
    const fx = fixture(t);
    installed(fx);
    put(join(fx.sdk, ...file), text);
    const r = run(served(fx), fx);
    assert.equal(r.stdout, [...lines, `android-sdk: installed (${fx.sdk})`, ""].join("\n"), file.join("/"));
  }
});

test("R4 on every path (exit 0, 3, 4, 5 and 6) the output holds no part of a secret value, no curl message and no JVM banner", (t) => {
  /** @type {[number, (fx: Fixture) => string][]} */
  const paths = [
    [0, (fx) => served(fx)],
    [3, (fx) => served(fx, { cli: "a different android-cli\n" })],
    [4, (fx) => copy(fx, { ZIP_URL: "https://download.invalid/tools.zip" })],  // through the canary proxy: curl exits 5
    [5, (fx) => served(fx, { mode: "fail" })],
    [6, (fx) => { put(join(fx.sdk, "cmdline-tools", "latest", "source.properties"), "Pkg.Revision=23.0\n"); return served(fx); }],
  ];
  for (const [status, script] of paths) {
    const fx = fixture(t);
    put(join(fx.home, ".curlrc"), 'verbose\nwrite-out = "canary-curlrc %{url_effective}\\n"\n');  // read only without -q
    const r = run(script(fx), fx);
    assert.equal(r.status, status, r.stdout + r.stderr);
    assert.doesNotMatch(r.stdout + r.stderr, /canary|Picked up/, `exit ${status}`);
  }
});

test("R7 the CLI runs once with exactly --no-metrics --sdk=<sdk> sdk install and the packages, its homes and XDG folders inside the SDK, and the caller's HOME is not written", (t) => {
  const fx = fixture(t);
  installed(fx, { packages: false });
  const r = run(served(fx), fx,
    { XDG_CACHE_HOME: join(fx.home, ".cache"), XDG_CONFIG_HOME: join(fx.home, ".config"), XDG_DATA_HOME: join(fx.home, ".local", "share") });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const inside = join(fx.sdk, ".android");
  assert.deepEqual(calls(fx), [[inside, inside, join(inside, ".cache"), join(inside, ".config"), join(inside, ".local", "share"), "yes",
    "--no-metrics", `--sdk=${fx.sdk}`, "sdk", "install", ...PACKAGES]]);
  assert.deepEqual(tree(fx.home), []);
});

test("R8 a CLI that installs nothing makes the install exit 5, name what is missing and pass on the CLI's message", (t) => {
  const fx = fixture(t);
  installed(fx, { packages: false, mode: "none" });
  const r = run(served(fx), fx);
  assert.equal(r.status, 5, r.stdout + r.stderr);
  assert.equal(r.stdout, `${INSTALLING}\nandroid-sdk: install did not produce: ${PACKAGES.join(" ")}\n`);
  assert.deepEqual(r.stderr.split("\n").filter((line) => line.startsWith("Package ")),
    PACKAGES.map((p) => `Package ${p.replaceAll(";", "/")} not found.`), "the CLI's own lines reach stderr");
});

test("R8 a CLI that exits non-zero makes the install exit 5 with its exit code, even when it installed everything", (t) => {
  const fx = fixture(t);
  installed(fx, { packages: false, mode: "fail" });
  const r = run(served(fx), fx);
  assert.equal(r.status, 5, r.stdout + r.stderr);
  assert.equal(r.stdout, `${INSTALLING}\nandroid-sdk: the Android CLI failed (exit 7)\n`);
});

test("R9 any argument prints the usage line and exits 2, writing nothing, even with HOME and ANDROID_HOME unset", (t) => {
  const fx = fixture(t);
  const script = served(fx);
  for (const extra of [{}, { HOME: undefined, ANDROID_HOME: undefined }]) {
    for (const args of [["--check"], ["--help"], ["-h"], [""], ["--verbose", "--check"]]) {
      const r = run(script, fx, extra, args);
      assert.deepEqual([r.status, r.stdout, r.stderr], [2, "", "usage: bash scripts/p001/android-sdk.sh\n"], JSON.stringify([args, extra]));
    }
  }
  assert.equal(existsSync(fx.sdk), false);
  assert.deepEqual(calls(fx), []);
});

test("R10 of two installs racing into one SDK the second waits for the first, then finds it installed; the CLI runs once", { timeout: TIMEOUT }, async (t) => {
  const fx = fixture(t);
  const script = served(fx, { delay: 2 });  // the CLI takes 2 s: a second run that did not wait would end long before
  const runs = await Promise.all([runAsync(script, fx), runAsync(script, fx)]);
  assert.deepEqual(runs.map((r) => r.status), [0, 0], runs.map((r) => r.stdout + r.stderr).join(""));
  const second = runs.find((r) => r.stdout === `android-sdk: already installed (${fx.sdk})\n`);
  assert.ok(second, `no run found the SDK installed: ${runs.map((r) => r.stdout).join("")}`);
  assert.ok(second.ms > 1000, `the second run ended after ${second.ms} ms, before the first could have finished`);
  assert.equal(calls(fx).length, 1);
});

test("R11 a cmdline-tools/latest at another revision (23.0, 24.1, 2.0, 24.0.1) is refused with exit 6 and left as it was", (t) => {
  for (const revision of ["23.0", "24.1", "2.0", "24.0.1"]) {
    const fx = fixture(t);
    const script = served(fx);
    const old = join(fx.sdk, "cmdline-tools", "latest");
    put(join(old, "source.properties"), `Pkg.Revision=${revision}\n`);
    put(join(old, "bin", "android"), stub(fx), 0o755);
    const before = tree(old);
    const r = run(script, fx);
    assert.deepEqual([r.status, r.stdout], [6, `android-sdk: ${old} is not command-line tools 24.0; move it away, then run again\n`], revision);
    assert.deepEqual(tree(old), before);
    assert.deepEqual(calls(fx), []);
  }
});
