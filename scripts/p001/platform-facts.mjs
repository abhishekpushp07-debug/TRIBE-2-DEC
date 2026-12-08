#!/usr/bin/env node
// @ts-check
// P001-A.A version 3: the build platform's facts, measured without writing anything (specs/P001-A.A-platform-facts/spec.md).
// Usage: node scripts/p001/platform-facts.mjs [--md] [--no-network] | --md --from <facts.json>
// Two test seams (proposed D-NEW-1), each used only by scripts/test/p001-platform-facts.test.mjs: FACTS_PROC, a folder
// read in place of /proc, and FACTS_HOSTS, a JSON file {"deadlineSeconds": n, "hosts": [{"name", "url", "purpose"}]}.
import { spawn } from "node:child_process";
import { accessSync, constants, existsSync, readFileSync, readdirSync, realpathSync, statSync, statfsSync } from "node:fs";
import os from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";

const USAGE = "usage: node scripts/p001/platform-facts.mjs [--md] [--no-network] | --md --from <facts.json>";
const GUIDE = join(import.meta.dirname, "..", "..", "memory", "product", "TRIBE-BUILD-GUIDE", "GUIDE.md");
const PROC = process.env.FACTS_PROC || "/proc";
const SEMVER = String.raw`(\d+(?:\.\d+)+)`;
const DOCKER_SOCKET = "/var/run/docker.sock";

/** @typedef {"measured" | "documented" | "not measured"} Label */
/**
 * A cgroup limit: `file` is the limit file's base name, `level` counts folders up from the process's own cgroup (0).
 * @typedef {{ kind: "limit", amount: number, unit: "bytes" | "CPUs", file: string, level: number }
 *   | { kind: "no limit", file: string, level: number } | { kind: "not measured" }} Limit
 */
/**
 * A tool. `runs` and `fails` were run, and only their standard output was read; `read` was never run, and its version
 * comes from `file`, an installed file or folder.
 * @typedef {{ kind: "absent", path: null, version: null } | { kind: "runs", path: string, version: string | null }
 *   | { kind: "fails", path: string, version: null, exitCode: number } | { kind: "read", path: string, version: string | null, file: string }
 *   | { kind: "not run", path: string, version: null, note: string }} Tool
 */
/** @typedef {{ kind: "answered", status: number, seconds: number } | { kind: "failed", error: string } | { kind: "skipped", note: string }} Attempt */
/** @typedef {{ kind: "ran", url: string, attempts: Attempt[], answered: number, medianSeconds: number | null } | { kind: "not run", url: string, note: string }} Probe */
/** @typedef {{ totalBytes: number, freeBytes: number }} Disk */
/**
 * A row's value, keyed by the row's kind; the Markdown renderer switches on it.
 * @typedef {{ kind: "plain", value: string | number | null } | { kind: "memory", value: number } | { kind: "disk", value: Disk | null }
 *   | { kind: "limit", value: Limit } | { kind: "tool", value: Tool } | { kind: "probe", value: Probe }} Value
 */
/** @typedef {Value & { id: string, fact: string, label: Label, source: string }} Row */
/** @typedef {{ here: string, same: "yes" | "no" | "not measured" }} Here */
/** @typedef {Here & { fact: string, line: number | null, guide: string }} Part4 */
/** @typedef {{ command: string, node: string, measuredAt: string, platform: string, facts: Row[], part4: Part4[] }} Run */

/** @param {string} p @returns {string | null} */
const read = (p) => { try { return readFileSync(p, "utf8"); } catch { return null; } };
/** @param {string} dir @returns {string[]} */
const names = (dir) => { try { return readdirSync(dir); } catch { return []; } };
/** @param {string | null | undefined} text @param {RegExp} re */
const match = (text, re) => text?.match(re)?.[1] ?? null;
/** @param {string} p */
function executable(p) {
  try { accessSync(p, constants.X_OK); return statSync(p).isFile(); } catch { return false; }
}
/** @param {string} p */
const ifExecutable = (p) => (executable(p) ? p : null);
/** The first `cmd` on PATH that can run, as PATH names it. @param {string} cmd */
const which = (cmd) => (process.env.PATH ?? "").split(":").filter(Boolean).map((d) => join(d, cmd)).find(executable) ?? null;
/** @param {string} p */
const real = (p) => { try { return realpathSync(p); } catch { return p; } };
/**
 * A row, labelled measured unless `measured` says otherwise.
 * @param {string} id @param {string} fact @param {Value} v @param {string} source @param {boolean} measured
 * @returns {Row}
 */
const row = (id, fact, v, source, measured = v.value !== null) => ({ id, fact, ...v, label: measured ? "measured" : "not measured", source });
/** @param {string} id @param {string} fact @param {string | number | null} value @param {string} source */
const plain = (id, fact, value, source) => row(id, fact, { kind: "plain", value }, source);

/** The CPUs in Cpus_allowed_list ("0-3,6" is 5): the count nproc shows. A CPU quota does not change it. @param {string | null} status */
function affinity(status) {
  const list = match(status, /^Cpus_allowed_list:\s*(\S+)$/m);
  const n = (list ?? "").split(",").map((r) => r.split("-").map(Number)).reduce((sum, [a = NaN, b = a]) => sum + b - a + 1, 0);
  return list && Number.isInteger(n) ? n : null;
}

/** @returns {Row[]} */
function machine() {
  /** @param {string} path */
  const disk = (path) => {
    /** @type {Disk | null} */
    let value = null;
    // statfs counts blocks in units of frsize, which Node does not expose: this assumes bsize equals frsize, as on the
    // file systems measured here (the test compares the size with df).
    try { const s = statfsSync(path); value = { totalBytes: s.blocks * s.bsize, freeBytes: s.bavail * s.bsize }; } catch { /* not measured */ }
    return row(`disk.${path}`, `Disk ${path}`, { kind: "disk", value }, "statfs");
  };
  return [
    plain("cpu.arch", "CPU architecture", os.machine(), "os.machine()"),
    plain("cpu.logical", "Logical CPUs online", os.cpus().length, "os.cpus()"),
    plain("cpu.available", "CPUs this process may run on (what nproc shows)", affinity(read(join(PROC, "self", "status"))), "/proc/self/status (Cpus_allowed_list)"),
    plain("cpu.model", "CPU model", os.cpus()[0]?.model ?? null, "os.cpus()"),
    row("memory.total", "Memory in the machine", { kind: "memory", value: os.totalmem() }, "os.totalmem()"),
    plain("os.name", "Operating system", match(read("/etc/os-release"), /^PRETTY_NAME="?([^"\n]*)"?$/m), "/etc/os-release"),
    plain("os.kernel", "Kernel", os.release(), "os.release()"),
    plain("kvm", "/dev/kvm (Android emulator acceleration)", existsSync("/dev/kvm") ? "present" : "absent", "/dev/kvm"),
    disk("/"), disk("/home/user"), disk("/tmp"),
  ];
}

/** @typedef {{ type: "cgroup" | "cgroup2", root: string, at: string, controllers: string[] }} Mount */
/** @typedef {{ controllers: string[], path: string }} Own */
/** The cgroup mounts in mountinfo text; a line without all its fields is skipped. @param {string} text @returns {Mount[]} */
function mountsOf(text) {
  /** @param {string} s */
  const unescape = (s) => s.replace(/\\(\d{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8)));
  return text.split("\n").flatMap((line) => {
    const [left = "", right = ""] = line.split(" - ");
    // A line with a mount point has a root before it; a line with options has a source before them.
    const [, , , root = "", at] = left.split(" "), [type, , options] = right.split(" ");
    if (at === undefined || options === undefined) return [];
    return type === "cgroup" || type === "cgroup2" ? [{ type, root: unescape(root), at: resolve(unescape(at)), controllers: options.split(",") }] : [];
  });
}
/** The process's cgroups, from lines "id:controllers:path"; a line with fewer fields is skipped. @param {string} text @returns {Own[]} */
const ownOf = (text) => text.split("\n").map((l) => l.split(":")).filter((f) => f.length >= 3)
  .map(([, c = "", ...p]) => ({ controllers: c.split(","), path: p.join(":") }));
/** @param {Mount[]} mounts */
function versionOf(mounts) {
  const v1 = mounts.some((m) => m.type === "cgroup"), v2 = mounts.some((m) => m.type === "cgroup2");
  return v1 && v2 ? "hybrid" : v1 ? "v1" : v2 ? "v2" : "none";
}
/**
 * The controller's mount, and the process's own cgroup as a path under the mount's root. Null when either is unknown, or
 * when the cgroup lies outside the mount's root, where the mount cannot show its files.
 * @param {Mount[]} mounts @param {Own[]} own @param {"memory" | "cpu"} controller
 */
function ownCgroup(mounts, own, controller) {
  const m = mounts.find((x) => x.type === "cgroup" && x.controllers.includes(controller)) ?? mounts.find((x) => x.type === "cgroup2");
  const path = m && own.find((p) => (m.type === "cgroup" ? p.controllers.includes(controller) : p.controllers.join(",") === ""))?.path;
  const inside = m && path !== undefined ? relative(m.root, path) : "..";
  return m && inside.split("/")[0] !== ".." ? { m, inside } : null;
}
/**
 * The folders that can hold a controller's limit: the process's own cgroup (level 0), then each parent up to the mount
 * point. The walk always meets the mount point: it is resolved (no trailing slash), and ownCgroup refuses a cgroup
 * outside the mount's root. None when ownCgroup finds no cgroup.
 * @param {Mount[]} mounts @param {Own[]} own @param {"memory" | "cpu"} controller
 */
function levels(mounts, own, controller) {
  const cg = ownCgroup(mounts, own, controller);
  /** @type {string[]} */
  const dirs = [];
  if (!cg) return { v1: false, dirs };
  for (let d = join(cg.m.at, cg.inside); ; d = dirname(d)) {
    dirs.push(d);
    if (d === cg.m.at) return { v1: cg.m.type === "cgroup", dirs };
  }
}
/** A memory limit file: bytes; null for no limit (max, or 2^62 or more); undefined when it cannot be read. @param {string} file */
function memoryAt(file) {
  const t = read(file)?.trim();
  const n = t ? Number(t) : NaN;
  return t === "max" || n >= 2 ** 62 ? null : n >= 0 ? n : undefined;
}
/**
 * A CPU quota in CPUs, quota over period (v1: cpu.cfs_quota_us and cpu.cfs_period_us; v2: cpu.max, "quota period");
 * null for no limit (max, or a negative quota); undefined when it cannot be read.
 * @param {string} dir @param {string} file @param {boolean} v1
 */
function cpuAt(dir, file, v1) {
  const [quota, period] = v1 ? [read(join(dir, file))?.trim(), read(join(dir, "cpu.cfs_period_us"))?.trim()] : (read(join(dir, file)) ?? "").trim().split(" ");
  if (quota === "max" || Number(quota) < 0) return null;
  const q = Number(quota), p = Number(period);
  return q > 0 && p > 0 ? q / p : undefined;
}
/**
 * A controller's limit as the process sees it: the smallest up the tree; "no limit" when every readable level has none;
 * "not measured" when no level can be read.
 * @param {Mount[]} mounts @param {Own[]} own @param {"memory" | "cpu"} controller
 * @returns {Limit}
 */
function limit(mounts, own, controller) {
  const { v1, dirs } = levels(mounts, own, controller), memory = controller === "memory";
  const file = memory ? (v1 ? "memory.limit_in_bytes" : "memory.max") : v1 ? "cpu.cfs_quota_us" : "cpu.max";
  /** @type {Limit} */
  let best = { kind: "not measured" };
  dirs.forEach((dir, level) => {
    const amount = memory ? memoryAt(join(dir, file)) : cpuAt(dir, file, v1);
    if (amount === null && best.kind === "not measured") best = { kind: "no limit", file, level };
    if (typeof amount === "number" && (best.kind !== "limit" || amount < best.amount)) best = { kind: "limit", amount, unit: memory ? "bytes" : "CPUs", file, level };
  });
  return best;
}
/** @returns {Row[]} */
function cgroups() {
  const mountinfo = read(join(PROC, "self", "mountinfo")), cgroup = read(join(PROC, "self", "cgroup"));
  const mounts = mountsOf(mountinfo ?? ""), own = ownOf(cgroup ?? "");
  const source = "/proc/self/mountinfo and /proc/self/cgroup, then the limit files from the process's own cgroup up to its mount";
  /** @param {string} id @param {string} fact @param {Limit} value */
  const limitRow = (id, fact, value) => row(id, fact, { kind: "limit", value }, source, value.kind !== "not measured");
  return [
    plain("cgroup.version", "cgroup version", mountinfo === null || cgroup === null ? null : versionOf(mounts), "/proc/self/mountinfo"),
    limitRow("cgroup.memory", "Memory limit (cgroup)", limit(mounts, own, "memory")),
    limitRow("cgroup.cpu", "CPU quota (cgroup)", limit(mounts, own, "cpu")),
  ];
}

/**
 * Where a tool's version comes from. `run`: run with `args`, and match `re` at the start of standard output only.
 * The other readers never run the tool, because it writes caches or state when started (traced with strace on
 * 2026-12-08): `text` matches `re` in a file, `names` matches `re` in a folder's names, and `package` reads a
 * package.json whose name is `name`; `at` is relative to the program's real path. `client`: the Docker daemon, asked
 * through the docker client.
 * @typedef {{ how: "run", args: string[], re: RegExp } | { how: "text" | "names", at: string, re: RegExp }
 *   | { how: "package", at: string, name: string } | { how: "client" }} Reader
 */
/** @param {string} words what precedes the version at the start of `--version`'s standard output @returns {Reader} */
const version = (words) => ({ how: "run", args: ["--version"], re: new RegExp(`^${words}${SEMVER}`) });
const SDK = process.env.ANDROID_HOME || join(os.homedir(), "android-sdk");
const BROWSERS = process.env.PLAYWRIGHT_BROWSERS_PATH || join(os.homedir(), ".cache", "ms-playwright");
const JAVA = /^JAVA_VERSION="([^"]+)"/m, REVISION = /^Pkg\.Revision=(\S+)/m;
/** The newest `<dir>/<name>/<rel>` that can run, among the names matching `re`. @param {string} dir @param {RegExp} re @param {string} rel */
const newest = (dir, re, rel) => names(dir).filter((n) => re.test(n)).sort((a, b) => b.localeCompare(a, "en", { numeric: true }))
  .map((n) => join(dir, n, rel)).find(executable) ?? null;
/** @type {{ id: string, find: () => string | null, reader: Reader }[]} */
const TOOLS = [
  { id: "node", find: () => which("node"), reader: version("v") },
  { id: "node24", find: () => ifExecutable("/opt/node24/bin/node"), reader: version("v") },
  { id: "npm", find: () => which("npm"), reader: { how: "package", at: "../../package.json", name: "npm" } },
  { id: "yarn", find: () => which("yarn"), reader: { how: "package", at: "../../package.json", name: "yarn" } },
  { id: "pnpm", find: () => which("pnpm"), reader: { how: "package", at: "../../package.json", name: "pnpm" } },
  { id: "java", find: () => which("java"), reader: { how: "text", at: "../../release", re: JAVA } },
  { id: "javac", find: () => which("javac"), reader: { how: "text", at: "../../release", re: JAVA } },
  { id: "gradle", find: () => which("gradle"), reader: { how: "names", at: "../../lib", re: new RegExp(`^gradle-launcher-${SEMVER}\\.jar$`, "m") } },
  { id: "maven", find: () => which("mvn"), reader: { how: "names", at: "../../lib", re: new RegExp(`^maven-core-${SEMVER}\\.jar$`, "m") } },
  { id: "kotlinc", find: () => which("kotlinc"), reader: { how: "text", at: "../../build.txt", re: new RegExp(`^${SEMVER}`) } },
  { id: "android-cmdline-tools", find: () => ifExecutable(join(SDK, "cmdline-tools", "latest", "bin", "sdkmanager")), reader: { how: "text", at: "../../source.properties", re: REVISION } },
  { id: "android-platform-tools", find: () => ifExecutable(join(SDK, "platform-tools", "adb")), reader: { how: "text", at: "../source.properties", re: REVISION } },
  { id: "psql", find: () => which("psql"), reader: version(String.raw`psql \(PostgreSQL\) `) },
  { id: "postgres", find: () => newest("/usr/lib/postgresql", /^\d+$/, "bin/postgres"), reader: version(String.raw`postgres \(PostgreSQL\) `) },
  { id: "ffmpeg", find: () => which("ffmpeg"), reader: { how: "run", args: ["-version"], re: new RegExp(`^ffmpeg version ${SEMVER}`) } },
  { id: "python3", find: () => which("python3"), reader: version("Python ") },
  { id: "curl", find: () => which("curl"), reader: version("curl ") },
  { id: "docker", find: () => which("docker"), reader: version("Docker version ") },
  { id: "docker-daemon", find: () => (existsSync(DOCKER_SOCKET) ? DOCKER_SOCKET : which("dockerd")), reader: { how: "client" } },
  { id: "chromium", find: () => newest(BROWSERS, /^chromium-\d+$/, "chrome-linux64/chrome"), reader: { how: "run", args: ["--version"], re: /^(?:Chromium|Google Chrome for Testing) (\d+(?:\.\d+){3})/ } },
  { id: "git", find: () => which("git"), reader: version("git version ") },
  { id: "gh", find: () => which("gh"), reader: version("gh version ") },
];
const CLIENT = ["version", "--format", "{{.Server.Version}}"];

/**
 * Runs a program with no shell. Its standard error is never read, and its standard output stays in memory.
 * @param {string} cmd @param {string[]} args @returns {Promise<{ code: number, stdout: string }>}
 */
function exec(cmd, args) {
  return new Promise((done) => {
    let stdout = "";
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "ignore"], timeout: 20000 });
    child.stdout.on("data", (d) => (stdout += d));
    child.on("error", () => done({ code: -1, stdout }));
    child.on("close", (code) => done({ code: code ?? -1, stdout }));
  });
}
/** @param {string} path the row's path @param {string} program @param {string[]} args @param {RegExp} re @returns {Promise<Tool>} */
async function ran(path, program, args, re) {
  const r = await exec(program, args);
  return r.code === 0 ? { kind: "runs", path, version: match(r.stdout, re) } : { kind: "fails", path, version: null, exitCode: r.code };
}
/** A package.json's version when its name is `name`. @param {string} file @param {string} name @returns {string | null} */
function packageVersion(file, name) {
  try { const j = JSON.parse(readFileSync(file, "utf8")); return j.name === name && typeof j.version === "string" ? j.version : null; } catch { return null; }
}
/** @param {string} path @param {Reader} reader @returns {Promise<Tool>} */
async function toolValue(path, reader) {
  const file = "at" in reader ? join(real(path), reader.at) : "";
  const docker = which("docker");
  switch (reader.how) {
    case "run": return ran(path, path, reader.args, reader.re);
    case "client": return docker ? ran(path, docker, CLIENT, /^(\S+)\s*$/) : { kind: "not run", path, version: null, note: "no docker client to ask" };
    case "text": return { kind: "read", path, version: match(read(file), reader.re), file };
    case "names": return { kind: "read", path, version: match(names(file).join("\n"), reader.re), file };
    case "package": return { kind: "read", path, version: packageVersion(file, reader.name), file };
  }
}
/** @returns {Promise<Row[]>} */
function tools() {
  return Promise.all(TOOLS.map(async ({ id, find, reader }) => {
    const path = find();
    /** @type {Tool} */
    const value = path === null ? { kind: "absent", path: null, version: null } : await toolValue(path, reader);
    const how = reader.how === "run" ? `${reader.args.join(" ")}, standard output only` : reader.how === "client" ? `docker ${CLIENT.join(" ")}, standard output only`
      : "its installed files (never run: it writes caches or state when started)";
    return row(`tool.${id}`, id, { kind: "tool", value }, path === null ? "not found" : how);
  }));
}

const ENV = ["ANDROID_HOME", "JAVA_HOME", "GRADLE_USER_HOME", "DATABASE_URL", "CI", "CLAUDE_CODE_REMOTE"];
const env = () => ENV.map((n) => plain(`env.${n}`, `Environment variable ${n}`, process.env[n] ? "set" : "not set", "the environment (whether the variable is set)"));

const HOSTS = [
  ["registry.npmjs.org", "https://registry.npmjs.org/-/ping", "npm packages"],
  ["repo.maven.apache.org", "https://repo.maven.apache.org/maven2/org/jetbrains/kotlin/kotlin-stdlib/maven-metadata.xml", "Maven Central"],
  ["maven-central.storage-download.googleapis.com", "https://maven-central.storage-download.googleapis.com/maven2/org/jetbrains/kotlin/kotlin-stdlib/maven-metadata.xml", "Google's mirror of Maven Central (D-158)"],
  ["maven.google.com", "https://maven.google.com/androidx/core/core/maven-metadata.xml", "Google Maven (AndroidX, Android Gradle Plugin)"],
  ["dl.google.com", "https://dl.google.com/android/repository/repository2-3.xml", "Android SDK repository"],
  ["services.gradle.org", "https://services.gradle.org/distributions/gradle-9.9.3-bin.zip", "Gradle distribution download"],
  ["plugins.gradle.org", "https://plugins.gradle.org/m2/org/jetbrains/kotlin/multiplatform/org.jetbrains.kotlin.multiplatform.gradle.plugin/maven-metadata.xml", "Gradle plugin portal"],
  ["github.com", "https://github.com/", "GitHub web pages, not needed by builds"],
  ["github.com/releases", "https://github.com/JetBrains/kotlin/releases/download/v2.1.0/kotlin-compiler-2.1.0.zip", "GitHub release downloads"],
  ["api.github.com", "https://api.github.com/", "GitHub API"],
  ["registry-1.docker.io", "https://registry-1.docker.io/v2/", "Docker Hub registry (401 means it answered)"],
  ["auth.docker.io", "https://auth.docker.io/token?service=registry.docker.io&scope=repository:library/alpine:pull", "Docker Hub tokens"],
  ["archive.ubuntu.com", "https://archive.ubuntu.com/ubuntu/dists/noble/Release", "Ubuntu packages"],
  ["pypi.org", "https://pypi.org/simple/", "PyPI index"],
  ["files.pythonhosted.org", "https://files.pythonhosted.org/packages/source/r/requests/requests-2.32.3.tar.gz", "PyPI downloads"],
].map(([name = "", url = "", purpose = ""]) => ({ name, url, purpose }));
// curl's exit codes by the meaning curl's manual gives them (curl 8.5.0, `curl --manual`, EXIT CODES, read 2026-12-08);
// any other code is "other error". curl's own message is never read.
/** @type {Record<number, string>} */
const CURL = { 5: "could not resolve proxy", 6: "could not resolve host", 7: "failed to connect to host", 28: "operation timeout",
  35: "SSL connect error", 47: "too many redirects", 52: "the server did not reply anything", 56: "failure in receiving network data",
  60: "peer certificate cannot be authenticated with known CA certificates" };
/** @param {number[]} xs */
function median(xs) {
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length === 0 ? null : s.length % 2 ? s[m] ?? null : ((s[m - 1] ?? 0) + (s[m] ?? 0)) / 2;
}
/**
 * One attempt, stopped at the deadline shared by all probes; skipped when less than half a second is left.
 * @param {string} curl @param {string} url @param {number} deadline epoch milliseconds @returns {Promise<Attempt>}
 */
async function attempt(curl, url, deadline) {
  const left = Math.floor(Math.min(10000, deadline - Date.now()) / 100) / 10;
  if (left < 0.5) return { kind: "skipped", note: "not run: deadline" };
  // -q first: curl reads no config file.
  const r = await exec(curl, ["-q", "-s", "-o", "/dev/null", "-L", "-r", "0-0", "--max-time", left.toFixed(1), "-w", "%{http_code} %{time_total}", url]);
  const [status = 0, seconds = 0] = r.stdout.trim().split(" ").map(Number);
  return r.code === 0 && status > 0 ? { kind: "answered", status, seconds } : { kind: "failed", error: `curl ${r.code}: ${CURL[r.code] ?? "other error"}` };
}
/** Three attempts at one URL; when the deadline skipped all three, the probe did not run. @param {string} curl @param {string} url @param {number} deadline @returns {Promise<Probe>} */
async function probe(curl, url, deadline) {
  /** @type {Attempt[]} */
  const attempts = [];
  for (let i = 0; i < 3; i++) attempts.push(await attempt(curl, url, deadline));
  if (attempts.every((a) => a.kind === "skipped")) return { kind: "not run", url, note: "not run: deadline" };
  const answered = attempts.flatMap((a) => (a.kind === "answered" ? [a.seconds] : []));
  return { kind: "ran", url, attempts, answered: answered.length, medianSeconds: median(answered) };
}
/** @param {boolean} network @returns {Promise<Row[]>} */
async function probes(network) {
  /** @type {{ deadlineSeconds: number, hosts: { name: string, url: string, purpose: string }[] }} */
  const seam = process.env.FACTS_HOSTS ? JSON.parse(readFileSync(process.env.FACTS_HOSTS, "utf8")) : { deadlineSeconds: 120, hosts: HOSTS };
  const curl = which("curl"), deadline = Date.now() + 1000 * seam.deadlineSeconds;
  /** @type {Row[]} */
  const rows = [];
  for (const { name, url, purpose } of seam.hosts) {
    /** @type {Probe} */
    const value = network && curl ? await probe(curl, url, deadline) : { kind: "not run", url, note: network ? "not run: curl not found" : "not run: --no-network" };
    const fact = `${new URL(url).protocol.slice(0, -1).toUpperCase()} ${name}: ${purpose}`;
    rows.push(row(`probe.${name}`, fact, { kind: "probe", value }, "curl -q, 3 attempts, first byte only, redirects followed", value.kind === "ran"));
  }
  return rows;
}

// The one documented fact; it holds only on the platform it was documented for, a Claude Code cloud session.
/** @type {Row} */
const PERSISTENCE = { id: "documented.persistence", fact: "What persists", kind: "plain", label: "documented",
  value: "Nothing in the VM: a session's VM is reclaimed after a period of inactivity, and a reopened session gets a fresh VM, with its conversation history restored and its code cloned from GitHub. Only work pushed to GitHub reaches it.",
  source: "Claude Code on the web documentation (https://code.claude.com/docs/en/claude-code-on-the-web: the introduction and \"Environment expired\"), read 2026-12-08" };

/** @param {number} b */
const gib = (b) => `${(b / 2 ** 30).toFixed(2)} GiB`;
/** @param {Limit} l @returns {string} */
function limitText(l) {
  switch (l.kind) {
    case "not measured": return "not measured";
    case "no limit": return `no limit (${l.file}, level ${l.level})`;
    case "limit": return `${l.unit === "bytes" ? gib(l.amount) : `${l.amount} CPUs`} (${l.file}, level ${l.level})`;
  }
}
/** @param {boolean} b @returns {"yes" | "no"} */
const yes = (b) => (b ? "yes" : "no");
/** @type {Here} */
const UNKNOWN = { here: "not measured", same: "not measured" };
/** @param {string | number | null} v @param {boolean} same @returns {Here} */
const plainHere = (v, same) => (v === null ? UNKNOWN : { here: String(v), same: yes(same) });
/** @param {Limit} l @param {number} guide @returns {Here} */
const limitHere = (l, guide) => (l.kind === "not measured" ? UNKNOWN : { here: limitText(l), same: yes(l.kind === "limit" && l.amount === guide) });
/** @param {Tool} t @param {(version: string) => boolean} guide @returns {Here} */
function toolHere(t, guide) {
  if (t.kind === "absent") return { here: "absent", same: "no" };
  return t.version === null ? { here: "present, version unknown", same: "not measured" } : { here: t.version, same: yes(guide(t.version)) };
}
/**
 * GUIDE Part 4's machine facts, each with the guide's own words found on their line, next to this platform's value.
 * @param {Row[]} facts @returns {Part4[]}
 */
function part4(facts) {
  /** @param {string} id */
  const get = (id) => facts.find((r) => r.id === id);
  /** @param {string} id */
  const value = (id) => { const r = get(id); return r?.kind === "plain" ? r.value : null; };
  /** @param {string} id @returns {Limit} */
  const limitOf = (id) => { const r = get(id); return r?.kind === "limit" ? r.value : { kind: "not measured" }; };
  /** @param {string} id @returns {Tool} */
  const toolOf = (id) => { const r = get(id); return r?.kind === "tool" ? r.value : { kind: "absent", path: null, version: null }; };
  const disk = get("disk./"), gb = disk?.kind === "disk" && disk.value ? (disk.value.totalBytes / 1e9).toFixed(1) : null;
  const onPlatform = facts.some((r) => r.label === "documented");
  /** @type {[string, string, Here][]} */
  const table = [
    ["CPU architecture", "aarch64 (arm64)", plainHere(value("cpu.arch"), value("cpu.arch") === "aarch64")],
    ["CPUs shown by nproc", "shows 16 CPUs", plainHere(value("cpu.available"), value("cpu.available") === 16)],
    ["cgroup version", "`/sys/fs/cgroup/cpu.max` = `400000 100000`", plainHere(value("cgroup.version"), value("cgroup.version") === "v2")],
    ["CPU quota", "cgroup quota is 4 CPUs", limitHere(limitOf("cgroup.cpu"), 4)],
    ["Memory limit", "an 8 GiB limit", limitHere(limitOf("cgroup.memory"), 8 * 2 ** 30)],
    ["What persists", "only `/app`, `/root` and `/data/db`", onPlatform ? { here: "nothing in the VM; only work pushed to GitHub (documented)", same: "no" } : UNKNOWN],
    ["Disk", "about 9.8 GB in total", gb === null ? UNKNOWN : { here: `${gb} GB in total (/)`, same: yes(gb === "9.8") }],
    ["PostgreSQL", "PostgreSQL 15 from the Debian bookworm apt repository", toolHere(toolOf("tool.postgres"), (v) => v.split(".")[0] === "15")],
    ["/dev/kvm", "no `/dev/kvm`", plainHere(value("kvm"), value("kvm") === "absent")],
    ["FFmpeg", "FFmpeg 5.1.9", toolHere(toolOf("tool.ffmpeg"), (v) => v === "5.1.9")],
  ];
  const lines = (read(GUIDE) ?? "").split("\n");
  const first = lines.findIndex((l) => l.startsWith("# Part 4")), last = lines.findIndex((l) => l.startsWith("# Part 5"));
  /** @param {string} words */
  const lineOf = (words) => { const i = lines.findIndex((l, n) => n > first && n < last && l.includes(words)); return i < 0 ? null : i + 1; };
  return table.map(([fact, guide, here]) => ({ fact, line: lineOf(guide), guide, ...here }));
}

/** @param {string[]} args @param {boolean} network @returns {Promise<Run>} */
async function measure(args, network) {
  const measuredAt = new Date().toISOString(), onPlatform = process.env.CLAUDE_CODE_REMOTE === "true";
  const facts = [...machine(), ...cgroups(), ...(await tools()), ...env(), ...(await probes(network)), ...(onPlatform ? [PERSISTENCE] : [])];
  return { command: ["node scripts/p001/platform-facts.mjs", ...args].join(" "), node: process.version, measuredAt,
    platform: onPlatform ? "Claude Code cloud session" : "not identified", facts, part4: part4(facts) };
}

/** @param {Tool} t @returns {string} */
function toolText(t) {
  switch (t.kind) {
    case "absent": return "absent";
    case "runs": return `${t.version ?? "version unknown"} at ${t.path}`;
    case "fails": return `version unknown at ${t.path} (exit code ${t.exitCode})`;
    case "read": return `${t.version ?? "version unknown"} at ${t.path} (read from ${t.file}; not run)`;
    case "not run": return `version unknown at ${t.path} (${t.note})`;
  }
}
/** @param {Attempt} a @returns {string} */
function attemptText(a) {
  switch (a.kind) {
    case "answered": return String(a.status);
    case "failed": return a.error;
    case "skipped": return a.note;
  }
}
/** @param {Probe} p */
const probeText = (p) => (p.kind === "not run" ? p.note : `${p.attempts.map(attemptText).join(", ")} (${p.answered}/3 answered, median ${p.medianSeconds ?? "n/a"} s)`);
/** The value cell of a row: one exhaustive switch over the row's kind. @param {Row} r @returns {string} */
function show(r) {
  switch (r.kind) {
    case "plain": return r.value === null ? "not measured" : String(r.value);
    case "memory": return gib(r.value);
    case "disk": return r.value === null ? "not measured" : `${gib(r.value.totalBytes)} in total, ${gib(r.value.freeBytes)} free`;
    case "limit": return limitText(r.value);
    case "tool": return toolText(r.value);
    case "probe": return probeText(r.value);
  }
}
/** @param {Run} f */
function markdown(f) {
  /** @param {string} s */
  const cell = (s) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");
  /** @param {string[]} head @param {string[][]} rows */
  const table = (head, rows) => [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.map(cell).join(" | ")} |`)];
  return [`# Platform facts`, "", `Measured at ${f.measuredAt} by \`${f.command}\` (Node ${f.node}); platform: ${f.platform}.`, "",
    ...table(["Fact", "Value", "Label", "Source"], f.facts.map((r) => [r.fact, show(r), r.label, r.source])), "",
    "## GUIDE Part 4 next to this platform", "",
    ...table(["Fact", "GUIDE Part 4 (line)", "This platform", "Same?"], f.part4.map((p) => [p.fact, `${p.guide} (line ${p.line ?? "not found"})`, p.here, p.same])), ""].join("\n");
}

/** @returns {never} */
function usage() {
  process.stderr.write(`${USAGE}\n`);
  process.exit(2);
}
/** A saved run, when the file holds one: its facts and part4 are lists. @param {string} file @returns {Run | null} */
function saved(file) {
  try { const f = JSON.parse(readFileSync(file, "utf8")); return Array.isArray(f?.facts) && Array.isArray(f?.part4) ? f : null; } catch { return null; }
}

const args = process.argv.slice(2);
/** @type {{ md?: boolean, "no-network"?: boolean, from?: string } | null} */
let opts = null;
try {
  opts = parseArgs({ args, options: { md: { type: "boolean" }, "no-network": { type: "boolean" }, from: { type: "string" } } }).values;
} catch { /* an unknown flag, a missing value or a stray word */ }
if (!opts) usage();
if (opts.from === undefined) {
  const f = await measure(args, !opts["no-network"]);
  process.stdout.write(opts.md ? markdown(f) : `${JSON.stringify(f, null, 2)}\n`);
} else {
  const run = opts.md && !opts["no-network"] ? saved(opts.from) : null;
  if (!run) usage();
  process.stdout.write(markdown(run));
}
