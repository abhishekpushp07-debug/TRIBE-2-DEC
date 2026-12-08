// P001-A.A version 2: the platform facts script, tested against specs/P001-A.A-platform-facts/spec.md (R1 to R7).
// Failure messages never print the script's output: a failing run could hold a leaked value.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..");
const SCRIPT = join(ROOT, "scripts", "p001", "platform-facts.mjs");
const GUIDE = join(ROOT, "memory", "product", "TRIBE-BUILD-GUIDE", "GUIDE.md");
const LABELS = ["measured", "documented", "not measured"];
const NO_PROXY = Object.fromEntries(["HTTPS_PROXY", "HTTP_PROXY", "https_proxy", "http_proxy", "ALL_PROXY", "all_proxy", "NO_PROXY", "no_proxy"].map((k) => [k, undefined]));
const temp = (name) => mkdtempSync(join(tmpdir(), `facts-${name}-`));

// Runs the script (optionally under another command, such as strace). An env value of undefined removes that variable.
// A run that hangs is stopped after 60 s and fails its test.
function run(args, env = {}, { command = process.execPath, prefix = [] } = {}) {
  const e = { ...process.env, ...env };
  delete e.NODE_TEST_CONTEXT;
  for (const [k, v] of Object.entries(env)) if (v === undefined) delete e[k];
  return new Promise((resolve) => {
    const child = spawn(command, [...prefix, SCRIPT, ...args], { env: e, timeout: 60000 });
    let stdout = "", stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("close", (code) => resolve({ code, stdout, stderr }));
  });
}
async function facts(args = ["--no-network"], env = {}) {
  const r = await run(args, env);
  assert.equal(r.code, 0, `exit code ${r.code} for ${args.join(" ")}`);
  return JSON.parse(r.stdout);
}
function rowsOf(f) {
  assert.ok(Array.isArray(f.facts), "the output has no list of facts");
  return f.facts;
}
function row(f, id) {
  const r = rowsOf(f).find((x) => x.id === id);
  assert.ok(r, `no row ${id}`);
  return r;
}
// The FACTS_HOSTS test seam: one JSON file with the deadline for all probes and the hosts to probe.
function hostsFile(list, deadlineSeconds = 60) {
  const p = join(temp("hosts"), "hosts.json");
  writeFileSync(p, JSON.stringify({ deadlineSeconds, hosts: list }));
  return p;
}
// A fake /proc: mountinfo lines that mount fixture folders, the process's cgroup lines, and the limit files.
function procFixture({ mounts, cgroup, files }) {
  const d = temp("proc");
  mkdirSync(join(d, "proc", "self"), { recursive: true });
  const lines = ["25 1 8:1 / / rw,relatime - ext4 /dev/vda1 rw",
    ...mounts.map((m, i) => `${30 + i} 25 0:${40 + i} ${m.root ?? "/"} ${join(d, m.at)} rw,relatime - ${m.type} ${m.type} rw${m.opts ? `,${m.opts}` : ""}`)];
  writeFileSync(join(d, "proc", "self", "mountinfo"), `${lines.join("\n")}\n`);
  writeFileSync(join(d, "proc", "self", "cgroup"), `${cgroup.join("\n")}\n`);
  for (const m of mounts) mkdirSync(join(d, m.at), { recursive: true });
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(d, rel)), { recursive: true });
    writeFileSync(join(d, rel), `${text}\n`);
  }
  return { proc: join(d, "proc"), at: (rel) => join(d, rel) };
}
function fakeTools(tools) {
  const bin = temp("bin");
  for (const [name, body] of Object.entries(tools)) {
    writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`);
    chmodSync(join(bin, name), 0o755);
  }
  return bin;
}
const commandPath = (cmd) => { try { return execFileSync("bash", ["-c", `command -v ${cmd}`], { encoding: "utf8" }).trim() || null; } catch { return null; } };

// A local web server for the probes: /ok answers 200, /teapot 418, /flaky drops its second request, /hang never answers.
let server, base;
const hits = new Map();
before(async () => {
  server = createServer((req, res) => {
    const n = (hits.get(req.url) ?? 0) + 1;
    hits.set(req.url, n);
    if (req.url.startsWith("/ok")) return res.end("ok");
    if (req.url.startsWith("/teapot")) { res.statusCode = 418; return res.end(); }
    if (req.url.startsWith("/flaky")) return n === 2 ? req.socket.destroy() : res.end("ok");
    if (req.url.startsWith("/hang")) return undefined;
    res.statusCode = 404;
    return res.end();
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.closeAllConnections(); server.close(); });
async function closedPort() {
  const s = createServer();
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  const { port } = s.address();
  await new Promise((r) => s.close(r));
  return port;
}

test("R1 JSON by default, Markdown with --md, both from one run with --from, and the command is recorded", async () => {
  const f = await facts(["--no-network"]);
  assert.equal(f.command, "node scripts/p001/platform-facts.mjs --no-network");
  assert.equal(f.node, process.version);
  assert.match(String(f.measuredAt), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  const md = await run(["--md", "--no-network"]);
  assert.equal(md.code, 0);
  assert.match(md.stdout, /^\| Fact \| Value \| Label \| Source \|$/m);
  const saved = join(temp("saved"), "facts.json");
  const marked = { ...f, facts: rowsOf(f).map((r) => (r.id === "os.kernel" ? { ...r, value: "kernel-of-the-saved-run" } : r)) };
  writeFileSync(saved, JSON.stringify(marked));
  const a = await run(["--md", "--from", saved]);
  const b = await run(["--md", "--from", saved]);
  assert.equal(a.code, 0);
  assert.equal(a.stdout, b.stdout, "rendering the same run twice differs");
  assert.ok(a.stdout.includes("kernel-of-the-saved-run"), "the Markdown is not rendered from the saved run");
  assert.ok(a.stdout.includes(f.measuredAt) && a.stdout.includes(f.command), "the Markdown does not name its run");
});

test("R1 an unknown flag or --json with --md exits 2 with a usage line", async () => {
  for (const args of [["--bogus"], ["--json", "--md"], ["--from"], ["--from", "facts.json"], ["--md", "--from"], ["--md", "extra"]]) {
    const r = await run(args);
    assert.equal(r.code, 2, `exit code for ${args.join(" ")}`);
    assert.match(r.stderr, /^usage: node scripts\/p001\/platform-facts\.mjs /m, `no usage line for ${args.join(" ")}`);
    assert.equal(r.stdout, "", `output for ${args.join(" ")}`);
  }
});

test("R2 cgroup v1: the smallest memory limit up the tree and the CPU quota, each with its file", async () => {
  const files = {
    "cg/memory/memory.limit_in_bytes": "9223372036854771712",
    "cg/memory/a/memory.limit_in_bytes": "2147483648",
    "cg/memory/a/b/memory.limit_in_bytes": "4294967296",
    "cg/cpu,cpuacct/cpu.cfs_quota_us": "-1", "cg/cpu,cpuacct/cpu.cfs_period_us": "100000",
    "cg/cpu,cpuacct/a/cpu.cfs_quota_us": "150000", "cg/cpu,cpuacct/a/cpu.cfs_period_us": "100000",
  };
  const mounts = [{ at: "cg/memory", type: "cgroup", opts: "memory" }, { at: "cg/cpu,cpuacct", type: "cgroup", opts: "cpu,cpuacct" }];
  const cgroup = ["4:memory:/a/b", "2:cpu,cpuacct:/a", "0::/"];
  const v1 = procFixture({ mounts, cgroup, files });
  const f = await facts(["--no-network"], { FACTS_PROC: v1.proc });
  assert.equal(row(f, "cgroup.version").value, "v1");
  assert.deepEqual(row(f, "cgroup.memory").value, { bytes: 2147483648, noLimit: false, file: v1.at("cg/memory/a/memory.limit_in_bytes") });
  assert.deepEqual(row(f, "cgroup.cpu").value, { cpus: 1.5, noLimit: false, file: v1.at("cg/cpu,cpuacct/a/cpu.cfs_quota_us") });
  assert.equal(row(f, "cgroup.memory").label, "measured");
  assert.equal(row(f, "cgroup.cpu").label, "measured");
  // v1 next to a cgroup2 mount is hybrid; values of 2^62 or more mean no limit, and the process's own file is named
  const hybrid = procFixture({ mounts: [...mounts, { at: "cg/unified", type: "cgroup2" }], cgroup, files: { ...files,
    "cg/memory/memory.limit_in_bytes": "4611686018427387904", "cg/memory/a/memory.limit_in_bytes": "9223372036854771712",
    "cg/memory/a/b/memory.limit_in_bytes": "9223372036854771712", "cg/cpu,cpuacct/a/cpu.cfs_quota_us": "-1" } });
  const h = await facts(["--no-network"], { FACTS_PROC: hybrid.proc });
  assert.equal(row(h, "cgroup.version").value, "hybrid");
  assert.deepEqual(row(h, "cgroup.memory").value, { bytes: null, noLimit: true, file: hybrid.at("cg/memory/a/b/memory.limit_in_bytes") });
  assert.deepEqual(row(h, "cgroup.cpu").value, { cpus: null, noLimit: true, file: hybrid.at("cg/cpu,cpuacct/a/cpu.cfs_quota_us") });
});

test("R2 cgroup v2: memory.max and cpu.max up the tree, with max meaning no limit", async () => {
  const mounts = [{ at: "cg2", type: "cgroup2", root: "/kubepods" }];
  const cgroup = ["0::/kubepods/pod1/ctr"];
  const v2 = procFixture({ mounts, cgroup, files: {
    "cg2/memory.max": "max", "cg2/pod1/memory.max": "8589934592", "cg2/pod1/ctr/memory.max": "max",
    "cg2/cpu.max": "max 100000", "cg2/pod1/cpu.max": "max 100000", "cg2/pod1/ctr/cpu.max": "400000 100000" } });
  const f = await facts(["--no-network"], { FACTS_PROC: v2.proc });
  assert.equal(row(f, "cgroup.version").value, "v2");
  assert.deepEqual(row(f, "cgroup.memory").value, { bytes: 8589934592, noLimit: false, file: v2.at("cg2/pod1/memory.max") });
  assert.deepEqual(row(f, "cgroup.cpu").value, { cpus: 4, noLimit: false, file: v2.at("cg2/pod1/ctr/cpu.max") });
  const open = procFixture({ mounts, cgroup, files: {
    "cg2/memory.max": "max", "cg2/pod1/memory.max": "max", "cg2/pod1/ctr/memory.max": "max",
    "cg2/cpu.max": "max 100000", "cg2/pod1/cpu.max": "max 100000", "cg2/pod1/ctr/cpu.max": "max 100000" } });
  const o = await facts(["--no-network"], { FACTS_PROC: open.proc });
  assert.deepEqual(row(o, "cgroup.memory").value, { bytes: null, noLimit: true, file: open.at("cg2/pod1/ctr/memory.max") });
  assert.deepEqual(row(o, "cgroup.cpu").value, { cpus: null, noLimit: true, file: open.at("cg2/pod1/ctr/cpu.max") });
  assert.equal(row(o, "cgroup.memory").label, "measured");
});

test("R2 no cgroup files: the limits are not measured, never no limit", async () => {
  const none = procFixture({ mounts: [], cgroup: ["0::/"], files: {} });
  const empty = procFixture({ mounts: [{ at: "cg2", type: "cgroup2" }], cgroup: ["0::/"], files: {} });
  // The process's cgroup lies outside the mount's root, so that mount cannot show its files (added after the
  // code, when a planted defect survived: evidence/P001-A.A/mutations.txt). Files outside the mount must not be read.
  const outside = procFixture({ mounts: [{ at: "cg2", type: "cgroup2", root: "/kubepods" }], cgroup: ["0::/elsewhere/ctr"],
    files: { "elsewhere/ctr/memory.max": "1073741824", "elsewhere/ctr/cpu.max": "100000 100000" } });
  const cases = [["none", none.proc], ["v2", empty.proc], ["v2", outside.proc], [null, join(temp("noproc"), "proc")]];
  for (const [version, proc] of cases) {
    const f = await facts(["--no-network"], { FACTS_PROC: proc });
    assert.equal(row(f, "cgroup.version").value, version, `version for ${version}`);
    for (const id of ["cgroup.memory", "cgroup.cpu"]) {
      const r = row(f, id);
      assert.equal(r.label, "not measured", `${id} label for ${version}`);
      assert.equal(r.value.noLimit, false, `${id} must not claim no limit for ${version}`);
      assert.equal(r.value.file, null);
    }
  }
});

test("R2 machine facts match an independent read of the same machine", async () => {
  const f = await facts(["--no-network"]);
  const sh = (cmd, args) => execFileSync(cmd, args, { encoding: "utf8" }).trim();
  assert.equal(row(f, "cpu.arch").value, sh("uname", ["-m"]));
  assert.equal(row(f, "cpu.available").value, Number(sh("nproc", [])));
  assert.equal(row(f, "cpu.logical").value, Number(sh("getconf", ["_NPROCESSORS_ONLN"])));
  assert.equal(row(f, "os.kernel").value, sh("uname", ["-r"]));
  assert.equal(row(f, "os.name").value, readFileSync("/etc/os-release", "utf8").match(/^PRETTY_NAME="?([^"\n]*)"?$/m)[1]);
  assert.equal(row(f, "memory.total").value, Number(readFileSync("/proc/meminfo", "utf8").match(/^MemTotal:\s+(\d+) kB$/m)[1]) * 1024);
  assert.equal(row(f, "kvm").value, existsSync("/dev/kvm") ? "present" : "absent");
  for (const path of ["/", "/home/user", "/tmp"]) {
    const size = Number(sh("df", ["-B1", "--output=size", path]).split("\n")[1]);
    assert.equal(row(f, `disk.${path}`).value.totalBytes, size, `disk ${path}`);
  }
  const mem = row(f, "cgroup.memory");
  if (mem.label === "measured" && !mem.value.noLimit) {
    assert.equal(Number(readFileSync(mem.value.file, "utf8")), mem.value.bytes, "the named file holds another number");
  }
});

test("R3 a tool that fails or prints no version has a null version and never shows its output", async () => {
  const bin = fakeTools({
    ffmpeg: 'echo "RAW-OUTPUT-CANARY-1 $*"; exit 3',
    git: 'echo "RAW-OUTPUT-CANARY-2 no version here"',
    java: 'echo "RAW-OUTPUT-CANARY-3"',
    gradle: 'echo "RAW-OUTPUT-CANARY-4"',
    npm: 'echo "RAW-OUTPUT-CANARY-5"',
  });
  const env = { PATH: `${bin}:${process.env.PATH}` };
  const f = await facts(["--no-network"], env);
  for (const id of ["ffmpeg", "git", "java", "gradle", "npm"]) {
    const t = row(f, `tool.${id}`).value;
    assert.equal(t.present, true, `${id} present`);
    assert.equal(t.path, join(bin, id), `${id} path`);
    assert.equal(t.version, null, `${id} version`);
  }
  assert.equal(row(f, "tool.ffmpeg").value.runs, false);
  assert.equal(row(f, "tool.ffmpeg").value.note, "exit code 3");
  assert.equal(row(f, "tool.git").value.note, "no version in its output");
  const md = await run(["--md", "--no-network"], env);
  for (const out of [JSON.stringify(f), md.stdout, md.stderr]) assert.ok(!out.includes("RAW-OUTPUT-CANARY"), "raw tool output is shown");
});

test("R3 every required tool is reported, and a present tool has a real path", async () => {
  const commands = { node: "node", npm: "npm", yarn: "yarn", pnpm: "pnpm", java: "java", javac: "javac", gradle: "gradle", maven: "mvn",
    kotlinc: "kotlinc", psql: "psql", ffmpeg: "ffmpeg", python3: "python3", curl: "curl", docker: "docker", git: "git", gh: "gh" };
  const required = [...Object.keys(commands), "node24", "android-cmdline-tools", "android-platform-tools", "postgres", "docker-daemon", "chromium"];
  const f = await facts(["--no-network"]);
  const tools = rowsOf(f).filter((r) => r.kind === "tool");
  assert.deepEqual(tools.map((r) => r.id).sort(), required.map((n) => `tool.${n}`).sort());
  for (const r of tools) {
    const t = r.value;
    assert.equal(typeof t.present, "boolean", r.id);
    if (t.present) assert.ok(typeof t.path === "string" && t.path.startsWith("/") && existsSync(t.path), `${r.id} path`);
    else assert.deepEqual([t.path, t.version], [null, null], r.id);
    if (t.version !== null) assert.match(t.version, /^\d+(\.\d+)+/, `${r.id} version`);
  }
  for (const [name, cmd] of Object.entries(commands)) {
    const found = commandPath(cmd);
    assert.equal(row(f, `tool.${name}`).value.present, Boolean(found), `${name} presence`);
    if (found) assert.equal(row(f, `tool.${name}`).value.path, found, `${name} path`);
  }
  assert.equal(row(f, "tool.node").value.version, execFileSync("node", ["--version"], { encoding: "utf8" }).trim().replace(/^v/, ""));
  assert.equal(row(f, "tool.git").value.version, execFileSync("git", ["--version"], { encoding: "utf8" }).match(/git version (\S+)/)[1]);
  if (commandPath("java")) {
    const out = execFileSync("bash", ["-c", "java -XX:-UsePerfData -version 2>&1 | grep -v '^Picked up' | head -n 1"], { encoding: "utf8" });
    assert.equal(row(f, "tool.java").value.version, out.match(/version "([^"]+)"/)[1]);
  }
});

test("R4 probes record three statuses, answered attempts, a median time, fixed curl error names and a deadline", async () => {
  const refused = await closedPort();
  const hosts = hostsFile([
    { name: "ok", url: `${base}/ok?t=r4`, purpose: "answers 200" },
    { name: "teapot", url: `${base}/teapot?t=r4`, purpose: "answers 418" },
    { name: "flaky", url: `${base}/flaky?t=r4`, purpose: "drops the second request" },
    { name: "refused", url: `http://127.0.0.1:${refused}/`, purpose: "nothing listens" },
    { name: "tls", url: `https://127.0.0.1:${refused}/`, purpose: "nothing listens" },
    { name: "nxdomain", url: "http://host.invalid/", purpose: "no such host" },
    { name: "hang", url: `${base}/hang?t=r4`, purpose: "never answers" },
  ], 3);
  const t0 = Date.now();
  const r = await run([], { ...NO_PROXY, FACTS_HOSTS: hosts });
  const took = (Date.now() - t0) / 1000;
  assert.equal(r.code, 0);
  const f = JSON.parse(r.stdout);
  const probe = (name) => row(f, `probe.${name}`).value;
  const field = (name, key) => probe(name).attempts.map((a) => a[key]);
  assert.deepEqual(field("ok", "status"), [200, 200, 200]);
  assert.deepEqual(field("teapot", "status"), [418, 418, 418]);
  assert.equal(probe("teapot").answered, 3);
  const okSeconds = field("ok", "seconds").sort((x, y) => x - y);
  assert.equal(probe("ok").medianSeconds, okSeconds[1]);
  assert.deepEqual(field("flaky", "status"), [200, null, 200]);
  assert.deepEqual(field("flaky", "error"), [null, "curl 52: empty reply", null]);
  assert.equal(probe("flaky").answered, 2);
  const [s1, , s3] = field("flaky", "seconds");
  assert.equal(probe("flaky").medianSeconds, (s1 + s3) / 2);
  assert.deepEqual(field("refused", "error"), Array(3).fill("curl 7: could not connect"));
  assert.deepEqual([probe("refused").answered, probe("refused").medianSeconds], [0, null]);
  assert.deepEqual(field("nxdomain", "error"), Array(3).fill("curl 6: could not resolve host"));
  assert.deepEqual(field("hang", "error"), ["curl 28: timed out", "not run: deadline", "not run: deadline"]);
  assert.ok(took < 10, `the deadline of 3 s did not hold (${took} s)`);
  assert.equal(row(f, "probe.ok").label, "measured");
  const saved = join(temp("probes"), "facts.json");
  writeFileSync(saved, r.stdout);
  const md = (await run(["--md", "--from", saved])).stdout;
  assert.match(md, /^\| HTTP ok: answers 200 \|/m);
  assert.match(md, /^\| HTTPS tls: nothing listens \|/m);
});

test("R4 a missing curl marks every probe as not run", async () => {
  const f = await facts([], { ...NO_PROXY, PATH: temp("nocurl"), FACTS_HOSTS: hostsFile([{ name: "ok", url: `${base}/ok?t=nocurl`, purpose: "answers 200" }]) });
  const probes = rowsOf(f).filter((r) => r.kind === "probe");
  assert.equal(probes.length, 1);
  for (const p of probes) {
    assert.equal(p.label, "not measured");
    assert.equal(p.note, "not run: curl not found");
    assert.deepEqual(p.value.attempts, []);
  }
  assert.equal(row(f, "tool.curl").value.present, false);
  assert.equal(hits.get("/ok?t=nocurl"), undefined, "a request was sent without curl");
  const off = await facts(["--no-network"]);
  const offProbes = rowsOf(off).filter((r) => r.kind === "probe");
  assert.ok(offProbes.length >= 15, "the default host list is too short");
  for (const p of offProbes) assert.deepEqual([p.label, p.note], ["not measured", "not run: --no-network"], p.id);
});

test("R5 canary values in the environment never appear in the output, even when tools and the proxy fail", async () => {
  const proxy = "http://canaryuser:CANARY6@canary-proxy.invalid:3128";
  const env = { _JAVA_OPTIONS: "-Dc=CANARY1", JDK_JAVA_OPTIONS: "-Dc=CANARY2", JAVA_TOOL_OPTIONS: "-Dc=CANARY3", JAVA_HOME: "/nonexistent/CANARY4",
    DATABASE_URL: "postgres://u:CANARY5@db-canary.invalid/x", GITHUB_TOKEN: "CANARY7",
    HTTPS_PROXY: proxy, https_proxy: proxy, HTTP_PROXY: proxy, http_proxy: proxy, ALL_PROXY: proxy, NO_PROXY: undefined, no_proxy: undefined,
    PATH: `${fakeTools({ gh: "env; exit 1" })}:${process.env.PATH}`,
    FACTS_HOSTS: hostsFile([{ name: "via-proxy", url: "https://example.invalid/", purpose: "through the canary proxy" }]) };
  for (const args of [[], ["--md"]]) {
    const r = await run(args, env);
    assert.equal(r.code, 0, `exit code for ${args.join(" ") || "JSON"}`);
    for (const needle of ["CANARY", "canary-proxy", "canaryuser", "db-canary"]) {
      assert.ok(!r.stdout.includes(needle) && !r.stderr.includes(needle), `${args.join(" ") || "JSON"} output contains ${needle}`);
    }
    if (!args.length) {
      const f = JSON.parse(r.stdout);
      assert.equal(row(f, "env.DATABASE_URL").value, true);
      assert.deepEqual(row(f, "probe.via-proxy").value.attempts.map((a) => a.error), Array(3).fill("curl 5: could not resolve proxy"));
    }
  }
});

test("R6 a full run writes nothing: no file is created or changed, and empty home and temp folders stay empty", async () => {
  assert.ok(commandPath("strace"), "strace is needed for this test");
  const d = temp("r6");
  const names = ["HOME", "TMPDIR", "XDG_CONFIG_HOME", "XDG_CACHE_HOME", "XDG_DATA_HOME", "GRADLE_USER_HOME", "ANDROID_USER_HOME"];
  const dirs = Object.fromEntries(names.map((n) => [n, join(d, n.toLowerCase())]));
  for (const p of Object.values(dirs)) mkdirSync(p);
  const trace = join(d, "trace.txt");
  const calls = "open,openat,openat2,creat,mkdir,mkdirat,rename,renameat,renameat2,unlink,unlinkat,link,linkat,symlink,symlinkat,truncate";
  const r = await run([], { ...dirs, ...NO_PROXY, FACTS_HOSTS: hostsFile([{ name: "ok", url: `${base}/ok?t=r6`, purpose: "answers 200" }]) },
    { command: "strace", prefix: ["-f", "-qq", "-o", trace, "-e", `trace=${calls}`, process.execPath] });
  assert.equal(r.code, 0, `exit code ${r.code}`);
  const writes = readFileSync(trace, "utf8").split("\n")
    .filter((l) => (/^\d+\s+open(at2?)?\(/.test(l) ? /O_WRONLY|O_RDWR|O_CREAT/.test(l) : /^\d+\s+[a-z0-9]+\(/.test(l)) && !/ = -1 /.test(l))
    .flatMap((l) => [...l.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]))
    .filter((p) => p !== "/dev/null" && p !== "/dev/tty");
  assert.deepEqual([...new Set(writes)], [], "files were written");
  for (const [n, p] of Object.entries(dirs)) assert.deepEqual(readdirSync(p, { recursive: true }), [], `${n} (${basename(p)}) is not empty`);
});

test("R7 every row is labelled measured, documented or not measured, and documented facts need their platform", async () => {
  const on = await facts(["--no-network"], { CLAUDE_CODE_REMOTE: "true" });
  const off = await facts(["--no-network"], { CLAUDE_CODE_REMOTE: undefined });
  for (const f of [on, off]) {
    for (const r of rowsOf(f)) {
      assert.ok(LABELS.includes(r.label), `${r.id} label ${r.label}`);
      assert.ok(typeof r.source === "string" && r.source.length > 0, `${r.id} has no source`);
    }
  }
  const documented = rowsOf(on).filter((r) => r.label === "documented");
  assert.deepEqual(documented.map((r) => r.id).sort(), ["documented.network", "documented.persistence"]);
  for (const r of documented) assert.match(r.source, /read 2026-12-08/, r.id);
  assert.deepEqual(rowsOf(off).filter((r) => r.label === "documented"), []);
  assert.equal(on.platform, "Claude Code cloud session");
  assert.equal(off.platform, "not identified");
  const md = await run(["--md", "--no-network"], { CLAUDE_CODE_REMOTE: "true" });
  const lines = md.stdout.split("\n");
  const start = lines.indexOf("| Fact | Value | Label | Source |");
  assert.ok(start >= 0, "no facts table");
  const body = lines.slice(start + 2, lines.indexOf("", start));
  assert.equal(body.length, rowsOf(on).length, "the table does not have one row per fact");
  for (const l of body) assert.ok(LABELS.includes(l.split(" | ")[2]), `bad label cell in: ${l.slice(0, 40)}`);
});

test("R7 the Part 4 table lists every GUIDE Part 4 fact with its line, this platform's value and whether they match", async () => {
  const PART4 = ["CPU architecture", "CPUs shown by nproc", "cgroup version", "CPU quota", "Memory limit", "What persists", "Disk", "PostgreSQL", "/dev/kvm", "FFmpeg"];
  const f = await facts(["--no-network"], { CLAUDE_CODE_REMOTE: "true" });
  assert.deepEqual((f.part4 ?? []).map((p) => p.fact), PART4);
  const guide = readFileSync(GUIDE, "utf8").split("\n");
  const first = guide.findIndex((l) => l.startsWith("# Part 4")) + 1;
  const last = guide.findIndex((l) => l.startsWith("# Part 5")) + 1;
  for (const p of f.part4) {
    assert.ok(p.line > first && p.line < last, `${p.fact}: line ${p.line} is outside Part 4`);
    assert.ok(p.guide.length > 3 && guide[p.line - 1].includes(p.guide), `${p.fact}: line ${p.line} does not say "${p.guide}"`);
    assert.ok(["yes", "no", "not measured"].includes(p.same), `${p.fact}: same is ${p.same}`);
  }
  const by = Object.fromEntries(f.part4.map((p) => [p.fact, p]));
  const yes = (b) => (b ? "yes" : "no");
  const arch = row(f, "cpu.arch").value;
  assert.deepEqual([by["CPU architecture"].here, by["CPU architecture"].same], [arch, yes(arch === "aarch64")]);
  const nproc = row(f, "cpu.available").value;
  assert.deepEqual([by["CPUs shown by nproc"].here, by["CPUs shown by nproc"].same], [String(nproc), yes(nproc === 16)]);
  const version = row(f, "cgroup.version").value;
  assert.deepEqual([by["cgroup version"].here, by["cgroup version"].same], [version, yes(version === "v2")]);
  const kvm = row(f, "kvm").value;
  assert.deepEqual([by["/dev/kvm"].here, by["/dev/kvm"].same], [kvm, yes(kvm === "absent")]);
  const ffmpeg = row(f, "tool.ffmpeg").value.version;
  assert.deepEqual([by.FFmpeg.here, by.FFmpeg.same], [ffmpeg ?? "absent", yes(ffmpeg === "5.1.9")]);
  const pg = row(f, "tool.postgres").value.version;
  assert.deepEqual([by.PostgreSQL.here, by.PostgreSQL.same], [pg ?? "absent", yes(pg?.split(".")[0] === "15")]);
  const mem = row(f, "cgroup.memory").value;
  if (mem.bytes !== null) assert.deepEqual([by["Memory limit"].here, by["Memory limit"].same], [`${(mem.bytes / 2 ** 30).toFixed(2)} GiB`, yes(mem.bytes === 8 * 2 ** 30)]);
  assert.equal(by["What persists"].same, "no");
  const off = await facts(["--no-network"], { CLAUDE_CODE_REMOTE: undefined });
  assert.equal(off.part4.find((p) => p.fact === "What persists").same, "not measured");
  const saved = join(temp("part4"), "facts.json");
  writeFileSync(saved, JSON.stringify(f));
  const md = (await run(["--md", "--from", saved])).stdout.split("\n");
  const at = md.indexOf("| Fact | GUIDE Part 4 (line) | This platform | Same? |");
  assert.ok(at >= 0, "no Part 4 table");
  assert.deepEqual(md.slice(at + 2, at + 2 + PART4.length).map((l) => l.split(" | ")[0].slice(2)), PART4);
});
