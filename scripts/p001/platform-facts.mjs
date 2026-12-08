#!/usr/bin/env node
// P001-A.A: measure the build platform's facts (read-only; installs nothing; never prints an env value or a secret).
// Usage: node scripts/p001/platform-facts.mjs [--json | --md] [--no-network]
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statfsSync } from "node:fs";
import os from "node:os";

const argv = new Set(process.argv.slice(2));
const NETWORK = !argv.has("--no-network");
const FORMAT = argv.has("--md") ? "md" : "json";

// Run a command without a shell; return trimmed stdout+stderr, or null when it cannot run.
function sh(cmd, args = [], timeout = 20000) {
  const r = spawnSync(cmd, args, { encoding: "utf8", timeout, env: process.env });
  if (r.error) return null;
  return `${r.stdout ?? ""}${r.stderr ?? ""}`.trim();
}
const which = (cmd) => sh("bash", ["-c", `command -v ${cmd} || true`]) || null;
const readText = (p) => (existsSync(p) ? readFileSync(p, "utf8").trim() : null);
// Drop JVM noise that would otherwise print the proxy settings held in JAVA_TOOL_OPTIONS.
const clean = (s) => (s ?? "").split("\n").filter((l) => !l.startsWith("Picked up JAVA_TOOL_OPTIONS")).join("\n").trim();
const firstMatch = (s, re) => { const m = clean(s).match(re); return m ? m[1] ?? m[0] : null; };

function tool(name, path, versionArgs, re) {
  if (!path || !existsSync(path)) return { present: false, version: null, path: null };
  const out = sh(path, versionArgs);
  return { present: true, version: firstMatch(out, re) ?? clean(out).split("\n")[0] ?? "", path };
}

function cpuFacts() {
  const max = readText("/sys/fs/cgroup/cpu.max");
  let quotaCpus = null;
  if (max) { const [q, p] = max.split(/\s+/); if (q !== "max") quotaCpus = Number(q) / Number(p); }
  return { arch: os.arch(), uname: sh("uname", ["-m"]), logical: os.cpus().length, nproc: Number(sh("nproc")) || null,
    model: os.cpus()[0]?.model ?? null, quota: max, quotaCpus };
}

function memoryFacts() {
  const max = readText("/sys/fs/cgroup/memory.max");
  return { limitBytes: max && max !== "max" ? Number(max) : null, limitRaw: max, totalBytes: os.totalmem(), freeBytes: os.freemem() };
}

function diskFacts() {
  return ["/", "/home/user", "/tmp"].map((path) => {
    try { const s = statfsSync(path); return { path, totalBytes: s.blocks * s.bsize, freeBytes: s.bavail * s.bsize }; }
    catch { return { path, totalBytes: null, freeBytes: null }; }
  });
}

function osFacts() {
  const rel = readText("/etc/os-release") ?? "";
  const pretty = (rel.match(/^PRETTY_NAME="?([^"\n]+)"?/m) ?? [])[1] ?? "unknown";
  return { prettyName: pretty, kernel: os.release(), platform: os.platform(), uptimeSeconds: Math.round(os.uptime()) };
}

function pgServer() {
  const found = sh("bash", ["-c", "ls -d /usr/lib/postgresql/*/bin/postgres 2>/dev/null | sort -V | tail -n 1"]) || null;
  return tool("postgres", found, ["--version"], /(\d+\.\d+)/);
}

function chromium() {
  const p = sh("bash", ["-c", "ls -d /opt/pw-browsers/chromium*/chrome-linux*/chrome 2>/dev/null | head -n 1"]) || null;
  return tool("chromium", p, ["--version"], /(\d+\.\d+\.\d+\.\d+)/);
}

function dockerDaemon() {
  const cli = which("docker");
  if (!cli) return { present: false, version: null, path: null };
  const out = sh(cli, ["version", "--format", "{{.Server.Version}}"], 15000);
  const ok = out && /^\d+\.\d+/.test(out.trim());
  return { present: Boolean(ok), version: ok ? out.trim() : null, path: cli, note: ok ? null : "daemon not reachable" };
}

function toolFacts() {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || null;
  const sdkBin = (rel) => (sdk && existsSync(`${sdk}/${rel}`) ? `${sdk}/${rel}` : which(rel.split("/").pop()));
  return {
    node: tool("node", process.execPath && which("node"), ["--version"], /v(\d+\.\d+\.\d+)/),
    node24: tool("node24", "/opt/node24/bin/node", ["--version"], /v(\d+\.\d+\.\d+)/),
    npm: tool("npm", which("npm"), ["--version"], /(\d+\.\d+\.\d+)/),
    yarn: tool("yarn", which("yarn"), ["--version"], /(\d+\.\d+\.\d+)/),
    pnpm: tool("pnpm", which("pnpm"), ["--version"], /(\d+\.\d+\.\d+)/),
    java: tool("java", which("java"), ["-version"], /version "([^"]+)"/),
    javac: tool("javac", which("javac"), ["-version"], /javac (\S+)/),
    gradle: tool("gradle", which("gradle"), ["--version", "--offline"], /Gradle (\d+\.\d+(?:\.\d+)?)/),
    maven: tool("maven", which("mvn"), ["-v"], /Apache Maven (\d+\.\d+\.\d+)/),
    kotlinc: tool("kotlinc", which("kotlinc"), ["-version"], /kotlinc-jvm (\S+)/),
    sdkmanager: tool("sdkmanager", sdkBin("cmdline-tools/latest/bin/sdkmanager"), ["--version"], /(\d+\.\d+)/),
    adb: tool("adb", sdkBin("platform-tools/adb"), ["version"], /Android Debug Bridge version (\S+)/),
    psql: tool("psql", which("psql"), ["--version"], /(\d+\.\d+)/),
    postgres: pgServer(),
    ffmpeg: tool("ffmpeg", which("ffmpeg"), ["-version"], /ffmpeg version (\S+)/),
    python3: tool("python3", which("python3"), ["--version"], /Python (\S+)/),
    docker: tool("docker", which("docker"), ["--version"], /Docker version ([^,]+)/),
    dockerDaemon: dockerDaemon(),
    chromium: chromium(),
    git: tool("git", which("git"), ["--version"], /git version (\S+)/),
    gh: tool("gh", which("gh"), ["--version"], /gh version (\S+)/),
  };
}

// Names only: the value of a variable is never read into the output.
function envFacts() {
  const names = ["ANDROID_HOME", "ANDROID_SDK_ROOT", "JAVA_HOME", "GRADLE_USER_HOME", "HTTPS_PROXY", "DATABASE_URL", "CI"];
  return Object.fromEntries(names.map((n) => [n, Boolean(process.env[n])]));
}

const HOSTS = [
  ["registry.npmjs.org", "https://registry.npmjs.org/-/ping", "npm packages"],
  ["repo.maven.apache.org", "https://repo.maven.apache.org/maven2/org/jetbrains/kotlin/kotlin-stdlib/maven-metadata.xml", "Maven Central"],
  ["maven-central.storage-download.googleapis.com", "https://maven-central.storage-download.googleapis.com/maven2/org/jetbrains/kotlin/kotlin-stdlib/maven-metadata.xml", "Google's mirror of Maven Central"],
  ["maven.google.com", "https://maven.google.com/web/index.html", "Google Maven (AndroidX, AGP)"],
  ["dl.google.com", "https://dl.google.com/android/repository/repository2-1.xml", "Android SDK repository"],
  ["services.gradle.org", "https://services.gradle.org/distributions/", "Gradle wrapper distributions"],
  ["plugins.gradle.org", "https://plugins.gradle.org/m2/", "Gradle plugin portal"],
  ["github.com", "https://github.com/abhishekpushp07-debug/tribe-2-dec", "GitHub, this session's repository"],
  ["github.com/third-party", "https://github.com/JetBrains/kotlin", "GitHub, a repository not attached to this session"],
  ["api.github.com", "https://api.github.com/", "GitHub API"],
  ["registry-1.docker.io", "https://registry-1.docker.io/v2/", "Docker Hub (401 means reachable)"],
  ["archive.ubuntu.com", "http://archive.ubuntu.com/ubuntu/dists/noble/Release", "Ubuntu packages (apt uses http)"],
  ["pypi.org", "https://pypi.org/simple/", "PyPI"],
];
const ATTEMPTS = 3; // some hosts rate-limit intermittently, so one probe is not enough to call a host healthy

function networkFacts() {
  return HOSTS.map(([host, url, purpose]) => {
    if (!NETWORK) return { host, url, purpose, skipped: true, status: null, statuses: [], seconds: null };
    const statuses = [], times = [];
    let error = null;
    for (let i = 0; i < ATTEMPTS; i++) {
      const out = sh("curl", ["-sS", "-o", "/dev/null", "--max-time", "20", "-w", "%{http_code} %{time_total}", url], 30000) ?? "";
      const m = out.match(/(\d{3}) ([\d.]+)\s*$/);
      if (m) { statuses.push(Number(m[1])); times.push(Number(m[2])); } else { statuses.push(null); error = out.split("\n")[0].slice(0, 160); }
    }
    const sorted = [...times].sort((a, b) => a - b);
    return { host, url, purpose, skipped: false, status: statuses[0], statuses,
      seconds: sorted.length ? sorted[Math.floor(sorted.length / 2)] : null, error };
  });
}

const facts = {
  measuredAt: new Date().toISOString(),
  cpu: cpuFacts(), memory: memoryFacts(), disk: diskFacts(), os: osFacts(),
  kvm: existsSync("/dev/kvm"), tools: toolFacts(), env: envFacts(), network: networkFacts(),
  documented: {
    persistence: "The container is ephemeral; only work pushed to GitHub survives the session (Claude Code cloud documentation).",
    networkPolicy: "Environment network access: unrestricted (environment settings, read 2026-12-08).",
  },
};

if (FORMAT === "json") {
  process.stdout.write(`${JSON.stringify(facts, null, 2)}\n`);
} else {
  const gib = (b) => (b == null ? "n/a" : `${(b / 1024 ** 3).toFixed(2)} GiB`);
  const rows = [
    ["Measured at", facts.measuredAt, "measured"],
    ["CPU architecture", `${facts.cpu.arch} (uname ${facts.cpu.uname})`, "measured"],
    ["Logical CPUs", `${facts.cpu.logical} (nproc ${facts.cpu.nproc}); ${facts.cpu.model}`, "measured"],
    ["cgroup CPU quota", `${facts.cpu.quota ?? "no cpu.max"} => ${facts.cpu.quotaCpus ?? "no limit"} CPUs`, "measured"],
    ["Memory limit (cgroup)", facts.memory.limitRaw === "max" ? "no limit (max)" : gib(facts.memory.limitBytes), "measured"],
    ["Memory total / free", `${gib(facts.memory.totalBytes)} / ${gib(facts.memory.freeBytes)}`, "measured"],
    ...facts.disk.map((d) => [`Disk ${d.path} (total / free)`, `${gib(d.totalBytes)} / ${gib(d.freeBytes)}`, "measured"]),
    ["OS", facts.os.prettyName, "measured"],
    ["Kernel", facts.os.kernel, "measured"],
    ["/dev/kvm (Android emulator acceleration)", facts.kvm ? "present" : "absent", "measured"],
    ...Object.entries(facts.tools).map(([k, t]) => [`Tool ${k}`, t.present ? `${t.version} at ${t.path}` : `absent${t.note ? ` (${t.note})` : ""}`, "measured"]),
    ...Object.entries(facts.env).map(([k, v]) => [`Env ${k} set`, v ? "yes" : "no", "measured"]),
    ...facts.network.map((n) => [`HTTPS ${n.host} (${n.purpose})`, n.skipped ? "not probed" : `${n.statuses.map((x) => x ?? "error").join(", ")} (median ${n.seconds ?? "?"} s)${n.error ? `: ${n.error}` : ""}`, n.skipped ? "skipped" : "measured"]),
    ["Persistence", facts.documented.persistence, "documented"],
    ["Network policy", facts.documented.networkPolicy, "documented"],
  ];
  const esc = (s) => String(s).replace(/\|/g, "\\|");
  process.stdout.write(["| Fact | Value | Label |", "|---|---|---|", ...rows.map(([a, b, c]) => `| ${esc(a)} | ${esc(b)} | ${c} |`)].join("\n") + "\n");
}
