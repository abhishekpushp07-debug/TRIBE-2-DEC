// @ts-check
// P001-A.I version 3f: the Android SDK installer against fixture SDK folders and a stub Android CLI. No network: every
// proxy variable points at a .invalid host, and each run uses a copy of the script in the fixture folder whose download
// URLs point at a .invalid host unless the test points them at fixture files or a local HTTP server. Every run ends
// within TIMEOUT, so a held lock fails a test instead of hanging it; every run is checked for writes beside the SDK
// folder or in HOME (run()); and every test compares the whole output of each run (R4: no part of a secret value can
// pass unseen).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { text } from "node:stream/consumers";
import { pathToFileURL } from "node:url";
import { CANARIES } from "./p001-android-sdk.canaries.mjs";

const SCRIPT = join(import.meta.dirname, "..", "p001", "android-sdk.sh");
const PACKAGES = ["platform-tools", "platforms;android-37.2", "build-tools;36.0.0"];
const ZIP = "commandlinetools-linux-17093898_latest.zip";
const INSTALLING = `android-sdk: installing: ${PACKAGES.join(" ")}
android-sdk: Android SDK terms of service and license agreement: https://developer.android.com/studio/terms`;
const UNPACKING = "Unpacking embedded installation...\n";  // the stub CLI's stdout line, which the script puts on stderr
const CLI_BYTES = "fixture android-cli\n";
/** The download URLs of every copy whose test names no others: a .invalid host, which no run can reach. */
const NOWHERE = { ZIP_URL: "https://download.invalid/tools.zip", CLI_URL: "https://download.invalid/android-cli" };
const TIMEOUT = 120_000;

/** @typedef {{ dir: string, sdk: string, home: string, calls: string }} Fixture */
/** @typedef {{ mode?: "install" | "none" | "fail", delay?: number }} StubOptions */

/** A fresh folder whose name holds a space, $(, ), ' and a backslash, with an empty SDK folder (so that a run need not
 * make one: see run()), a HOME that holds only a .curlrc (curl reads it only without -q: R4) and an empty file for the
 * CLI's calls; removed after the test. */
function fixture(/** @type {import("node:test").TestContext} */ t) {
  const dir = mkdtempSync(join(tmpdir(), "p001 sdk $(false) '\\-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  put(join(dir, "home", ".curlrc"), 'verbose\nwrite-out = "canary-curlrc %{url_effective}\\n"\n');
  mkdirSync(join(dir, "sdk"));
  return { dir, sdk: join(dir, "sdk"), home: join(dir, "home"), calls: put(join(dir, "calls.tsv"), "") };
}

function put(/** @type {string} */ file, /** @type {string} */ text, mode = 0o644) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text, { mode });
  return file;
}

const sh = (/** @type {string} */ s) => `'${s.replaceAll("'", "'\\''")}'`;
const digest = (/** @type {string} */ algo, /** @type {string | Buffer} */ data) => createHash(algo).update(data).digest("hex");
const url = (/** @type {string} */ file) => pathToFileURL(file).href;

/** The stub launcher. It refuses to run unless its second argument is --sdk=<absolute path>, so it never writes to a
 * relative path; records HOME, ANDROID_USER_HOME, the XDG folders, whether the CLI is where the launcher looks, and its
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
  put(join(fx.sdk, "cmdline-tools", "latest", "source.properties"), "Pkg.Revision=24.0\n");
  put(join(fx.sdk, ".android", "bin", "android-cli"), CLI_BYTES, 0o755);
  if (packages) for (const p of PACKAGES) put(join(fx.sdk, ...p.split(";"), "package.xml"), `<localPackage path="${p}"/>\n`);
}

/** A copy of the script with the named lines replaced, each value single-quoted for bash; the download URLs that
 * `lines` does not name point at a .invalid host (NOWHERE). */
function copy(/** @type {Fixture} */ fx, /** @type {Record<string, string>} */ lines) {
  let text = readFileSync(SCRIPT, "utf8");
  for (const [name, value] of Object.entries({ ...NOWHERE, ...lines })) text = text.replace(new RegExp(`^${name}=.*$`, "m"), () => `${name}=${sh(value)}`);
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

/** Runs a script in the fixture's folder with the canaries, the fixture's HOME and SDK, a TMPDIR that does not exist,
 * then `extra` (undefined removes a variable). What is checked outside the SDK folder (R7): a missing TMPDIR catches a download folder in
 * TMPDIR; outside(), taken before and after every run, catches anything made beside the SDK folder or in HOME, even
 * when it is removed again, except on the one run whose SDK folder is made in HOME (R1's default), which must change
 * HOME: its test checks HOME's entries instead. It does not block this process, so the local server can answer and two
 * runs can race. At TIMEOUT it kills bash and closes the pipes, as spawnSync does, so a run that hangs, or a child that
 * keeps the pipes open (a held lock, a stray process), ends with status null and "(closed at TIMEOUT)" for its output,
 * which fails the test's assertion instead of hanging the test. */
async function run(/** @type {string} */ script, /** @type {Fixture} */ fx, /** @type {Record<string, string | undefined>} */ extra = {},
  /** @type {string[]} */ args = []) {
  const start = Date.now();
  const env = { PATH: process.env.PATH, LANG: "C.UTF-8", TMPDIR: join(fx.dir, "no-tmp"), HOME: fx.home, ANDROID_HOME: fx.sdk, ...CANARIES, ...extra };
  const before = outside(fx);
  const p = spawn("bash", [script, ...args], { env, cwd: fx.dir });
  setTimeout(() => { p.kill(); p.stdout.destroy(); p.stderr.destroy(); }, TIMEOUT).unref();
  const read = (/** @type {import("node:stream").Readable} */ s) => text(s).catch(() => "(closed at TIMEOUT)");
  const [[status], stdout, stderr] = await Promise.all([once(p, "close"), read(p.stdout), read(p.stderr)]);
  if (dirname(fx.sdk) !== fx.home) assert.deepEqual(outside(fx), before, "nothing is made beside the SDK folder or in HOME (R7)");
  return { status, stdout, stderr, ms: Date.now() - start };
}

/** Each CLI call: HOME, ANDROID_USER_HOME, XDG_CACHE_HOME, XDG_CONFIG_HOME, XDG_DATA_HOME, "yes" when the CLI is where
 * the launcher looks, then the arguments. */
const calls = (/** @type {Fixture} */ fx) => readFileSync(fx.calls, "utf8").split("\n").filter(Boolean).map((line) => line.split("\t").slice(0, -1));

/** Every path under a folder with its size and time (a link's own): a write shows up as a difference. */
const tree = (/** @type {string} */ dir) =>
  readdirSync(dir, { recursive: true, encoding: "utf8" }).sort().map((p) => { const s = lstatSync(join(dir, p)); return `${p} ${s.size} ${s.mtimeMs}`; });

/** The times of the folder that holds the SDK folder and of HOME, and every path under HOME (R7; see run()). */
const outside = (/** @type {Fixture} */ fx) => [statSync(fx.dir).mtimeMs, statSync(fx.home).mtimeMs, tree(fx.home)];

/** The whole stdout of an install from zero into `sdk`. */
const installs = (/** @type {string} */ sdk) =>
  `android-sdk: downloading ${ZIP}\nandroid-sdk: downloading android-cli\n${INSTALLING}\nandroid-sdk: installed (${sdk})\n`;

/** Puts one thing at `at`, in place of anything there: "a regular file", "a folder", "a FIFO", "a link to nowhere", "a
 * link to a folder" or "a link to a regular file" (to one beside it, named "a folder" or "a regular file"), or else a cmdline-tools/latest at that revision, with the
 * stub as its launcher, so that only its source.properties tells it from version 24.0 (R3). */
function place(/** @type {Fixture} */ fx, /** @type {string} */ at, /** @type {string} */ kind) {
  rmSync(at, { recursive: true, force: true });
  mkdirSync(dirname(at), { recursive: true });
  if (kind === "a regular file") put(at, "not what the install puts here\n");
  else if (kind === "a folder") mkdirSync(at);
  else if (kind === "a FIFO") assert.equal(spawnSync("mkfifo", [at]).status, 0, "mkfifo makes the FIFO");
  else if (kind === "a link to nowhere") symlinkSync("nowhere", at);
  else if (kind.startsWith("a link to ")) {
    const target = kind.slice("a link to ".length);
    place(fx, join(dirname(at), target), target);
    symlinkSync(target, at);
  } else {
    put(join(at, "source.properties"), `Pkg.Revision=${kind}\n`);
    put(join(at, "bin", "android"), stub(fx), 0o755);
  }
}

test("R1 from zero, the tools and the pinned CLI are checked, unpacked and installed into the SDK, and the SDK terms' link is printed before the CLI runs", async (t) => {
  const fx = fixture(t);
  const r = await run(served(fx), fx);  // "installed" is printed only when the five items are in place (R3, R8)
  assert.deepEqual([r.status, r.stdout, r.stderr], [0, installs(fx.sdk), UNPACKING]);
  assert.equal(statSync(join(fx.sdk, ".android", "bin", "android-cli")).mode & 0o777, 0o755);
  assert.deepEqual(tree(fx.sdk).filter((p) => p.startsWith(".download")), [], "the download folder is removed");
});

test("R1 a download whose SHA-1 does not match is refused before anything is unpacked: unzip never runs", async (t) => {
  const fx = fixture(t);
  const unzip = put(join(fx.dir, "bin", "unzip"), `#!/usr/bin/env bash\nprintf 'unzip\\t\\n' >> ${sh(fx.calls)}\n`, 0o755);  // records a run
  const [bytes, pinned] = ["this is not Google's archive", "Google's archive"];
  const script = copy(fx, { ZIP_URL: url(put(join(fx.dir, "served", "not the real tools.zip"), bytes)), ZIP_SHA1: digest("sha1", pinned) });
  const r = await run(script, fx, { PATH: `${dirname(unzip)}:${process.env.PATH}` });
  assert.deepEqual([r.status, r.stdout, r.stderr], [3, `android-sdk: downloading ${ZIP}\nandroid-sdk: checksum mismatch for ${ZIP} (expected ${
    digest("sha1", pinned)}, got ${digest("sha1", bytes)}); refused\n`, ""]);
  assert.deepEqual([tree(fx.sdk), calls(fx)], [[], []], "nothing is unpacked and nothing is left behind, not even a lock file");
});

test("R1 a CLI whose SHA-256 does not match is refused and never run", async (t) => {
  const fx = fixture(t);
  const r = await run(served(fx, { cli: "a different android-cli\n" }), fx);
  assert.deepEqual([r.status, r.stdout, r.stderr], [3, `android-sdk: downloading ${ZIP}\nandroid-sdk: downloading android-cli\n` +
    `android-sdk: checksum mismatch for android-cli (expected ${digest("sha256", CLI_BYTES)}, got ${digest("sha256", "a different android-cli\n")}); refused\n`, ""]);
  assert.equal(existsSync(join(fx.sdk, ".android", "bin", "android-cli")), false);
  assert.deepEqual(calls(fx), []);
});

test("R1 an HTTP 404 or a lost connection exits 4 with one line naming the URL and curl's exit code, and leaves nothing", async (t) => {
  // /404 answers 404; /lost sends 10 of 1000 bytes and closes the connection (CLAUDE.md section 4: a lost connection).
  const server = createServer((req, res) => req.url === "/404" ? res.writeHead(404).end()
    : res.writeHead(200, { "Content-Length": "1000" }).write("0123456789", () => res.destroy())).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const address = server.address();
  assert.ok(address !== null && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}`;
  for (const [path, curl] of [["404", 22], ["lost", 18]]) {
    const fx = fixture(t);
    const zip = `${base}/${path}`;
    const r = await run(copy(fx, { ZIP_URL: zip }), fx, { NO_PROXY: "127.0.0.1", no_proxy: "127.0.0.1" });
    assert.deepEqual([r.status, r.stdout, r.stderr], [4, `android-sdk: downloading ${ZIP}\nandroid-sdk: download failed: ${zip} (curl exit ${curl})\n`, ""]);
    assert.deepEqual(tree(fx.sdk), [], "nothing is left behind, not even a lock file");
  }
});

test("R1 with ANDROID_HOME unset the SDK is $HOME/android-sdk, made and installed from zero, and HOME holds nothing else", async (t) => {
  const fx = fixture(t);
  const sdk = join(fx.home, "android-sdk");  // the one run that makes the SDK folder; run() leaves HOME to this test
  const r = await run(served(fx), { ...fx, sdk }, { ANDROID_HOME: undefined });
  assert.deepEqual([r.status, r.stdout, r.stderr], [0, installs(sdk), UNPACKING]);
  assert.deepEqual(readdirSync(fx.home).sort(), [".curlrc", "android-sdk"], "HOME holds only its .curlrc and the SDK folder");
});

test("R1 a relative ANDROID_HOME that starts with - is a path, never an option: the install goes into that folder", async (t) => {
  // Each path is relative to the run's folder, the fixture's (run()); the copy runs from a folder of its own, bin, so a
  // path taken from the copy's folder fails. "sdk", with no -, is the fixture's SDK folder: it is made absolute too.
  for (const name of ["-sdk", "sdk"]) {
    const fx = fixture(t);
    const sdk = join(fx.dir, name), script = join(fx.dir, "bin", "android-sdk.sh");
    mkdirSync(sdk, { recursive: true });
    mkdirSync(dirname(script));
    renameSync(served(fx), script);
    const r = await run(script, { ...fx, sdk }, { ANDROID_HOME: name });
    assert.deepEqual([r.status, r.stdout, r.stderr], [0, installs(sdk), UNPACKING], `ANDROID_HOME=${name}`);
  }
});

test("R1 with neither HOME nor ANDROID_HOME set it exits 1 and says so; with ANDROID_HOME set it needs no HOME", async (t) => {
  const fx = fixture(t);
  installed(fx);
  const script = served(fx);
  const r = await run(script, fx, { HOME: undefined, ANDROID_HOME: undefined });
  assert.deepEqual([r.status, r.stdout, r.stderr.replace(/: line \d+:/, ":")], [1, "", `${script}: HOME: set HOME or ANDROID_HOME\n`],
    "bash's one line, nothing else");
  const ok = await run(script, fx, { HOME: undefined });
  assert.deepEqual([ok.status, ok.stdout, ok.stderr], [0, `android-sdk: already installed (${fx.sdk})\n`, ""], "ANDROID_HOME alone");
});

test("R2 on a complete SDK a second run prints one line, runs the CLI zero times and writes nothing", async (t) => {
  const fx = fixture(t);
  installed(fx);
  const script = served(fx);
  const before = [statSync(fx.sdk).mtimeMs, tree(fx.sdk)];  // the SDK folder's own time shows an entry made and removed
  const r = await run(script, fx);
  assert.deepEqual([r.status, r.stdout, r.stderr], [0, `android-sdk: already installed (${fx.sdk})\n`, ""]);
  assert.deepEqual(calls(fx), []);
  assert.deepEqual([statSync(fx.sdk).mtimeMs, tree(fx.sdk)], before);
});

test("R3 only the pinned items count: a CLI with other bytes is fetched again, a package.xml that is empty or names another package is installed again", async (t) => {
  for (const { file, text, lines } of [
    { file: [".android", "bin", "android-cli"], text: "a different android-cli\n", lines: ["android-sdk: downloading android-cli", INSTALLING] },
    { file: ["build-tools", "36.0.0", "package.xml"], text: "", lines: [INSTALLING] },
    { file: ["platforms", "android-37.2", "package.xml"], text: '<localPackage path="platforms;android-37.0"/>\n', lines: [INSTALLING] },
  ]) {
    const fx = fixture(t);
    installed(fx);
    put(join(fx.sdk, ...file), text);
    const r = await run(served(fx), fx);
    assert.deepEqual([r.status, r.stdout, r.stderr], [0, [...lines, `android-sdk: installed (${fx.sdk})`, ""].join("\n"), UNPACKING], file.join("/"));
  }
});

test("R4 every test compares the whole output of its runs (exits 0 to 6), and a download through a proxy with a user and a password fails with only the script's own lines", async (t) => {
  // Every run has the canaries set and a .curlrc in HOME. This is the one path no other test runs: an https URL on a
  // .invalid host through the canary proxy, which curl cannot resolve (curl exit 5).
  const fx = fixture(t);
  const r = await run(copy(fx, {}), fx);
  assert.deepEqual([r.status, r.stdout, r.stderr],
    [4, `android-sdk: downloading ${ZIP}\nandroid-sdk: download failed: ${NOWHERE.ZIP_URL} (curl exit 5)\n`, ""]);
});

test("R7 the CLI runs once with exactly --no-metrics --sdk=<sdk> sdk install and the packages, its homes and XDG folders inside the SDK, and the caller's HOME is not written", async (t) => {
  const fx = fixture(t);
  installed(fx, { packages: false });
  const r = await run(served(fx), fx,
    { XDG_CACHE_HOME: join(fx.home, ".cache"), XDG_CONFIG_HOME: join(fx.home, ".config"), XDG_DATA_HOME: join(fx.home, ".local", "share") });
  assert.deepEqual([r.status, r.stdout, r.stderr], [0, `${INSTALLING}\nandroid-sdk: installed (${fx.sdk})\n`, UNPACKING]);
  const inside = join(fx.sdk, ".android");
  assert.deepEqual(calls(fx), [[inside, inside, join(inside, ".cache"), join(inside, ".config"), join(inside, ".local", "share"), "yes",
    "--no-metrics", `--sdk=${fx.sdk}`, "sdk", "install", ...PACKAGES]]);
});

test("R8 a CLI that installs nothing makes the install exit 5, name what is missing and pass on the CLI's message", async (t) => {
  const fx = fixture(t);
  installed(fx, { packages: false, mode: "none" });
  const r = await run(served(fx), fx);
  assert.deepEqual([r.status, r.stdout, r.stderr], [5, `${INSTALLING}\nandroid-sdk: install did not produce: ${PACKAGES.join(" ")}\n`,
    UNPACKING + PACKAGES.map((p) => `Package ${p.replaceAll(";", "/")} not found.\n`).join("")]);
});

test("R8 a CLI that exits non-zero makes the install exit 5 with its exit code, even when it installed everything", async (t) => {
  const fx = fixture(t);
  installed(fx, { packages: false, mode: "fail" });
  const r = await run(served(fx), fx);
  assert.deepEqual([r.status, r.stdout, r.stderr], [5, `${INSTALLING}\nandroid-sdk: the Android CLI failed (exit 7)\n`, UNPACKING]);
});

test("R9 any argument prints the usage line and exits 2, writing nothing, even with HOME and ANDROID_HOME unset", async (t) => {
  const fx = fixture(t);
  rmSync(fx.sdk, { recursive: true });  // no SDK folder: a run that made one would show
  const script = copy(fx, {});
  for (const extra of [{}, { HOME: undefined, ANDROID_HOME: undefined }]) {
    for (const args of [["--check"], ["--help"], ["-h"], [""], ["--verbose", "--check"]]) {
      const r = await run(script, fx, extra, args);
      assert.deepEqual([r.status, r.stdout, r.stderr], [2, "", "usage: bash scripts/p001/android-sdk.sh\n"], JSON.stringify([args, extra]));
    }
  }
  assert.equal(existsSync(fx.sdk), false);
  assert.deepEqual(calls(fx), []);
});

test("R10 of two installs racing into one SDK the second waits for the first, then finds it installed; the CLI runs once", async (t) => {
  const fx = fixture(t);
  const script = served(fx, { delay: 2 });  // the CLI takes 2 s: a second run that did not wait would end long before
  const runs = (await Promise.all([run(script, fx), run(script, fx)])).sort((a, b) => a.stdout.length - b.stdout.length);
  assert.deepEqual(runs.map((r) => [r.status, r.stdout, r.stderr]), [[0, `android-sdk: already installed (${fx.sdk})\n`, ""],
    [0, installs(fx.sdk), UNPACKING]]);
  assert.ok(runs.every((r) => r.ms > 1000), "the second run ended before the first could have finished");
  assert.equal(calls(fx).length, 1);
});

test("R11 anything in the way is refused with exit 6 before any download and left as it was: an SDK folder, cmdline-tools, .android or .android/bin that is a regular file, a link to nowhere or a FIFO; a folder, a link or a FIFO at .android/bin/android-cli; a cmdline-tools/latest at another revision (23.0, 24.1, 2.0, 24.0.1, 2400) or a link to nowhere", async (t) => {
  // A recording curl is first on PATH, so a download would show in calls(); the folder that holds the thing in the way
  // is compared whole, the thing included. All cases are compared at once.
  const cases = [
    ...["23.0", "24.1", "2.0", "24.0.1", "2400", "a link to nowhere"].map((kind) => ({ path: "cmdline-tools/latest", kind, what: "is not command-line tools 24.0" })),
    ...["", "cmdline-tools", ".android", ".android/bin"].flatMap((path) =>
      ["a regular file", "a link to nowhere", "a FIFO"].map((kind) => ({ path, kind, what: "is not a folder" }))),
    ...["a folder", "a link to a folder", "a link to a regular file", "a link to nowhere", "a FIFO"].map((kind) => ({ path: ".android/bin/android-cli", kind, what: "is not a regular file" })),
  ];
  /** @type {unknown[]} */
  const got = [];
  /** @type {unknown[]} */
  const want = [];
  for (const { path, kind, what } of cases) {
    const fx = fixture(t);
    const script = copy(fx, {});
    const curl = put(join(fx.dir, "bin", "curl"), `#!/usr/bin/env bash\nprintf 'curl\\t\\n' >> ${sh(fx.calls)}\n`, 0o755);  // records a download
    const at = join(fx.sdk, path);
    place(fx, at, kind);
    const before = tree(dirname(at));
    const r = await run(script, fx, { PATH: `${dirname(curl)}:${process.env.PATH}` });
    got.push([path, kind, r.status, r.stdout, r.stderr, tree(dirname(at)), calls(fx)]);
    want.push([path, kind, 6, `android-sdk: ${at} ${what}; move it away, then run again\n`, "", before, []]);
  }
  assert.deepEqual(got, want);
});

test("R11 an empty cmdline-tools folder, or a link to a folder, is used as it is: the install puts latest in it", async (t) => {
  for (const kind of ["a folder", "a link to a folder"]) {
    const fx = fixture(t);
    const tools = join(fx.sdk, "cmdline-tools");
    place(fx, tools, kind);
    const r = await run(served(fx), fx);  // "installed": latest is in place and says 24.0 (R3)
    assert.deepEqual([r.status, r.stdout, r.stderr, lstatSync(tools).isSymbolicLink()],
      [0, installs(fx.sdk), UNPACKING, kind === "a link to a folder"], kind);
  }
});
