// P001-A.A: the platform-facts command reports every required fact, never leaks a secret, and changes nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..");
const SCRIPT = join(ROOT, "scripts", "p001", "platform-facts.mjs");
const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: ROOT, encoding: "utf8", timeout: 120000 });

const TOOLS = ["node", "node24", "npm", "yarn", "pnpm", "java", "javac", "gradle", "maven", "kotlinc", "sdkmanager", "adb",
  "psql", "postgres", "ffmpeg", "python3", "docker", "dockerDaemon", "chromium", "git", "gh"];
const HOSTS = ["registry.npmjs.org", "repo.maven.apache.org", "maven-central.storage-download.googleapis.com", "maven.google.com",
  "dl.google.com", "services.gradle.org", "plugins.gradle.org", "github.com", "github.com/third-party", "api.github.com",
  "registry-1.docker.io", "archive.ubuntu.com", "pypi.org"];

test("R1 --json prints one JSON document with the required top-level facts", () => {
  const r = run("--json", "--no-network");
  assert.equal(r.status, 0, r.stderr);
  const f = JSON.parse(r.stdout);
  for (const k of ["measuredAt", "cpu", "memory", "disk", "os", "kvm", "tools", "env", "network"]) assert.ok(k in f, `missing ${k}`);
  assert.match(f.measuredAt, /^\d{4}-\d{2}-\d{2}T/);
});

test("R2 CPU, memory, disk, OS and KVM facts are present and typed", () => {
  const f = JSON.parse(run("--json", "--no-network").stdout);
  assert.equal(typeof f.cpu.arch, "string");
  assert.ok(Number.isInteger(f.cpu.logical) && f.cpu.logical > 0);
  assert.ok("quota" in f.cpu && "quotaCpus" in f.cpu);
  assert.ok("limitBytes" in f.memory && "totalBytes" in f.memory);
  for (const p of ["/", "/home/user", "/tmp"]) assert.ok(f.disk.some((d) => d.path === p), `disk ${p}`);
  assert.equal(typeof f.os.prettyName, "string");
  assert.equal(typeof f.os.kernel, "string");
  assert.equal(typeof f.kvm, "boolean");
});

test("R3 every required tool is reported with present, version and path", () => {
  const f = JSON.parse(run("--json", "--no-network").stdout);
  for (const t of TOOLS) {
    assert.ok(t in f.tools, `tool ${t}`);
    assert.equal(typeof f.tools[t].present, "boolean", `${t}.present`);
    if (f.tools[t].present) assert.equal(typeof f.tools[t].version, "string", `${t}.version`);
  }
});

test("R4 every required host is listed; --no-network marks the probes skipped", () => {
  const f = JSON.parse(run("--json", "--no-network").stdout);
  for (const h of HOSTS) {
    const p = f.network.find((n) => n.host === h);
    assert.ok(p, `host ${h}`);
    assert.equal(p.skipped, true);
    assert.deepEqual(p.statuses, []);
  }
});

test("R5 no environment value, token or key is printed; env reports only whether names are set", () => {
  const out = run("--json", "--no-network").stdout + run("--md", "--no-network").stdout;
  assert.doesNotMatch(out, /gh[pousr]_[A-Za-z0-9]{20,}|github_pat_|sk-[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN/);
  assert.doesNotMatch(out, /proxyHost|trustStore|JAVA_TOOL_OPTIONS=|HTTPS_PROXY=/i);
  const f = JSON.parse(run("--json", "--no-network").stdout);
  for (const [k, v] of Object.entries(f.env)) assert.equal(typeof v, "boolean", `env ${k} must be a boolean`);
});

test("R6 --md prints a Markdown table, and two runs give the same shape", () => {
  const md = run("--md", "--no-network");
  assert.equal(md.status, 0, md.stderr);
  assert.match(md.stdout, /^\| Fact \| Value \| Label \|/m);
  const a = JSON.parse(run("--json", "--no-network").stdout), b = JSON.parse(run("--json", "--no-network").stdout);
  assert.deepEqual(Object.keys(a.tools).sort(), Object.keys(b.tools).sort());
  assert.deepEqual(a.network.map((n) => n.host), b.network.map((n) => n.host));
});

test("R7 every fact row in the Markdown output carries a measured or documented label", () => {
  const rows = run("--md", "--no-network").stdout.split("\n").filter((l) => l.startsWith("| ") && !l.startsWith("| Fact") && !l.startsWith("|---"));
  assert.ok(rows.length >= 30, `only ${rows.length} rows`);
  for (const r of rows) assert.match(r, /\| (measured|documented|skipped) \|$/, r);
});
