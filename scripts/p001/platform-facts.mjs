#!/usr/bin/env node
// P001-A.A: the build platform's facts, measured without writing anything (specs/P001-A.A-platform-facts/spec.md).
// Usage: node scripts/p001/platform-facts.mjs [--json | --md] [--no-network] | --md --from <facts.json>
// Test-only overrides: FACTS_PROC (a fake /proc), FACTS_HOSTS (a JSON file: {"deadlineSeconds": n, "hosts": [...]}).
import { spawn } from "node:child_process";
import { accessSync, constants, existsSync, readFileSync, readdirSync, realpathSync, statSync, statfsSync } from "node:fs";
import os from "node:os";
import { dirname, join, relative } from "node:path";
import { parseArgs } from "node:util";

const USAGE = "usage: node scripts/p001/platform-facts.mjs [--json | --md] [--no-network] | --md --from <facts.json>";
const GUIDE = join(import.meta.dirname, "..", "..", "memory", "product", "TRIBE-BUILD-GUIDE", "GUIDE.md");
const PROC = process.env.FACTS_PROC || "/proc";

// Reads a file, or a folder's names one per line; null when neither can be read.
function content(p) {
  try { return statSync(p).isDirectory() ? readdirSync(p).join("\n") : readFileSync(p, "utf8"); } catch { return null; }
}
function executable(p) {
  try { accessSync(p, constants.X_OK); return statSync(p).isFile(); } catch { return false; }
}
const which = (cmd) => (process.env.PATH ?? "").split(":").filter(Boolean).map((d) => join(d, cmd)).find(executable) ?? null;
const real = (p) => { try { return realpathSync(p); } catch { return p; } };
const up = (p, n) => (n === 0 ? p : up(dirname(p), n - 1));
const row = (id, kind, fact, value, label, source, note) => ({ id, kind, fact, value, label, source, ...(note ? { note } : {}) });
const measured = (id, fact, value, source) => row(id, "machine", fact, value, value === null ? "not measured" : "measured", source);

// Runs a program with no shell and no inherited output; the output stays in memory and is never printed.
function exec(cmd, args) {
  return new Promise((resolve) => {
    let stdout = "", output = "";
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"], timeout: 20000 });
    child.stdout.on("data", (d) => { stdout += d; output += d; });
    child.stderr.on("data", (d) => { output += d; });
    child.on("error", () => resolve({ code: -1, stdout, output }));
    child.on("close", (code) => resolve({ code: code ?? -1, stdout, output }));
  });
}

function machine() {
  const disk = (path) => {
    try { const s = statfsSync(path); return measured(`disk.${path}`, `Disk ${path}`, { totalBytes: s.blocks * s.bsize, freeBytes: s.bavail * s.bsize }, "statfs"); }
    catch { return measured(`disk.${path}`, `Disk ${path}`, null, "statfs"); }
  };
  return [
    measured("cpu.arch", "CPU architecture", os.machine(), "os.machine()"),
    measured("cpu.logical", "Logical CPUs online", os.cpus().length, "os.cpus()"),
    measured("cpu.available", "CPUs this process can use (nproc)", os.availableParallelism(), "os.availableParallelism()"),
    measured("cpu.model", "CPU model", os.cpus()[0]?.model ?? null, "os.cpus()"),
    measured("memory.total", "Memory in the machine", os.totalmem(), "os.totalmem()"),
    measured("os.name", "Operating system", content("/etc/os-release")?.match(/^PRETTY_NAME="?([^"\n]*)"?$/m)?.[1] ?? null, "/etc/os-release"),
    measured("os.kernel", "Kernel", os.release(), "os.release()"),
    measured("kvm", "/dev/kvm (Android emulator acceleration)", existsSync("/dev/kvm") ? "present" : "absent", "/dev/kvm"),
    disk("/"), disk("/home/user"), disk("/tmp"),
  ];
}

// cgroup limits as this process sees them: its own folder for the controller, then each parent up to the mount.
// The smallest limit wins. A level without a limit reads as null; no readable level at all is "not measured".
function cgroups() {
  const source = `${PROC}/self/mountinfo and ${PROC}/self/cgroup`;
  const mountinfo = content(join(PROC, "self", "mountinfo")), own = content(join(PROC, "self", "cgroup"));
  const mounts = (mountinfo ?? "").split("\n").map((l) => l.split(" ")).filter((f) => ["cgroup", "cgroup2"].includes(f[f.indexOf("-") + 1]))
    .map((f) => ({ type: f[f.indexOf("-") + 1], root: f[3], at: f[4].replace(/\\(\d{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8))),
      controllers: f[f.indexOf("-") + 3].split(",") }));
  const paths = (own ?? "").split("\n").filter(Boolean).map((l) => l.split(":")).map(([, c, ...p]) => ({ controllers: c.split(","), path: p.join(":") }));
  const v1 = mounts.some((m) => m.type === "cgroup"), v2 = mounts.some((m) => m.type === "cgroup2");
  const version = mountinfo === null || own === null ? null : v1 && v2 ? "hybrid" : v1 ? "v1" : v2 ? "v2" : "none";
  const levels = (controller) => {
    const m = mounts.find((x) => x.type === "cgroup" && x.controllers.includes(controller)) ?? mounts.find((x) => x.type === "cgroup2");
    const path = m && paths.find((p) => (m.type === "cgroup" ? p.controllers.includes(controller) : p.controllers[0] === ""))?.path;
    if (!path || relative(m.root, path).startsWith("..")) return [];
    const dirs = [];
    for (let d = join(m.at, relative(m.root, path)); ; d = dirname(d)) { dirs.push({ v1: m.type === "cgroup", dir: d }); if (d === m.at) return dirs; }
  };
  const smallest = (controller, read) => {
    const found = levels(controller).map(read).filter((x) => x.amount !== undefined);
    const best = found.filter((x) => x.amount !== null).sort((a, b) => a.amount - b.amount)[0];
    if (!found.length) return { amount: null, noLimit: false, file: null, label: "not measured" };
    return best ? { ...best, noLimit: false, label: "measured" } : { amount: null, noLimit: true, file: found[0].file, label: "measured" };
  };
  const number = (file) => { const t = content(file); return t === null ? undefined : t.trim(); };
  const memory = smallest("memory", ({ v1: isV1, dir }) => {
    const file = join(dir, isV1 ? "memory.limit_in_bytes" : "memory.max"), t = number(file);
    return { file, amount: t === undefined ? undefined : t === "max" || Number(t) >= 2 ** 62 ? null : Number(t) };
  });
  const cpu = smallest("cpu", ({ v1: isV1, dir }) => {
    const file = join(dir, isV1 ? "cpu.cfs_quota_us" : "cpu.max");
    const [quota, period] = isV1 ? [number(file), number(join(dir, "cpu.cfs_period_us"))] : (number(file) ?? "").split(" ");
    if (quota === undefined || quota === "" || period === undefined) return { file, amount: undefined };
    return { file, amount: quota === "max" || Number(quota) < 0 ? null : Number(quota) / Number(period) };
  });
  return [
    row("cgroup.version", "machine", "cgroup version", version, version === null ? "not measured" : "measured", source),
    row("cgroup.memory", "limit", "Memory limit (cgroup)", { bytes: memory.amount, noLimit: memory.noLimit, file: memory.file }, memory.label, source),
    row("cgroup.cpu", "limit", "CPU quota (cgroup)", { cpus: cpu.amount, noLimit: cpu.noLimit, file: cpu.file }, cpu.label, source),
  ];
}

// How each tool is found and how its version is read. Tools that write caches or state when started (traced with
// strace on 2026-12-08: java, javac, gradle, mvn, yarn, npm, pnpm and the Android tools) are never run: their
// version comes from an installed file. Every other tool here was traced writing nothing when asked its version.
const ran = (args, re) => async (path) => {
  const r = await exec(path, args), m = r.output.match(re), source = `ran ${path} ${args.join(" ")}`;
  if (r.code !== 0) return { runs: false, version: null, note: `exit code ${r.code}`, source };
  return m ? { runs: true, version: m[1], source } : { runs: true, version: null, note: "no version in its output", source };
};
const fromFile = (at, version) => async (path) => {
  const file = at(real(path)), text = content(file), v = text === null ? null : version(text);
  return { runs: null, version: v, source: `read ${file} (not run: it writes when started)`, ...(v ? {} : { note: `no version in ${file}` }) };
};
const match = (re) => (text) => text.match(re)?.[1] ?? null;
const pkg = (name) => (text) => { try { const j = JSON.parse(text); return j.name === name ? j.version : null; } catch { return null; } };
const SEMVER = String.raw`(\d+(?:\.\d+)+)`;
const sdk = (rel) => [process.env.ANDROID_HOME, join(os.homedir(), "android-sdk")].filter(Boolean).map((d) => join(d, rel)).find(executable) ?? null;
const newest = (dir, re, rel) => (content(dir) ?? "").split("\n").filter((n) => re.test(n)).sort((a, b) => b.localeCompare(a, "en", { numeric: true })).map((n) => join(dir, n, rel)).find(executable) ?? null;
const browsers = process.env.PLAYWRIGHT_BROWSERS_PATH || "/opt/pw-browsers";
const TOOLS = [
  ["node", () => which("node"), ran(["--version"], new RegExp(`^v${SEMVER}`, "m"))],
  ["node24", () => (executable("/opt/node24/bin/node") ? "/opt/node24/bin/node" : null), ran(["--version"], new RegExp(`^v${SEMVER}`, "m"))],
  ["npm", () => which("npm"), fromFile((p) => join(up(p, 2), "package.json"), pkg("npm"))],
  ["yarn", () => which("yarn"), fromFile((p) => join(up(p, 2), "package.json"), pkg("yarn"))],
  ["pnpm", () => which("pnpm"), fromFile((p) => join(up(p, 2), "package.json"), pkg("pnpm"))],
  ["java", () => which("java"), fromFile((p) => join(up(p, 2), "release"), match(/^JAVA_VERSION="([^"]+)"/m))],
  ["javac", () => which("javac"), fromFile((p) => join(up(p, 2), "release"), match(/^JAVA_VERSION="([^"]+)"/m))],
  ["gradle", () => which("gradle"), fromFile((p) => join(up(p, 2), "lib"), match(new RegExp(`^gradle-launcher-${SEMVER}\\.jar$`, "m")))],
  ["maven", () => which("mvn"), fromFile((p) => join(up(p, 2), "lib"), match(new RegExp(`^maven-core-${SEMVER}\\.jar$`, "m")))],
  ["kotlinc", () => which("kotlinc"), fromFile((p) => join(up(p, 2), "build.txt"), match(new RegExp(`^${SEMVER}`)))],
  ["android-cmdline-tools", () => sdk("cmdline-tools/latest/bin/sdkmanager"), fromFile((p) => join(up(p, 2), "source.properties"), match(/^Pkg\.Revision=(\S+)/m))],
  ["android-platform-tools", () => sdk("platform-tools/adb"), fromFile((p) => join(up(p, 1), "source.properties"), match(/^Pkg\.Revision=(\S+)/m))],
  ["psql", () => which("psql"), ran(["--version"], new RegExp(`PostgreSQL\\) ${SEMVER}`))],
  ["postgres", () => newest("/usr/lib/postgresql", /^\d+$/, "bin/postgres"), ran(["--version"], new RegExp(`PostgreSQL\\) ${SEMVER}`))],
  ["ffmpeg", () => which("ffmpeg"), ran(["-version"], new RegExp(`^ffmpeg version ${SEMVER}`, "m"))],
  ["python3", () => which("python3"), ran(["--version"], new RegExp(`^Python ${SEMVER}`, "m"))],
  ["curl", () => which("curl"), ran(["--version"], new RegExp(`^curl ${SEMVER}`, "m"))],
  ["docker", () => which("docker"), ran(["--version"], new RegExp(`^Docker version ${SEMVER}`, "m"))],
  ["docker-daemon", () => which("docker"), ran(["version", "--format", "{{.Server.Version}}"], new RegExp(`^${SEMVER}`, "m"))],
  ["chromium", () => newest(browsers, /^chromium-\d+$/, "chrome-linux64/chrome"), ran(["--version"], /(\d+\.\d+\.\d+\.\d+)/)],
  ["git", () => which("git"), ran(["--version"], new RegExp(`^git version ${SEMVER}`, "m"))],
  ["gh", () => which("gh"), ran(["--version"], new RegExp(`^gh version ${SEMVER}`, "m"))],
];
function tools() {
  return Promise.all(TOOLS.map(async ([name, find, version]) => {
    const path = find();
    if (!path) return row(`tool.${name}`, "tool", name, { present: false, runs: null, version: null, path: null }, "measured", "not found");
    const { source, ...v } = await version(path);
    return row(`tool.${name}`, "tool", name, { present: true, path, ...v }, "measured", source);
  }));
}

const ENV = ["ANDROID_HOME", "JAVA_HOME", "GRADLE_USER_HOME", "HTTPS_PROXY", "DATABASE_URL", "CI", "CLAUDE_CODE_REMOTE"];
const env = () => ENV.map((n) => row(`env.${n}`, "env", `${n} is set`, Boolean(process.env[n]), "measured", "the environment (whether set; values are never read into the output)"));

const HOSTS = [
  ["registry.npmjs.org", "https://registry.npmjs.org/-/ping", "npm packages"],
  ["repo.maven.apache.org", "https://repo.maven.apache.org/maven2/org/jetbrains/kotlin/kotlin-stdlib/maven-metadata.xml", "Maven Central"],
  ["maven-central.storage-download.googleapis.com", "https://maven-central.storage-download.googleapis.com/maven2/org/jetbrains/kotlin/kotlin-stdlib/maven-metadata.xml", "Google's mirror of Maven Central (D-158)"],
  ["maven.google.com", "https://maven.google.com/androidx/core/core/maven-metadata.xml", "Google Maven (AndroidX, Android Gradle Plugin)"],
  ["dl.google.com", "https://dl.google.com/android/repository/repository2-3.xml", "Android SDK repository"],
  ["services.gradle.org", "https://services.gradle.org/distributions/gradle-9.9.3-bin.zip", "Gradle distribution download"],
  ["plugins.gradle.org", "https://plugins.gradle.org/m2/org/jetbrains/kotlin/multiplatform/org.jetbrains.kotlin.multiplatform.gradle.plugin/maven-metadata.xml", "Gradle plugin portal"],
  ["github.com", "https://github.com/abhishekpushp07-debug/tribe-2-dec", "repository web pages, not needed by builds"],
  ["github.com/releases", "https://github.com/JetBrains/kotlin/releases/download/v2.1.0/kotlin-compiler-2.1.0.zip", "GitHub release downloads"],
  ["api.github.com", "https://api.github.com/", "GitHub API"],
  ["registry-1.docker.io", "https://registry-1.docker.io/v2/", "Docker Hub registry (401 means it answered)"],
  ["auth.docker.io", "https://auth.docker.io/token?service=registry.docker.io&scope=repository:library/alpine:pull", "Docker Hub tokens"],
  ["archive.ubuntu.com", "https://archive.ubuntu.com/ubuntu/dists/noble/Release", "Ubuntu packages"],
  ["pypi.org", "https://pypi.org/simple/", "PyPI index"],
  ["files.pythonhosted.org", "https://files.pythonhosted.org/packages/source/r/requests/requests-2.32.3.tar.gz", "PyPI downloads"],
].map(([name, url, purpose]) => ({ name, url, purpose }));
// curl's exit codes, by name; curl's own message is never shown because it can name the proxy.
const CURL = { 5: "could not resolve proxy", 6: "could not resolve host", 7: "could not connect", 28: "timed out", 35: "TLS handshake failed",
  47: "too many redirects", 52: "empty reply", 56: "connection reset", 60: "certificate problem" };
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length === 0 ? null : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
async function probes(network) {
  const seam = process.env.FACTS_HOSTS ? JSON.parse(readFileSync(process.env.FACTS_HOSTS, "utf8")) : { deadlineSeconds: 120, hosts: HOSTS };
  const curl = which("curl"), deadline = Date.now() + 1000 * seam.deadlineSeconds, rows = [];
  for (const { name, url, purpose } of seam.hosts) {
    const fact = `${new URL(url).protocol.slice(0, -1).toUpperCase()} ${name}: ${purpose}`;
    const why = !network ? "not run: --no-network" : !curl ? "not run: curl not found" : null;
    if (why) { rows.push(row(`probe.${name}`, "probe", fact, { url, attempts: [], answered: 0, medianSeconds: null }, "not measured", "curl", why)); continue; }
    const attempts = [];
    for (let i = 0; i < 3; i++) {
      const left = (deadline - Date.now()) / 1000;
      if (left < 0.5) { attempts.push({ status: null, seconds: null, error: "not run: deadline" }); continue; }
      const r = await exec(curl, ["-sS", "-o", "/dev/null", "-L", "-r", "0-0", "--max-time", Math.min(10, left).toFixed(1), "-w", "%{http_code} %{time_total}", url]);
      const [status, seconds] = r.stdout.trim().split(" ").map(Number);
      attempts.push(r.code === 0 && status ? { status, seconds, error: null } : { status: null, seconds: null, error: `curl ${r.code}${CURL[r.code] ? `: ${CURL[r.code]}` : ""}` });
    }
    const answered = attempts.filter((a) => a.status !== null);
    rows.push(row(`probe.${name}`, "probe", fact, { url, attempts, answered: answered.length, medianSeconds: median(answered.map((a) => a.seconds)) },
      "measured", "curl, 3 attempts, first byte only, redirects followed"));
  }
  return rows;
}

// Documented facts hold only on the platform they were documented for.
const DOCUMENTED = [
  ["documented.persistence", "What persists", "Nothing in the container: it is cloned fresh at the start and reclaimed after inactivity or at the end of the session. Only work pushed to GitHub survives.",
    "Claude Code cloud environment (code.claude.com/docs/en/claude-code-on-the-web), read 2026-12-08"],
  ["documented.network", "Network policy", "Outbound access is unrestricted. GitHub pages and the GitHub API go through the session's GitHub proxy, which serves only the repositories attached to the session.",
    "this session's environment settings and instructions, read 2026-12-08"],
];

// GUIDE Part 4's machine facts: the guide's own words, found on their line, next to this platform's value.
function part4(facts) {
  const v = (id) => facts.find((r) => r.id === id)?.value ?? null;
  const lines = (content(GUIDE) ?? "").split("\n");
  const [first, last] = [lines.findIndex((l) => l.startsWith("# Part 4")), lines.findIndex((l) => l.startsWith("# Part 5"))];
  const lineOf = (words) => { const i = lines.findIndex((l, n) => n > first && n < last && l.includes(words)); return i < 0 ? null : i + 1; };
  const gib = (b) => `${(b / 2 ** 30).toFixed(2)} GiB`;
  const limit = (l, show) => (l?.noLimit ? "no limit" : l?.file ? show(l) : null);
  const [mem, cpu, disk] = [v("cgroup.memory"), v("cgroup.cpu"), v("disk./")];
  const onPlatform = facts.some((r) => r.id === "documented.persistence");
  return [
    ["CPU architecture", "aarch64 (arm64)", v("cpu.arch"), (h) => h === "aarch64"],
    ["CPUs shown by nproc", "shows 16 CPUs", v("cpu.available")?.toString() ?? null, (h) => h === "16"],
    ["cgroup version", "`/sys/fs/cgroup/cpu.max` = `400000 100000`", v("cgroup.version"), (h) => h === "v2"],
    ["CPU quota", "cgroup quota is 4 CPUs", limit(cpu, (l) => `${l.cpus} CPUs`), () => cpu.cpus === 4],
    ["Memory limit", "an 8 GiB limit", limit(mem, (l) => gib(l.bytes)), () => mem.bytes === 8 * 2 ** 30],
    ["What persists", "only `/app`, `/root` and `/data/db`", onPlatform ? "nothing in the container; only work pushed to GitHub (documented)" : null, () => false],
    ["Disk", "about 9.8 GB in total", disk && `${(disk.totalBytes / 1e9).toFixed(1)} GB in total (/)`, () => (disk.totalBytes / 1e9).toFixed(1) === "9.8"],
    ["PostgreSQL", "PostgreSQL 15 from the Debian bookworm apt repository", v("tool.postgres")?.version ?? "absent", (h) => h.split(".")[0] === "15"],
    ["/dev/kvm", "no `/dev/kvm`", v("kvm"), (h) => h === "absent"],
    ["FFmpeg", "FFmpeg 5.1.9", v("tool.ffmpeg")?.version ?? "absent", (h) => h === "5.1.9"],
  ].map(([fact, guide, here, same]) => ({ fact, line: lineOf(guide), guide, here: here ?? "not measured", same: here === null ? "not measured" : same(here) ? "yes" : "no" }));
}

async function measure(args, network) {
  const measuredAt = new Date().toISOString(), onPlatform = process.env.CLAUDE_CODE_REMOTE === "true";
  const facts = [...machine(), ...cgroups(), ...(await tools()), ...env(), ...(await probes(network)),
    ...(onPlatform ? DOCUMENTED.map(([id, fact, value, source]) => row(id, "documented", fact, value, "documented", source)) : [])];
  return { command: ["node scripts/p001/platform-facts.mjs", ...args].join(" "), node: process.version, measuredAt,
    platform: onPlatform ? "Claude Code cloud session" : "not identified", facts, part4: part4(facts) };
}

function markdown(f) {
  const gib = (b) => `${(b / 2 ** 30).toFixed(2)} GiB`;
  const show = (r) => {
    const v = r.value;
    if (r.note) return r.note;
    if (v === null) return "not measured";
    if (r.kind === "tool") return v.present ? `${v.version ?? "version unknown"} at ${v.path}${v.note ? ` (${v.note})` : ""}` : "absent";
    if (r.kind === "env") return v ? "set" : "not set";
    if (r.kind === "probe") return `${v.attempts.map((a) => a.status ?? a.error).join(", ")} (${v.answered}/3 answered, median ${v.medianSeconds ?? "n/a"} s)`;
    if (r.kind === "limit") return v.file === null ? "not measured: no readable file" : `${v.noLimit ? "no limit" : v.cpus ? `${v.cpus} CPUs` : gib(v.bytes)} (${v.file})`;
    if (r.id.startsWith("disk.")) return `${gib(v.totalBytes)} in total, ${gib(v.freeBytes)} free`;
    if (r.id === "memory.total") return gib(v);
    return String(v);
  };
  const cell = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");
  const table = (head, rows) => [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.map(cell).join(" | ")} |`)];
  return [`# Platform facts`, "", `Measured at ${f.measuredAt} by \`${f.command}\` (Node ${f.node}); platform: ${f.platform}.`, "",
    ...table(["Fact", "Value", "Label", "Source"], f.facts.map((r) => [r.fact, show(r), r.label, r.source])), "",
    "## GUIDE Part 4 next to this platform", "",
    ...table(["Fact", "GUIDE Part 4 (line)", "This platform", "Same?"], f.part4.map((p) => [p.fact, `${p.guide} (line ${p.line ?? "not found"})`, p.here, p.same])), ""].join("\n");
}

const args = process.argv.slice(2);
const FLAGS = { md: { type: "boolean" }, json: { type: "boolean" }, "no-network": { type: "boolean" }, from: { type: "string" } };
let opts = null;
try { opts = parseArgs({ args, options: FLAGS }).values; } catch { /* an unknown flag, a missing value or a stray word */ }
if (!opts || (opts.md && opts.json) || (opts.from && !opts.md)) {
  process.stderr.write(`${USAGE}\n`);
  process.exit(2);
}
if (opts.from) {
  let saved = null;
  try { saved = JSON.parse(readFileSync(opts.from, "utf8")); } catch { /* reported below */ }
  if (!saved) { process.stderr.write(`cannot read a saved run from ${opts.from}\n${USAGE}\n`); process.exit(2); }
  process.stdout.write(markdown(saved));
} else {
  const f = await measure(args, !opts["no-network"]);
  process.stdout.write(opts.md ? markdown(f) : `${JSON.stringify(f, null, 2)}\n`);
}
