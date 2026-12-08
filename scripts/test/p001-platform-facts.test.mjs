// @ts-check
// P001-A.A version 3: the platform facts script, tested against specs/P001-A.A-platform-facts/spec.md (R1 to R7).
// Failure messages never print the script's output: a failing run could hold a leaked value.
// Parsed script output carries the script's own JSDoc types; the helpers below assert each row's kind before using its value.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..");
const SCRIPT = join(ROOT, "scripts", "p001", "platform-facts.mjs");
const GUIDE = join(ROOT, "memory", "product", "TRIBE-BUILD-GUIDE", "GUIDE.md");
const LABELS = ["measured", "documented", "not measured"];
const NO_PROXY = Object.fromEntries(["HTTPS_PROXY", "HTTP_PROXY", "https_proxy", "http_proxy", "ALL_PROXY", "all_proxy", "NO_PROXY", "no_proxy"].map((k) => [k, undefined]));
const DOCKER_SOCKET = "/var/run/docker.sock";
const SEMVER = String.raw`(\d+(?:\.\d+)+)`;
// One temporary root for every fixture of this file, removed when its tests end.
const TMP = realpathSync(mkdtempSync(join(tmpdir(), "facts-")));
/** @param {string} name */
const temp = (name) => mkdtempSync(join(TMP, `${name}-`));

/** @typedef {Record<string, string | undefined>} Env */
/** @typedef {import("../p001/platform-facts.mjs").Run} Run */
/** @typedef {import("../p001/platform-facts.mjs").Row} Row */
/** @typedef {import("../p001/platform-facts.mjs").Limit} Limit */
/** @typedef {import("../p001/platform-facts.mjs").Tool} Tool */
/** @typedef {import("../p001/platform-facts.mjs").Probe} Probe */
/** @typedef {import("../p001/platform-facts.mjs").Part4} Part4 */
/**
 * Runs the script (optionally under another command, such as strace). An env value of undefined removes that variable.
 * A run that hangs is stopped after 60 s and fails its test.
 * @param {string[]} args
 * @param {Env} [env]
 * @param {{ command?: string, prefix?: string[] }} [how]
 * @returns {Promise<{ code: number | null, stdout: string, stderr: string }>}
 */
function run(args, env = {}, { command = process.execPath, prefix = [] } = {}) {
  /** @type {Env} */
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
/** @param {string} stdout @returns {Run} */
const parse = (stdout) => JSON.parse(stdout);
/** @param {string[]} [args] @param {Env} [env] */
async function facts(args = ["--no-network"], env = {}) {
  const r = await run(args, env);
  assert.equal(r.code, 0, `exit code ${r.code} for ${args.join(" ")}`);
  return parse(r.stdout);
}
/** @param {Run} f @returns {Row[]} */
function rowsOf(f) {
  assert.ok(Array.isArray(f.facts), "the output has no list of facts");
  return f.facts;
}
/** @param {Run} f @param {string} id @returns {Row} */
function row(f, id) {
  const r = rowsOf(f).find((x) => x.id === id);
  assert.ok(r, `no row ${id}`);
  return r;
}
/** @param {Run} f @param {string} name @returns {Tool} */
function tool(f, name) {
  const r = row(f, `tool.${name}`);
  assert.ok(r.kind === "tool", `tool.${name} is not a tool row`);
  return r.value;
}
/** @param {Run} f @param {string} id @returns {Limit} */
function limitOf(f, id) {
  const r = row(f, id);
  assert.ok(r.kind === "limit", `${id} is not a limit row`);
  return r.value;
}
/** @param {Run} f @param {string} id */
function plainOf(f, id) {
  const r = row(f, id);
  assert.ok(r.kind === "plain", `${id} is not a plain row`);
  return r.value;
}
/** @param {Run} f @param {string} path */
function diskOf(f, path) {
  const r = row(f, `disk.${path}`);
  assert.ok(r.kind === "disk", `disk.${path} is not a disk row`);
  return r.value;
}
/** The probe of a host whose attempts ran. @param {Run} f @param {string} name @returns {Extract<Probe, { kind: "ran" }>} */
function ran(f, name) {
  const r = row(f, `probe.${name}`);
  assert.ok(r.kind === "probe" && r.value.kind === "ran", `probe.${name} did not run`);
  return r.value;
}
/**
 * The FACTS_HOSTS test seam: one JSON file with the deadline for all probes and the hosts to probe.
 * @param {{ name: string, url: string, purpose: string }[]} list
 */
function hostsFile(list, deadlineSeconds = 60) {
  const p = join(temp("hosts"), "hosts.json");
  writeFileSync(p, JSON.stringify({ deadlineSeconds, hosts: list }));
  return p;
}
/**
 * A fake /proc: mountinfo lines that mount fixture folders, the process's cgroup lines, its status, and the limit files.
 * `slash` writes the mount point with a trailing slash; `junk` adds malformed mountinfo lines. As the kernel does,
 * mountinfo writes a space in a path as the octal escape \040.
 * @param {{ mounts: { at: string, type: string, root?: string, opts?: string, slash?: boolean }[], cgroup: string[],
 *   files: Record<string, string>, status?: string, junk?: string[] }} fixture
 */
function procFixture({ mounts, cgroup, files, status, junk = [] }) {
  const d = temp("proc");
  mkdirSync(join(d, "proc", "self"), { recursive: true });
  /** @param {string} path */
  const escaped = (path) => path.replace(/ /g, "\\040");
  const lines = ["25 1 8:1 / / rw,relatime - ext4 /dev/vda1 rw", ...junk, ...mounts.map((m, i) =>
    `${30 + i} 25 0:${40 + i} ${escaped(m.root ?? "/")} ${escaped(join(d, m.at))}${m.slash ? "/" : ""} rw,relatime - ${m.type} ${m.type} rw${m.opts ? `,${m.opts}` : ""}`)];
  writeFileSync(join(d, "proc", "self", "mountinfo"), `${lines.join("\n")}\n`);
  writeFileSync(join(d, "proc", "self", "cgroup"), `${cgroup.join("\n")}\n`);
  if (status !== undefined) writeFileSync(join(d, "proc", "self", "status"), status);
  for (const m of mounts) mkdirSync(join(d, m.at), { recursive: true });
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(d, rel)), { recursive: true });
    writeFileSync(join(d, rel), `${text}\n`);
  }
  return { proc: join(d, "proc"), dir: d };
}
/** @param {Record<string, string>} tools a shell script body per command name */
function fakeTools(tools) {
  const bin = temp("bin");
  for (const [name, body] of Object.entries(tools)) {
    writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`);
    chmodSync(join(bin, name), 0o755);
  }
  return bin;
}
/** @param {string} cmd */
const commandPath = (cmd) => { try { return execFileSync("bash", ["-c", `command -v ${cmd}`], { encoding: "utf8" }).trim() || null; } catch { return null; } };
/**
 * A version read independently of the script: run the tool (standard error dropped) and match its standard output.
 * @param {string} path @param {string[]} args @param {RegExp} re
 */
function ranVersion(path, args, re) {
  try { return execFileSync(path, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).match(re)?.[1] ?? null; } catch { return null; }
}
/** The install folder of `path` that holds `name`, walking up from the real path. @param {string} path @param {string} name */
function installRoot(path, name) {
  for (let d = dirname(realpathSync(path)); d !== dirname(d); d = dirname(d)) if (existsSync(join(d, name))) return d;
  return null;
}
/** A version read from a file of the tool's install. @param {string | null | undefined} path @param {string} file @param {RegExp} re */
function fileVersion(path, file, re) {
  const at = path && installRoot(path, file);
  return at ? readFileSync(join(at, file), "utf8").match(re)?.[1] ?? null : null;
}
/** A version read from the jar names in the lib folder of the tool's install. @param {string | null | undefined} path @param {RegExp} re */
function jarVersion(path, re) {
  const at = path && installRoot(path, "lib");
  return at ? readdirSync(join(at, "lib")).join("\n").match(re)?.[1] ?? null : null;
}
/** The version in the tool's own package.json, found by walking up from its real path. @param {string | null | undefined} path @param {string} name */
function packageVersion(path, name) {
  for (let d = path ? dirname(realpathSync(path)) : "/"; d !== dirname(d); d = dirname(d)) {
    const p = join(d, "package.json");
    if (existsSync(p) && JSON.parse(readFileSync(p, "utf8")).name === name) return JSON.parse(readFileSync(p, "utf8")).version;
  }
  return null;
}
/** The newest `<dir>/<name>/<rel>` that exists, among names matching `re`. @param {string} dir @param {RegExp} re @param {string} rel */
function newest(dir, re, rel) {
  const names = existsSync(dir) ? readdirSync(dir).filter((n) => re.test(n)) : [];
  return names.sort((a, b) => b.localeCompare(a, "en", { numeric: true })).map((n) => join(dir, n, rel)).find((p) => existsSync(p)) ?? null;
}
/**
 * The file a limit names, found independently: the controller's mount, the process's own cgroup, then `level` folders up.
 * @param {string} controller @param {{ file: string, level: number }} limit
 */
function limitFile(controller, { file, level }) {
  const mounts = readFileSync("/proc/self/mountinfo", "utf8").split("\n").map((l) => l.split(" - "));
  /** @param {string[]} m */
  const isV1 = ([, after = ""]) => after.startsWith("cgroup ") && (after.split(" ")[2] ?? "").split(",").includes(controller);
  const v1 = mounts.find(isV1);
  const m = v1 ?? mounts.find(([, after = ""]) => after.startsWith("cgroup2 "));
  assert.ok(m, `no cgroup mount for ${controller}`);
  const [, , , root = "/", at = "/"] = (m[0] ?? "").split(" ");
  const own = readFileSync("/proc/self/cgroup", "utf8").split("\n").map((l) => l.split(":"))
    .find(([, c = "-"]) => (v1 ? c.split(",").includes(controller) : c === ""));
  assert.ok(own, `no cgroup line for ${controller}`);
  let dir = join(at, relative(root, own.slice(2).join(":")));
  for (let i = 0; i < level; i++) dir = dirname(dir);
  return join(dir, file);
}
/** A limit as the spec writes it: the amount, then its file and level. @param {Exclude<Limit, { kind: "not measured" }>} l */
const limitText = (l) => `${l.kind === "no limit" ? "no limit" : l.unit === "bytes" ? `${(l.amount / 2 ** 30).toFixed(2)} GiB` : `${l.amount} CPUs`} (${l.file}, level ${l.level})`;

// A local web server for the probes: /ok answers 200, /teapot 418, /flaky drops its second request,
// /reset sends part of a body and then resets the connection, /hang never answers.
/** @type {import("node:http").Server} */
let server;
let base = "";
/** @type {Map<string, number>} */
const hits = new Map();
before(async () => {
  server = createServer((req, res) => {
    const url = req.url ?? "/";
    const n = (hits.get(url) ?? 0) + 1;
    hits.set(url, n);
    if (url.startsWith("/ok")) return res.end("ok");
    if (url.startsWith("/teapot")) { res.statusCode = 418; return res.end(); }
    if (url.startsWith("/flaky")) return n === 2 ? req.socket.destroy() : res.end("ok");
    if (url.startsWith("/reset")) { res.writeHead(200, { "Content-Length": "1000" }); res.write("partial"); return setTimeout(() => req.socket.resetAndDestroy(), 50); }
    if (url.startsWith("/hang")) return undefined;
    res.statusCode = 404;
    return res.end();
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", () => r(undefined)));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  base = `http://127.0.0.1:${address.port}`;
});
after(() => {
  server.closeAllConnections();
  server.close();
  rmSync(TMP, { recursive: true, force: true });
});
/** @returns {Promise<number>} a local port where nothing listens */
async function closedPort() {
  const s = createServer();
  await new Promise((r) => s.listen(0, "127.0.0.1", () => r(undefined)));
  const address = s.address();
  assert.ok(address && typeof address === "object");
  await new Promise((r) => s.close(() => r(undefined)));
  return address.port;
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

test("R1 an unknown flag, --json, an empty --from or a saved file that is not a run exits 2 with a usage line", async () => {
  const d = temp("not-runs");
  /** @param {string} name @param {string} text */
  const file = (name, text) => { writeFileSync(join(d, name), text); return join(d, name); };
  const cases = [["--json"], ["--json", "--md"], ["--from=", "--no-network"], ["--md", "--from", "", "--no-network"], ["--md", "--from="],
    ["--md", "--from", file("empty-object.json", "{}")], ["--md", "--from", file("no-part4.json", JSON.stringify({ facts: [] }))],
    ["--md", "--from", file("facts-not-a-list.json", JSON.stringify({ facts: {}, part4: [] }))], ["--md", "--from", file("not-json.json", "not json")],
    ["--md", "--from", join(d, "missing.json")], ["--bogus"], ["--from"], ["--from", "facts.json"], ["--md", "--from"], ["--md", "extra"]];
  // A saved run that --md --from would render: without --md, or with --no-network, it is refused.
  const aRun = file("a-run.json", JSON.stringify({ facts: [], part4: [] }));
  cases.push(["--from", aRun], ["--md", "--from", aRun, "--no-network"]);
  for (const args of cases) {
    const r = await run(args);
    assert.equal(r.code, 2, `exit code for ${args.join(" ")}`);
    assert.match(r.stderr, /^usage: node scripts\/p001\/platform-facts\.mjs /m, `no usage line for ${args.join(" ")}`);
    assert.equal(r.stdout, "", `output for ${args.join(" ")}`);
  }
});

test("R2 cgroup v1: the smallest memory limit up the tree and the CPU quota over its own period, each named by file and level", async () => {
  const files = {
    "cg/memory/memory.limit_in_bytes": "9223372036854771712",
    "cg/memory/a/memory.limit_in_bytes": "2147483648",
    "cg/memory/a/b/memory.limit_in_bytes": "4294967296",
    "cg/cpu,cpuacct/cpu.cfs_quota_us": "-1", "cg/cpu,cpuacct/cpu.cfs_period_us": "100000",
    "cg/cpu,cpuacct/a/cpu.cfs_quota_us": "75000", "cg/cpu,cpuacct/a/cpu.cfs_period_us": "50000",
  };
  const mounts = [{ at: "cg/memory", type: "cgroup", opts: "memory" }, { at: "cg/cpu,cpuacct", type: "cgroup", opts: "cpu,cpuacct" }];
  const cgroup = ["4:memory:/a/b", "2:cpu,cpuacct:/a", "0::/"];
  const f = await facts(["--no-network"], { FACTS_PROC: procFixture({ mounts, cgroup, files }).proc });
  assert.equal(row(f, "cgroup.version").value, "v1");
  assert.deepEqual(row(f, "cgroup.cpu").value, { kind: "limit", amount: 1.5, unit: "CPUs", file: "cpu.cfs_quota_us", level: 0 }, "75000 over a 50000 period");
  assert.deepEqual(row(f, "cgroup.memory").value, { kind: "limit", amount: 2147483648, unit: "bytes", file: "memory.limit_in_bytes", level: 1 });
  assert.equal(row(f, "cgroup.memory").label, "measured");
  assert.equal(row(f, "cgroup.cpu").label, "measured");
  // v1 next to a cgroup2 mount is hybrid; values of 2^62 or more, and a quota of -1, mean no limit at the process's own level
  const hybrid = procFixture({ mounts: [...mounts, { at: "cg/unified", type: "cgroup2" }], cgroup, files: { ...files,
    "cg/memory/memory.limit_in_bytes": "4611686018427387904", "cg/memory/a/memory.limit_in_bytes": "9223372036854771712",
    "cg/memory/a/b/memory.limit_in_bytes": "9223372036854771712", "cg/cpu,cpuacct/a/cpu.cfs_quota_us": "-1" } });
  const h = await facts(["--no-network"], { FACTS_PROC: hybrid.proc });
  assert.equal(row(h, "cgroup.version").value, "hybrid");
  assert.deepEqual(row(h, "cgroup.memory").value, { kind: "no limit", file: "memory.limit_in_bytes", level: 0 });
  assert.deepEqual(row(h, "cgroup.cpu").value, { kind: "no limit", file: "cpu.cfs_quota_us", level: 0 });
});

test("R2 cgroup v2: memory.max and cpu.max up the tree, with max meaning no limit", async () => {
  const mounts = [{ at: "cg2", type: "cgroup2", root: "/kubepods" }];
  const cgroup = ["0::/kubepods/pod1/ctr"];
  const v2 = procFixture({ mounts, cgroup, files: {
    "cg2/memory.max": "max", "cg2/pod1/memory.max": "8589934592", "cg2/pod1/ctr/memory.max": "max",
    "cg2/cpu.max": "max 100000", "cg2/pod1/cpu.max": "max 100000", "cg2/pod1/ctr/cpu.max": "150000 50000" } });
  const f = await facts(["--no-network"], { FACTS_PROC: v2.proc });
  assert.equal(row(f, "cgroup.version").value, "v2");
  assert.deepEqual(row(f, "cgroup.cpu").value, { kind: "limit", amount: 3, unit: "CPUs", file: "cpu.max", level: 0 }, "150000 over a 50000 period");
  assert.deepEqual(row(f, "cgroup.memory").value, { kind: "limit", amount: 8589934592, unit: "bytes", file: "memory.max", level: 1 });
  const open = procFixture({ mounts, cgroup, files: {
    "cg2/memory.max": "max", "cg2/pod1/memory.max": "max", "cg2/pod1/ctr/memory.max": "max",
    "cg2/cpu.max": "max 100000", "cg2/pod1/cpu.max": "max 100000", "cg2/pod1/ctr/cpu.max": "max 100000" } });
  const o = await facts(["--no-network"], { FACTS_PROC: open.proc });
  assert.deepEqual(row(o, "cgroup.memory").value, { kind: "no limit", file: "memory.max", level: 0 });
  assert.deepEqual(row(o, "cgroup.cpu").value, { kind: "no limit", file: "cpu.max", level: 0 });
  assert.equal(row(o, "cgroup.memory").label, "measured");
});

test("R2 no cgroup files: the limits are not measured, never no limit", async () => {
  const none = procFixture({ mounts: [], cgroup: ["0::/"], files: {} });
  const empty = procFixture({ mounts: [{ at: "cg2", type: "cgroup2" }], cgroup: ["0::/"], files: {} });
  /** @type {[string | null, string][]} */
  const cases = [["none", none.proc], ["v2", empty.proc], [null, join(temp("noproc"), "proc")]];
  for (const [version, proc] of cases) {
    const f = await facts(["--no-network"], { FACTS_PROC: proc });
    assert.equal(row(f, "cgroup.version").value, version, `version for ${version}`);
    for (const id of ["cgroup.memory", "cgroup.cpu"]) {
      assert.equal(row(f, id).label, "not measured", `${id} label for ${version}`);
      assert.deepEqual(row(f, id).value, { kind: "not measured" }, `${id} for ${version}`);
    }
  }
});

test("R2 a cgroup outside its mount's root is not measured, and no file outside the mount is read", async () => {
  // The process's cgroup lies outside the mount's root, so that mount cannot show its files. Limit files planted
  // outside the mount, where a walk from the process's path would find them, must not be read.
  const outside = procFixture({ mounts: [{ at: "cg2", type: "cgroup2", root: "/kubepods" }], cgroup: ["0::/elsewhere/ctr"],
    files: { "elsewhere/ctr/memory.max": "1073741824", "elsewhere/ctr/cpu.max": "100000 100000" } });
  const f = await facts(["--no-network"], { FACTS_PROC: outside.proc });
  assert.equal(row(f, "cgroup.version").value, "v2");
  for (const id of ["cgroup.memory", "cgroup.cpu"]) {
    assert.equal(row(f, id).label, "not measured", `${id}: a file outside the mount was read`);
    assert.ok(!["limit", "no limit"].includes(limitOf(f, id).kind), `${id} must not claim a limit or no limit`);
  }
});

test("R2 the cgroup walk ends with a trailing-slash mount point, skips malformed mountinfo and cgroup lines, and decodes mountinfo's escapes", async () => {
  // A heap of 64 MB makes a walk that never ends fail in a second instead of filling the machine's memory.
  const small = { NODE_OPTIONS: "--max-old-space-size=64" };
  // The mount point ends in a slash. A smaller limit sits above the mount: the walk must stop at the mount.
  const slash = procFixture({ mounts: [{ at: "cg2", type: "cgroup2", slash: true }], cgroup: ["0::/a"], files: {
    "memory.max": "536870912", "cg2/memory.max": "max", "cg2/a/memory.max": "1073741824", "cg2/a/cpu.max": "200000 100000" } });
  const s = await run(["--no-network"], { ...small, FACTS_PROC: slash.proc });
  assert.equal(s.code, 0, `the run with a trailing-slash mount point did not end normally (exit code ${s.code})`);
  const f = parse(s.stdout);
  assert.deepEqual(row(f, "cgroup.memory").value, { kind: "limit", amount: 1073741824, unit: "bytes", file: "memory.max", level: 0 }, "the walk left the mount");
  assert.deepEqual(row(f, "cgroup.cpu").value, { kind: "limit", amount: 2, unit: "CPUs", file: "cpu.max", level: 0 });
  // Malformed lines: a line without fields, a short line, a cgroup2 line with nothing after its type, cgroup lines with too few fields.
  const junk = procFixture({ mounts: [{ at: "cg2", type: "cgroup2" }], cgroup: ["garbage", "7:pids", "0::/a"],
    junk: ["garbage", "31 25 0:41 /", "32 25 0:42 / /nowhere rw - cgroup2"], files: { "cg2/a/memory.max": "1073741824" } });
  const j = await run(["--no-network"], { ...small, FACTS_PROC: junk.proc });
  assert.equal(j.code, 0, `the run with malformed lines did not end normally (exit code ${j.code})`);
  const g = parse(j.stdout);
  assert.equal(row(g, "cgroup.version").value, "v2");
  assert.deepEqual(row(g, "cgroup.memory").value, { kind: "limit", amount: 1073741824, unit: "bytes", file: "memory.max", level: 0 });
  // A mount point and a root with a space, which mountinfo writes as \040: both are decoded before use.
  const spaced = procFixture({ mounts: [{ at: "cg 2", type: "cgroup2", root: "/kube pods" }], cgroup: ["0::/kube pods/pod1"],
    files: { "cg 2/pod1/memory.max": "2147483648" } });
  const e = await facts(["--no-network"], { FACTS_PROC: spaced.proc });
  assert.deepEqual(row(e, "cgroup.memory").value, { kind: "limit", amount: 2147483648, unit: "bytes", file: "memory.max", level: 0 }, "a mount point and a root written with \\040");
});

test("R2 no cgroup path or identifier appears: a limit names its file by base name and level", async () => {
  const id = "CGID-CANARY-4242";
  const fixture = procFixture({ mounts: [{ at: "cg2", type: "cgroup2" }], cgroup: [`0::/svc/${id}/sh`], files: {
    [`cg2/svc/${id}/sh/memory.max`]: "max", [`cg2/svc/${id}/memory.max`]: "1073741824", [`cg2/svc/${id}/sh/cpu.max`]: "100000 100000" } });
  const env = { FACTS_PROC: fixture.proc };
  const json = await run(["--no-network"], env);
  const md = await run(["--md", "--no-network"], env);
  assert.equal(json.code, 0);
  for (const [name, out] of [["JSON", json.stdout], ["Markdown", md.stdout]]) {
    assert.ok(!(out ?? "").includes(id), `the ${name} output names the cgroup identifier`);
    assert.ok(!(out ?? "").includes(fixture.dir), `the ${name} output names the cgroup folder`);
  }
  const f = parse(json.stdout);
  assert.deepEqual(row(f, "cgroup.memory").value, { kind: "limit", amount: 1073741824, unit: "bytes", file: "memory.max", level: 1 });
  assert.deepEqual(row(f, "cgroup.cpu").value, { kind: "limit", amount: 1, unit: "CPUs", file: "cpu.max", level: 0 });
});

test("R2 the nproc row counts the CPUs in the affinity list, not the CPU quota", async () => {
  // A 2-CPU quota, and an affinity list of 7 CPUs (0-3, 6, 9-10): nproc shows 7, whatever the quota.
  const pinned = procFixture({ mounts: [{ at: "cg2", type: "cgroup2" }], cgroup: ["0::/a"], files: { "cg2/a/cpu.max": "200000 100000" },
    status: "Name:\tnode\nCpus_allowed:\t641\nCpus_allowed_list:\t0-3,6,9-10\nMems_allowed_list:\t0\n" });
  const f = await facts(["--no-network"], { FACTS_PROC: pinned.proc });
  assert.equal(row(f, "cpu.available").value, 7, "the CPU count is not the affinity list's");
  assert.equal(row(f, "cpu.available").label, "measured");
  assert.deepEqual(row(f, "cgroup.cpu").value, { kind: "limit", amount: 2, unit: "CPUs", file: "cpu.max", level: 0 });
  const unknown = await facts(["--no-network"], { FACTS_PROC: procFixture({ mounts: [], cgroup: ["0::/"], files: {} }).proc });
  assert.deepEqual([row(unknown, "cpu.available").value, row(unknown, "cpu.available").label], [null, "not measured"], "no status file");
});

/** @param {string} cmd @param {string[]} args @param {NodeJS.ProcessEnv} [env] */
const sh = (cmd, args, env = process.env) => execFileSync(cmd, args, { encoding: "utf8", env }).trim();
/** @param {string} file @param {RegExp} re */
const matchIn = (file, re) => readFileSync(file, "utf8").match(re)?.[1];
/** The CPUs nproc shows. nproc honours OMP_NUM_THREADS and OMP_THREAD_LIMIT; without them it counts the affinity mask. */
function nproc() {
  const plain = { ...process.env };
  delete plain.OMP_NUM_THREADS;
  delete plain.OMP_THREAD_LIMIT;
  return Number(sh("nproc", [], plain));
}
/**
 * A limit row against the file it names, found independently: the file exists, and a memory limit is the number in it.
 * @param {string} id @param {string} controller @param {Limit} l
 */
function checkLimitFile(id, controller, l) {
  if (l.kind === "not measured") return;
  const file = limitFile(controller, l);
  assert.ok(existsSync(file), `${id}: no ${l.file} at level ${l.level}`);
  if (l.kind === "limit" && l.unit === "bytes") assert.equal(Number(readFileSync(file, "utf8")), l.amount, `${id}: the named file holds another number`);
}

test("R2 machine facts match an independent read of the same machine", async () => {
  const f = await facts(["--no-network"]);
  assert.equal(row(f, "cpu.arch").value, sh("uname", ["-m"]));
  assert.equal(row(f, "cpu.available").value, nproc());
  assert.equal(row(f, "cpu.logical").value, Number(sh("getconf", ["_NPROCESSORS_ONLN"])));
  assert.equal(row(f, "os.kernel").value, sh("uname", ["-r"]));
  assert.equal(row(f, "os.name").value, matchIn("/etc/os-release", /^PRETTY_NAME="?([^"\n]*)"?$/m));
  assert.equal(row(f, "memory.total").value, Number(matchIn("/proc/meminfo", /^MemTotal:\s+(\d+) kB$/m)) * 1024);
  assert.equal(row(f, "kvm").value, existsSync("/dev/kvm") ? "present" : "absent");
  for (const path of ["/", "/home/user", "/tmp"]) {
    const size = Number(sh("df", ["-B1", "--output=size", path]).split("\n")[1]);
    assert.equal(diskOf(f, path)?.totalBytes, size, `disk ${path}`);
  }
  checkLimitFile("cgroup.memory", "memory", limitOf(f, "cgroup.memory"));
  checkLimitFile("cgroup.cpu", "cpu", limitOf(f, "cgroup.cpu"));
});

test("R3 a tool that fails or prints no version on standard output has a null version and never shows its output", async () => {
  const bin = fakeTools({
    python3: 'echo "Python 3.99.1" >&2',
    ffmpeg: 'echo "RAW-OUTPUT-CANARY-1 $*"; exit 3',
    git: 'echo "RAW-OUTPUT-CANARY-2 no version here"',
    java: 'echo "RAW-OUTPUT-CANARY-3"',
    gradle: 'echo "RAW-OUTPUT-CANARY-4"',
    npm: 'echo "RAW-OUTPUT-CANARY-5"',
  });
  const env = { PATH: `${bin}:${process.env.PATH}` };
  const f = await facts(["--no-network"], env);
  assert.equal(tool(f, "python3").version, null, "a version printed only on standard error was read");
  assert.deepEqual(tool(f, "python3"), { kind: "runs", path: join(bin, "python3"), version: null });
  assert.deepEqual(tool(f, "ffmpeg"), { kind: "fails", path: join(bin, "ffmpeg"), version: null, exitCode: 3 });
  assert.deepEqual(tool(f, "git"), { kind: "runs", path: join(bin, "git"), version: null });
  for (const id of ["java", "gradle", "npm"]) {
    const t = tool(f, id);
    assert.deepEqual([t.kind, t.path, t.version], ["read", join(bin, id), null], id);
  }
  const md = await run(["--md", "--no-network"], env);
  for (const out of [JSON.stringify(f), md.stdout, md.stderr]) assert.ok(!out.includes("RAW-OUTPUT-CANARY"), "raw tool output is shown");
});

/**
 * Where each required tool is on this machine, found independently of the script.
 * @returns {Record<string, string | null>}
 */
function expectedPaths() {
  const commands = { node: "node", npm: "npm", yarn: "yarn", pnpm: "pnpm", java: "java", javac: "javac", gradle: "gradle", maven: "mvn",
    kotlinc: "kotlinc", psql: "psql", ffmpeg: "ffmpeg", python3: "python3", curl: "curl", docker: "docker", git: "git", gh: "gh" };
  const sdk = process.env.ANDROID_HOME || join(homedir(), "android-sdk");
  const browsers = process.env.PLAYWRIGHT_BROWSERS_PATH || join(homedir(), ".cache", "ms-playwright");
  /** @param {string} p */
  const ifThere = (p) => (existsSync(p) ? p : null);
  return { ...Object.fromEntries(Object.entries(commands).map(([name, cmd]) => [name, commandPath(cmd)])),
    node24: ifThere("/opt/node24/bin/node"),
    "android-cmdline-tools": ifThere(join(sdk, "cmdline-tools", "latest", "bin", "sdkmanager")),
    "android-platform-tools": ifThere(join(sdk, "platform-tools", "adb")),
    postgres: newest("/usr/lib/postgresql", /^\d+$/, "bin/postgres"),
    "docker-daemon": ifThere(DOCKER_SOCKET) ?? commandPath("dockerd"),
    chromium: newest(browsers, /^chromium-\d+$/, "chrome-linux64/chrome") };
}
/**
 * Each tool's version, read independently of the script: from its installed files, or from a run's standard output.
 * @param {Record<string, string | null>} paths
 * @returns {Record<string, string | null>}
 */
function expectedVersions(paths) {
  /** @param {string} name @param {string[]} args @param {RegExp} re */
  const ran = (name, args, re) => { const p = paths[name]; return p ? ranVersion(p, args, re) : null; };
  /** @param {string} words */
  const v = (words) => new RegExp(`^${words}${SEMVER}`);
  const release = /^JAVA_VERSION="([^"]+)"/m, revision = /^Pkg\.Revision=(\S+)/m;
  return {
    node: ran("node", ["--version"], v("v")), node24: ran("node24", ["--version"], v("v")),
    npm: packageVersion(paths.npm, "npm"), yarn: packageVersion(paths.yarn, "yarn"), pnpm: packageVersion(paths.pnpm, "pnpm"),
    java: fileVersion(paths.java, "release", release), javac: fileVersion(paths.javac, "release", release),
    gradle: jarVersion(paths.gradle, new RegExp(`^gradle-launcher-${SEMVER}\\.jar$`, "m")),
    maven: jarVersion(paths.maven, new RegExp(`^maven-core-${SEMVER}\\.jar$`, "m")),
    kotlinc: fileVersion(paths.kotlinc, "build.txt", v("")),
    "android-cmdline-tools": fileVersion(paths["android-cmdline-tools"], "source.properties", revision),
    "android-platform-tools": fileVersion(paths["android-platform-tools"], "source.properties", revision),
    psql: ran("psql", ["--version"], v(String.raw`psql \(PostgreSQL\) `)), postgres: ran("postgres", ["--version"], v(String.raw`postgres \(PostgreSQL\) `)),
    ffmpeg: ran("ffmpeg", ["-version"], v("ffmpeg version ")), python3: ran("python3", ["--version"], v("Python ")),
    curl: ran("curl", ["--version"], v("curl ")), docker: ran("docker", ["--version"], v("Docker version ")),
    "docker-daemon": paths["docker-daemon"] ? ran("docker", ["version", "--format", "{{.Server.Version}}"], /^(\S+)\s*$/) : null,
    chromium: ran("chromium", ["--version"], /(\S+)\s*$/), git: ran("git", ["--version"], v("git version ")), gh: ran("gh", ["--version"], v("gh version ")),
  };
}
/** A tool's kind fits its path. @param {string} id @param {Tool} t */
function checkKind(id, t) {
  if (t.path === null) return assert.deepEqual(t, { kind: "absent", path: null, version: null }, id);
  assert.ok(["runs", "fails", "read", "not run"].includes(t.kind), `${id} kind ${t.kind}`);
  return assert.ok(t.path.startsWith("/") && existsSync(t.path), `${id} path`);
}

test("R3 every required tool is reported, and every present tool's path and version equal an independent read", async () => {
  const paths = expectedPaths();
  const f = await facts(["--no-network"]);
  const tools = rowsOf(f).flatMap((r) => (r.kind === "tool" ? [r] : []));
  assert.deepEqual(tools.map((r) => r.id).sort(), Object.keys(paths).map((n) => `tool.${n}`).sort());
  for (const [name, path] of Object.entries(paths)) assert.equal(tool(f, name).path, path, `${name} path`);
  for (const [name, version] of Object.entries(expectedVersions(paths))) assert.equal(tool(f, name).version, version, `${name} version`);
  for (const r of tools) checkKind(r.id, r.value);
});

test("R3 the Docker daemon is found by its socket or dockerd, and is asked only through the client", async () => {
  const socket = existsSync(DOCKER_SOCKET);
  // Only dockerd: present, but nothing can ask it for its version. dockerd itself is never run.
  const onlyDaemon = fakeTools({ dockerd: 'touch "$(dirname "$0")/dockerd-was-run"' });
  const f = await facts(["--no-network"], { PATH: onlyDaemon });
  assert.deepEqual(tool(f, "docker-daemon"), { kind: "not run", path: socket ? DOCKER_SOCKET : join(onlyDaemon, "dockerd"), version: null, note: "no docker client to ask" });
  assert.equal(existsSync(join(onlyDaemon, "dockerd-was-run")), false, "dockerd was run");
  // dockerd and the client: the client answers for the daemon.
  const both = fakeTools({ dockerd: 'touch "$(dirname "$0")/dockerd-was-run"',
    docker: 'if [ "$*" = "version --format {{.Server.Version}}" ]; then echo 27.3.1; else echo "Docker version 27.0.0, build abc"; fi' });
  const g = await facts(["--no-network"], { PATH: both });
  assert.deepEqual(tool(g, "docker-daemon"), { kind: "runs", path: socket ? DOCKER_SOCKET : join(both, "dockerd"), version: "27.3.1" });
  assert.deepEqual(tool(g, "docker"), { kind: "runs", path: join(both, "docker"), version: "27.0.0" });
  assert.equal(existsSync(join(both, "dockerd-was-run")), false, "dockerd was run");
  // Only the client: without a socket or dockerd there is no daemon.
  const h = await facts(["--no-network"], { PATH: fakeTools({ docker: "echo 27.3.1" }) });
  if (!socket) assert.deepEqual(tool(h, "docker-daemon"), { kind: "absent", path: null, version: null });
});

test("R3 Chromium is found in PLAYWRIGHT_BROWSERS_PATH, else in Playwright's default folder, with its version from standard output only", async () => {
  /** @param {string} dir @param {string} folder @param {string} body */
  const chrome = (dir, folder, body) => {
    const p = join(dir, folder, "chrome-linux64", "chrome");
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, `#!/bin/sh\n${body}\n`);
    chmodSync(p, 0o755);
    return p;
  };
  // Playwright's default folder on Linux is ~/.cache/ms-playwright (playwright.dev/docs/browsers, "Managing browser binaries").
  const home = temp("home");
  const byDefault = chrome(join(home, ".cache", "ms-playwright"), "chromium-1200", 'echo "Chromium 140.0.7339.16 "');
  const f = await facts(["--no-network"], { HOME: home, PLAYWRIGHT_BROWSERS_PATH: undefined });
  assert.deepEqual(tool(f, "chromium"), { kind: "runs", path: byDefault, version: "140.0.7339.16" });
  // PLAYWRIGHT_BROWSERS_PATH wins, and its newest folder is used. Four numbers on standard error, or not at the start
  // of a line of standard output, are not a version.
  const pw = temp("pw");
  const older = chrome(pw, "chromium-1200", 'echo "Google Chrome for Testing 139.0.7258.5"');
  const newer = chrome(pw, "chromium-1300", 'echo "Chromium 9.9.9.9" >&2; echo "proxy 10.20.30.40 in use"');
  const g = await facts(["--no-network"], { HOME: home, PLAYWRIGHT_BROWSERS_PATH: pw });
  assert.deepEqual(tool(g, "chromium"), { kind: "runs", path: newer, version: null });
  rmSync(join(pw, "chromium-1300"), { recursive: true });
  const h = await facts(["--no-network"], { HOME: home, PLAYWRIGHT_BROWSERS_PATH: pw });
  assert.deepEqual(tool(h, "chromium"), { kind: "runs", path: older, version: "139.0.7258.5" });
});

test("R4 probes record three statuses, answered attempts, a median time and curl's exit codes by their documented meaning", async () => {
  const refused = await closedPort();
  const hosts = hostsFile([
    { name: "ok", url: `${base}/ok?t=r4`, purpose: "answers 200" },
    { name: "teapot", url: `${base}/teapot?t=r4`, purpose: "answers 418" },
    { name: "flaky", url: `${base}/flaky?t=r4`, purpose: "drops the second request" },
    { name: "reset", url: `${base}/reset?t=r4`, purpose: "resets the connection" },
    { name: "refused", url: `http://127.0.0.1:${refused}/`, purpose: "nothing listens" },
    { name: "tls", url: `https://127.0.0.1:${refused}/`, purpose: "nothing listens" },
    { name: "nxdomain", url: "http://host.invalid/", purpose: "no such host" },
    { name: "protocol", url: "nosuch://127.0.0.1/", purpose: "a protocol curl does not know" },
  ]);
  const r = await run([], { ...NO_PROXY, FACTS_HOSTS: hosts });
  assert.equal(r.code, 0);
  const f = parse(r.stdout);
  /** @param {string} name */
  const probe = (name) => ran(f, name);
  /** @param {string} name */
  const errors = (name) => probe(name).attempts.map((a) => (a.kind === "failed" ? a.error : null));
  // curl's manual (curl 8.5.0, `curl --manual`, EXIT CODES): 6, 7, 52 and 56 by their meaning; 1 is not in the table.
  assert.deepEqual(errors("refused"), Array(3).fill("curl 7: failed to connect to host"));
  assert.deepEqual(errors("tls"), Array(3).fill("curl 7: failed to connect to host"));
  assert.deepEqual(errors("nxdomain"), Array(3).fill("curl 6: could not resolve host"));
  assert.deepEqual(errors("reset"), Array(3).fill("curl 56: failure in receiving network data"));
  assert.deepEqual(errors("protocol"), Array(3).fill("curl 1: other error"));
  assert.deepEqual(errors("flaky"), [null, "curl 52: the server did not reply anything", null]);
  /** @param {string} name */
  const statuses = (name) => probe(name).attempts.map((a) => (a.kind === "answered" ? a.status : null));
  assert.deepEqual(statuses("ok"), [200, 200, 200]);
  assert.deepEqual(statuses("teapot"), [418, 418, 418]);
  assert.equal(probe("teapot").answered, 3);
  const okSeconds = probe("ok").attempts.flatMap((a) => (a.kind === "answered" ? [a.seconds] : [])).sort((x, y) => x - y);
  assert.equal(probe("ok").medianSeconds, okSeconds[1]);
  const [s1, s2, s3] = probe("flaky").attempts;
  assert.deepEqual(s2, { kind: "failed", error: "curl 52: the server did not reply anything" });
  assert.ok(s1?.kind === "answered" && s3?.kind === "answered", "the first and third flaky attempts were not answered");
  assert.equal(probe("flaky").answered, 2);
  assert.equal(probe("flaky").medianSeconds, (s1.seconds + s3.seconds) / 2);
  assert.deepEqual([probe("refused").answered, probe("refused").medianSeconds], [0, null]);
  // Every attempt ran, so even a probe that no host answered is measured.
  for (const name of ["ok", "refused", "protocol"]) assert.deepEqual([row(f, `probe.${name}`).label, probe(name).kind], ["measured", "ran"], name);
  const saved = join(temp("probes"), "facts.json");
  writeFileSync(saved, r.stdout);
  const md = (await run(["--md", "--from", saved])).stdout;
  assert.match(md, /^\| HTTP ok: answers 200 \| 200, 200, 200 \(3\/3 answered, median [\d.]+ s\) \|/m);
  assert.match(md, /^\| HTTPS tls: nothing listens \|/m);
});

test("R4 all probes together stop at the deadline: after a hanging first host, every later host is not run and not measured", async () => {
  // curl is wrapped so the test sees every call: the wrapper logs the arguments, then runs the real curl.
  const log = join(temp("curl-calls"), "calls.txt");
  const real = commandPath("curl");
  assert.ok(real, "curl is needed for this test");
  const bin = fakeTools({ curl: `printf '[%s]' "$@" >> "${log}"; echo >> "${log}"; exec "${real}" "$@"` });
  const deadline = 4;
  const hosts = hostsFile([
    { name: "hang", url: `${base}/hang?t=deadline`, purpose: "never answers" },
    { name: "ok", url: `${base}/ok?t=deadline`, purpose: "answers 200" },
    { name: "teapot", url: `${base}/teapot?t=deadline`, purpose: "answers 418" },
  ], deadline);
  const t0 = Date.now();
  const r = await run([], { ...NO_PROXY, FACTS_HOSTS: hosts, PATH: `${bin}:${process.env.PATH}` });
  const took = (Date.now() - t0) / 1000;
  assert.equal(r.code, 0);
  const f = parse(r.stdout);
  for (const name of ["ok", "teapot"]) {
    const p = row(f, `probe.${name}`);
    assert.deepEqual([p.label, p.value], ["not measured", { kind: "not run", url: `${base}/${name}?t=deadline`, note: "not run: deadline" }], name);
  }
  assert.deepEqual([hits.get("/ok?t=deadline"), hits.get("/teapot?t=deadline")], [undefined, undefined], "a host after the deadline was sent a request");
  assert.equal(row(f, "probe.hang").label, "measured", "an attempt ran, so the hanging host is measured");
  assert.deepEqual(ran(f, "hang").attempts, [{ kind: "failed", error: "curl 28: operation timeout" }, { kind: "skipped", note: "not run: deadline" }, { kind: "skipped", note: "not run: deadline" }]);
  // One probe call ran, with -q first (no curl config file) and a time limit inside the deadline.
  const calls = readFileSync(log, "utf8").trim().split("\n").map((l) => [...l.matchAll(/\[([^\]]*)\]/g)].map((m) => m[1] ?? "")).filter((a) => a[0] !== "--version");
  assert.equal(calls.length, 1, "curl ran after the deadline");
  const args = calls[0] ?? [];
  assert.equal(args[0], "-q", "curl's first argument is not -q");
  const maxTime = Number(args[args.indexOf("--max-time") + 1]);
  assert.ok(maxTime > 0 && maxTime <= deadline, `an attempt may run ${maxTime} s, past the ${deadline} s deadline`);
  assert.ok(took >= deadline && took < deadline + 30, `the run took ${took} s for a ${deadline} s deadline`);
  const saved = join(temp("deadline"), "facts.json");
  writeFileSync(saved, r.stdout);
  assert.match((await run(["--md", "--from", saved])).stdout, /^\| HTTP ok: answers 200 \| not run: deadline \| not measured \|/m);
});

test("R4 a missing curl marks every probe as not run", async () => {
  const f = await facts([], { ...NO_PROXY, PATH: temp("nocurl"), FACTS_HOSTS: hostsFile([{ name: "ok", url: `${base}/ok?t=nocurl`, purpose: "answers 200" }]) });
  const probes = rowsOf(f).filter((r) => r.kind === "probe");
  assert.equal(probes.length, 1);
  for (const p of probes) assert.deepEqual([p.label, p.value], ["not measured", { kind: "not run", url: `${base}/ok?t=nocurl`, note: "not run: curl not found" }]);
  assert.deepEqual(tool(f, "curl"), { kind: "absent", path: null, version: null });
  assert.equal(hits.get("/ok?t=nocurl"), undefined, "a request was sent without curl");
  const off = await facts(["--no-network"]);
  const offProbes = rowsOf(off).flatMap((r) => (r.kind === "probe" ? [r] : []));
  assert.ok(offProbes.length >= 15, "the default host list is too short");
  for (const p of offProbes) assert.deepEqual([p.label, p.value], ["not measured", { kind: "not run", url: p.value.url, note: "not run: --no-network" }], p.id);
});

test("R5 secret-bearing values from the environment never appear in any output, even when tools print them, and env rows say only whether a variable is set", async () => {
  const refused = await closedPort();
  /** @param {string} s */
  const canary = (s) => `CANARY-${s}`;
  const proxy = `http://canaryuser:${canary("proxy-pw")}@127.77.66.55:${refused}`;
  // Built from parts, so the repository's secret scanner sees no database URL with a password in this file.
  const database = ["postgres://canaryuser", `${canary("db-pw")}@db-canary.invalid/app`].join(":");
  // A browser that prints the proxy on standard error, and a gh that prints its whole environment on both streams.
  const pw = temp("pw");
  const chrome = join(pw, "chromium-9999", "chrome-linux64", "chrome");
  mkdirSync(dirname(chrome), { recursive: true });
  writeFileSync(chrome, '#!/bin/sh\necho "using proxy $HTTPS_PROXY" >&2\necho "Chromium"\n');
  chmodSync(chrome, 0o755);
  /** @type {Env} */
  const env = { _JAVA_OPTIONS: `-Dc=${canary("jvm1")}`, JDK_JAVA_OPTIONS: `-Dc=${canary("jvm2")}`, JAVA_TOOL_OPTIONS: `-Dc=${canary("jvm3")}`,
    JAVA_HOME: `/nonexistent/${canary("java-home")}`, GRADLE_USER_HOME: `/nonexistent/${canary("gradle-home")}`, CI: canary("ci"),
    DATABASE_URL: database, GITHUB_TOKEN: canary("github-token"), GH_TOKEN: canary("gh-token"),
    HTTPS_PROXY: proxy, https_proxy: proxy, HTTP_PROXY: proxy, http_proxy: proxy, ALL_PROXY: proxy, all_proxy: proxy, NO_PROXY: undefined, no_proxy: undefined,
    PLAYWRIGHT_BROWSERS_PATH: pw, PATH: `${fakeTools({ gh: "env; env >&2" })}:${process.env.PATH}`,
    FACTS_HOSTS: hostsFile([{ name: "via-proxy", url: "https://example.invalid/", purpose: "through the canary proxy" }]) };
  for (const args of [[], ["--md"]]) {
    const r = await run(args, env);
    assert.equal(r.code, 0, `exit code for ${args.join(" ") || "JSON"}`);
    for (const needle of ["CANARY", "canaryuser", "127.77.66.55", "db-canary"]) {
      assert.ok(!r.stdout.includes(needle) && !r.stderr.includes(needle), `${args.join(" ") || "JSON"} output contains ${needle}`);
    }
  }
  const f = await facts([], env);
  for (const r of rowsOf(f).filter((x) => x.id.startsWith("env."))) {
    assert.equal(r.source, "the environment (whether the variable is set)", `${r.id} source`);
    assert.ok(r.kind === "plain" && (r.value === "set" || r.value === "not set"), `${r.id} value`);
  }
  assert.equal(row(f, "env.DATABASE_URL").value, "set");
  assert.deepEqual(tool(f, "chromium"), { kind: "runs", path: chrome, version: null }, "the browser that prints the proxy did not run");
  assert.equal(tool(f, "gh").kind, "runs");
  assert.deepEqual(ran(f, "via-proxy").attempts.map((a) => (a.kind === "failed" ? a.error : null)), Array(3).fill("curl 7: failed to connect to host"));
});

/**
 * Fake installs of the tools that write caches or state when started (R6). Each has the version file the script reads;
 * running one leaves a marker. Returns the bin folder (one link per command), the fake SDK, and what each row must say.
 * @param {string} d
 */
function fakeInstalls(d) {
  const markers = join(d, "markers");
  mkdirSync(markers, { recursive: true });
  const started = `#!/bin/sh\ntouch "${markers}/$(basename "$0")"\necho 99.99.99\n`;
  /** @type {[string, string, string, string, string][]} row id, command, program, version file, version */
  const tools = [["java", "java", "jdk/bin/java", "jdk/release", "21.0.99"], ["javac", "javac", "jdk/bin/javac", "jdk/release", "21.0.99"],
    ["gradle", "gradle", "gradle/bin/gradle", "gradle/lib", "9.9.99"], ["maven", "mvn", "maven/bin/mvn", "maven/lib", "3.9.99"],
    ["npm", "npm", "npm/bin/npm-cli.js", "npm/package.json", "10.99.0"], ["yarn", "yarn", "yarn/bin/yarn.js", "yarn/package.json", "1.99.0"],
    ["pnpm", "pnpm", "pnpm/bin/pnpm.cjs", "pnpm/package.json", "9.99.0"], ["kotlinc", "kotlinc", "kotlinc/bin/kotlinc", "kotlinc/build.txt", "2.9.99"],
    ["android-cmdline-tools", "sdkmanager", "sdk/cmdline-tools/latest/bin/sdkmanager", "sdk/cmdline-tools/latest/source.properties", "99.0"],
    ["android-platform-tools", "adb", "sdk/platform-tools/adb", "sdk/platform-tools/source.properties", "99.0.9"]];
  /** @type {Record<string, string>} */
  const files = {
    "jdk/release": 'JAVA_VERSION="21.0.99"\n', "gradle/lib/gradle-launcher-9.9.99.jar": "", "maven/lib/maven-core-3.9.99.jar": "",
    "npm/package.json": JSON.stringify({ name: "npm", version: "10.99.0" }), "yarn/package.json": JSON.stringify({ name: "yarn", version: "1.99.0" }),
    "pnpm/package.json": JSON.stringify({ name: "pnpm", version: "9.99.0" }), "kotlinc/build.txt": "2.9.99-release-1\n",
    "sdk/cmdline-tools/latest/source.properties": "Pkg.Revision=99.0\n", "sdk/platform-tools/source.properties": "Pkg.Revision=99.0.9\n",
    ...Object.fromEntries(tools.map(([, , program]) => [program, started])),
  };
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(d, rel)), { recursive: true });
    writeFileSync(join(d, rel), text);
    chmodSync(join(d, rel), 0o755);
  }
  const bin = join(d, "bin");
  mkdirSync(bin);
  for (const [, cmd, program] of tools) symlinkSync(join(d, program), join(bin, cmd));
  const expected = Object.fromEntries(tools.map(([id, cmd, program, file, version]) =>
    [id, { kind: "read", path: id.startsWith("android-") ? join(d, program) : join(bin, cmd), version, file: join(d, file) }]));
  return { bin, sdk: join(d, "sdk"), markers, expected };
}

test("R6 a full run changes nothing: no file is created, changed or removed, tools that write when started are never run, and curl reads no config file", async () => {
  assert.ok(commandPath("strace"), "strace is needed for this test");
  const d = temp("r6");
  const names = ["HOME", "TMPDIR", "XDG_CONFIG_HOME", "XDG_CACHE_HOME", "XDG_DATA_HOME", "XDG_STATE_HOME", "GRADLE_USER_HOME", "ANDROID_USER_HOME"];
  const dirs = Object.fromEntries(names.map((n) => [n, join(d, n.toLowerCase())]));
  for (const p of Object.values(dirs)) mkdirSync(p);
  // A curl config file that would make curl write a trace file if curl read it.
  const curlHome = join(d, "curl-home"), curlTrace = join(d, "curl-trace.txt");
  mkdirSync(curlHome);
  writeFileSync(join(curlHome, ".curlrc"), `--trace-ascii ${curlTrace}\n`);
  const fake = fakeInstalls(join(d, "installs"));
  const traces = join(d, "strace");
  mkdirSync(traces);
  // Every successful call that can change a file, by path or by file descriptor: -ff writes one trace per process,
  // -z keeps only calls that succeeded, -y names the file behind each descriptor. UV_USE_IO_URING=0 keeps libuv's
  // file calls as system calls, which strace sees.
  const changes = "/^(open|creat|mkdir|rmdir|rename|link|unlink|symlink|truncate|ftruncate|fallocate|chmod|fchmod|chown|fchown|lchown|utime|futimesat|setxattr|lsetxattr|fsetxattr|removexattr|lremovexattr|fremovexattr|mknod)";
  const r = await run([], { ...dirs, ...NO_PROXY, UV_USE_IO_URING: "0", CURL_HOME: curlHome, ANDROID_HOME: fake.sdk, PATH: `${fake.bin}:${process.env.PATH}`,
    FACTS_HOSTS: hostsFile([{ name: "ok", url: `${base}/ok?t=r6`, purpose: "answers 200" }]) },
  { command: "strace", prefix: ["-f", "-ff", "-qq", "-z", "-y", "-e", "signal=none", "-e", `trace=${changes}`, "-o", join(traces, "trace"), process.execPath] });
  assert.equal(r.code, 0, `exit code ${r.code}`);
  assert.equal(existsSync(curlTrace), false, "curl read a config file and wrote its trace");
  assert.deepEqual(readdirSync(fake.markers), [], "a tool that writes when started was run");
  const f = parse(r.stdout);
  for (const [id, want] of Object.entries(fake.expected)) assert.deepEqual(tool(f, id), want, `${id}: the version is not from its file`);
  assert.deepEqual(ran(f, "ok").attempts.map((a) => (a.kind === "answered" ? a.status : null)), [200, 200, 200], "the probe did not run");
  const written = readdirSync(traces).flatMap((t) => readFileSync(join(traces, t), "utf8").split("\n"))
    .filter((l) => /^[a-z_0-9]+\(/.test(l) && (!l.startsWith("open") || /O_WRONLY|O_RDWR|O_CREAT|O_TRUNC|O_APPEND/.test(l)))
    .map((l) => (l.match(/"((?:[^"\\]|\\.)*)"/) ?? l.match(/<([^>]*)>/))?.[1] ?? l)
    .filter((p) => p !== "/dev/null");
  assert.deepEqual([...new Set(written)], [], "files were created, changed or removed");
  for (const [n, p] of Object.entries(dirs)) assert.deepEqual(readdirSync(p, { recursive: true }), [], `${n} is not empty`);
});

test("R7 every row is labelled measured, documented or not measured, and the documented fact needs its platform and its public source", async () => {
  const on = await facts(["--no-network"], { CLAUDE_CODE_REMOTE: "true" });
  const off = await facts(["--no-network"], { CLAUDE_CODE_REMOTE: undefined });
  for (const f of [on, off]) {
    for (const r of rowsOf(f)) {
      assert.ok(LABELS.includes(r.label), `${r.id} label ${r.label}`);
      assert.ok(typeof r.source === "string" && r.source.length > 0, `${r.id} has no source`);
    }
  }
  const documented = rowsOf(on).filter((r) => r.label === "documented");
  assert.deepEqual(documented.map((r) => r.id), ["documented.persistence"], "the network policy is not a documented row");
  for (const r of documented) {
    assert.ok(r.source.includes("https://code.claude.com/docs/en/claude-code-on-the-web"), `${r.id} does not cite its public source`);
    assert.match(r.source, /read 2026-12-08/, r.id);
  }
  assert.deepEqual(rowsOf(off).filter((r) => r.label === "documented"), []);
  assert.equal(on.platform, "Claude Code cloud session");
  assert.equal(off.platform, "not identified");
  const md = await run(["--md", "--no-network"], { CLAUDE_CODE_REMOTE: "true" });
  const lines = md.stdout.split("\n");
  const start = lines.indexOf("| Fact | Value | Label | Source |");
  assert.ok(start >= 0, "no facts table");
  const body = lines.slice(start + 2, lines.indexOf("", start));
  assert.equal(body.length, rowsOf(on).length, "the table does not have one row per fact");
  for (const l of body) assert.ok(LABELS.includes(l.split(" | ")[2] ?? ""), `bad label cell in: ${l.slice(0, 40)}`);
});

/**
 * The Part 4 table as the spec defines it, computed from the same run's own rows: [this platform, same?] per fact.
 * @param {Run} f
 * @returns {Record<string, [string, string]>}
 */
function expectedPart4(f) {
  /** @param {string} id */
  const v = (id) => plainOf(f, id);
  /** @param {boolean} b */
  const yes = (b) => (b ? "yes" : "no");
  /** @type {[string, string]} */
  const NM = ["not measured", "not measured"];
  /** @param {Limit} l @param {number} guide @returns {[string, string]} */
  const limit = (l, guide) => (l.kind === "not measured" ? NM : [limitText(l), yes(l.kind === "limit" && l.amount === guide)]);
  /** @param {Tool} t @param {(v: string) => boolean} guide @returns {[string, string]} */
  const version = (t, guide) => (t.kind === "absent" ? ["absent", "no"] : t.version === null ? ["present, version unknown", "not measured"] : [t.version, yes(guide(t.version))]);
  /** @param {string | number | null} here @param {boolean} same @returns {[string, string]} */
  const plain = (here, same) => (here === null ? NM : [String(here), yes(same)]);
  const disk = diskOf(f, "/");
  return {
    "CPU architecture": plain(v("cpu.arch"), v("cpu.arch") === "aarch64"),
    "CPUs shown by nproc": plain(v("cpu.available"), v("cpu.available") === 16),
    "cgroup version": plain(v("cgroup.version"), v("cgroup.version") === "v2"),
    "CPU quota": limit(limitOf(f, "cgroup.cpu"), 4),
    "Memory limit": limit(limitOf(f, "cgroup.memory"), 8 * 2 ** 30),
    "Disk": disk === null ? NM : [`${(disk.totalBytes / 1e9).toFixed(1)} GB in total (/)`, yes((disk.totalBytes / 1e9).toFixed(1) === "9.8")],
    "PostgreSQL": version(tool(f, "postgres"), (x) => x.split(".")[0] === "15"),
    "/dev/kvm": plain(v("kvm"), v("kvm") === "absent"),
    "FFmpeg": version(tool(f, "ffmpeg"), (x) => x === "5.1.9"),
  };
}

/**
 * One run's Part 4 table against the spec: every fact in order, the value and comparison computed from the run's own rows,
 * and each fact's line in GUIDE.md inside Part 4, saying the guide's words.
 * @param {string} name @param {Run} f @param {string[]} order
 */
function checkPart4(name, f, order) {
  assert.deepEqual((f.part4 ?? []).map((p) => p.fact), order, name);
  const by = byFact(f);
  for (const [fact, [value, same]] of Object.entries(expectedPart4(f))) assert.deepEqual([by[fact]?.here, by[fact]?.same], [value, same], `${name}: ${fact}`);
  const guide = readFileSync(GUIDE, "utf8").split("\n");
  const first = guide.findIndex((l) => l.startsWith("# Part 4")) + 1;
  const last = guide.findIndex((l) => l.startsWith("# Part 5")) + 1;
  for (const p of f.part4) {
    const line = p.line ?? 0;
    assert.ok(line > first && line < last, `${p.fact}: line ${p.line} is outside Part 4`);
    assert.ok(p.guide.length > 3 && String(guide[line - 1]).includes(p.guide), `${p.fact}: line ${p.line} does not say "${p.guide}"`);
  }
  assert.equal(by["What persists"]?.same, "no", `${name}: what persists`);
}
/** @param {Run} f @returns {Record<string, Part4>} */
const byFact = (f) => Object.fromEntries((f.part4 ?? []).map((p) => [p.fact, p]));

test("R7 the Part 4 table lists every GUIDE Part 4 fact with its line, this platform's value and whether they match", async () => {
  const PART4 = ["CPU architecture", "CPUs shown by nproc", "cgroup version", "CPU quota", "Memory limit", "What persists", "Disk", "PostgreSQL", "/dev/kvm", "FFmpeg"];
  // The guide's own pod, as a fixture: cgroup v2, a 4-CPU quota, an 8 GiB limit, 16 CPUs in the affinity list.
  // FFmpeg is present but prints no version.
  const pod = procFixture({ mounts: [{ at: "cg2", type: "cgroup2" }], cgroup: ["0::/pod"], status: "Cpus_allowed_list:\t0-15\n",
    files: { "cg2/pod/memory.max": String(8 * 2 ** 30), "cg2/pod/cpu.max": "400000 100000" } });
  const f = await facts(["--no-network"], { CLAUDE_CODE_REMOTE: "true", FACTS_PROC: pod.proc, PATH: `${fakeTools({ ffmpeg: "exit 0" })}:${process.env.PATH}` });
  const here = await facts(["--no-network"], { CLAUDE_CODE_REMOTE: "true" });
  const pod4 = byFact(f);
  assert.deepEqual([pod4.FFmpeg?.here, pod4.FFmpeg?.same], ["present, version unknown", "not measured"], "a present FFmpeg with no version");
  assert.deepEqual(["CPUs shown by nproc", "cgroup version", "CPU quota", "Memory limit"].map((k) => pod4[k]?.same), ["yes", "yes", "yes", "yes"], "the guide's own pod");
  checkPart4("the guide's pod", f, PART4);
  checkPart4("this machine", here, PART4);
  // Off the platform, and with no FFmpeg on PATH: what persists is not measured, and FFmpeg is absent, which is not the guide's.
  const off = await facts(["--no-network"], { CLAUDE_CODE_REMOTE: undefined, PATH: dirname(process.execPath) });
  assert.equal(byFact(off)["What persists"]?.same, "not measured");
  assert.deepEqual([byFact(off).FFmpeg?.here, byFact(off).FFmpeg?.same], ["absent", "no"], "an absent FFmpeg");
  const saved = join(temp("part4"), "facts.json");
  writeFileSync(saved, JSON.stringify(f));
  const md = (await run(["--md", "--from", saved])).stdout.split("\n");
  const at = md.indexOf("| Fact | GUIDE Part 4 (line) | This platform | Same? |");
  assert.ok(at >= 0, "no Part 4 table");
  assert.deepEqual(md.slice(at + 2, at + 2 + PART4.length).map((l) => l.split(" | ")[0]?.slice(2)), PART4);
});
