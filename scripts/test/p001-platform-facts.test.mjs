// @ts-check
// P001-A.A version 4: tests for scripts/p001/platform-facts.sh (specs/P001-A.A/spec.md). Every run uses --no-network, from the
// repository root, with fresh HOME, CURL_HOME and TMPDIR folders; a test changes only those, PATH and the variables it checks.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";

const temp = realpathSync(mkdtempSync(join(tmpdir(), "facts-")));
after(() => rmSync(temp, { recursive: true, force: true }));
const folder = () => mkdtempSync(join(temp, "d"));
/** A PATH that finds these shell scripts first, each written to its file and linked as its command. @param {Record<string, string[]>} programs command → [file, body] */
function pathWith(programs) {
  const bin = folder();
  for (const [command, [file = "", body = ""]] of Object.entries(programs)) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
    symlinkSync(file, join(bin, command));
  }
  return `${bin}:${process.env.PATH}`;
}
/** @param {string[]} args @param {Record<string, string | undefined>} env */
function run(args, env = {}) {
  const r = spawnSync("bash", ["scripts/p001/platform-facts.sh", ...args], { cwd: join(import.meta.dirname, "..", ".."), encoding: "utf8",
    timeout: 120_000, env: { ...process.env, HOME: folder(), CURL_HOME: folder(), TMPDIR: folder(), ...env } });
  return { code: r.status, out: r.stdout, all: r.stdout + r.stderr, lines: r.stdout.split("\n") };
}

test("R1 any argument other than --no-network exits 2 with the usage line on standard error and nothing on standard output", () => {
  for (const args of [["--json"], ["--no-network", "--no-network"], [""], ["--"]]) {
    const r = run(args);
    assert.deepEqual([r.code, r.out, r.all], [2, "", "usage: bash scripts/p001/platform-facts.sh [--no-network]\n"], JSON.stringify(args));
  }
});

test("R2 every section is present, and --no-network prints the network command without running it", () => {
  const r = run(["--no-network"]);
  assert.deepEqual(r.out.match(/^## \w+/gm), ["## machine", "## cgroup", "## tools", "## environment", "## network"]);
  assert.match(r.out, /## network[^\n]*\n+\$ [^\n]*curl -q[\s\S]*\n\(not run: --no-network\)\n$/);
  assert.equal(r.code, 0);
});

test("R3 no value of a secret-bearing variable is printed, even when a tool writes its environment to standard error", () => {
  const proxy = "http://canary:CANARY-4@127.0.0.1:9";
  const r = run(["--no-network"], { JAVA_TOOL_OPTIONS: "-Dx=CANARY-1", _JAVA_OPTIONS: "-Dx=CANARY-2", JDK_JAVA_OPTIONS: "-Dx=CANARY-3",
    HTTPS_PROXY: proxy, https_proxy: proxy, CANARY_TOKEN: "CANARY-5", CANARY_KEY: "CANARY-6", DATABASE_URL: ["postgres://canary", "CANARY-7@db.invalid/a"].join(":"),
    PATH: pathWith({ gh: [join(folder(), "gh"), "env >&2\necho gh version 9.9.9"] }) });
  assert.ok(r.lines.includes("gh version 9.9.9"), "the tool that writes its environment to standard error did not run");
  assert.doesNotMatch(r.all, /CANARY-/, "a secret-bearing value is printed");
});

test("R4 java, javac, gradle, mvn and kotlinc are located, never started, and Java's version is read from its release file", () => {
  const jdk = folder(), started = join(jdk, "started"), tools = ["java", "javac", "gradle", "mvn", "kotlinc"];
  /** @type {Record<string, string[]>} */
  const programs = {};
  for (const t of tools) programs[t] = [join(jdk, "bin", t), `touch ${started}`];
  writeFileSync(join(jdk, "release"), 'JAVA_VERSION="21.0.99"\n');
  const r = run(["--no-network"], { PATH: pathWith(programs) });
  for (const t of tools) assert.ok(r.lines.includes(join(jdk, "bin", t)), `${t} is not located`);
  assert.ok(r.lines.includes('JAVA_VERSION="21.0.99"'), "Java's version is not read from its release file");
  assert.equal(existsSync(started), false, "a JVM tool was started");
});

test("R5 npm, yarn and pnpm are never run: each version comes from the tool's own package.json, and another package's is named, not used", () => {
  const lib = folder(), ran = join(lib, "ran"), touch = `touch ${ran}`;
  const PATH = pathWith({ npm: [join(lib, "npm/bin/npm-cli.js"), touch], yarn: [join(lib, "corepack/shims/yarn"), touch], pnpm: [join(lib, "pnpm/bin/pnpm.cjs"), touch] });
  for (const [name = "", version] of [["npm", "10.99.1"], ["corepack", "7.7.7"], ["pnpm", "9.99.2"]]) writeFileSync(join(lib, name, "package.json"), JSON.stringify({ name, version }));
  const r = run(["--no-network"], { PATH });
  assert.ok(r.lines.includes("10.99.1") && r.lines.includes("9.99.2"), "npm's or pnpm's version is not read from its package.json");
  assert.ok(r.lines.includes("package.json of corepack") && !r.lines.includes("7.7.7"), "a corepack shim's version is reported as yarn's");
  assert.equal(existsSync(ran), false, "npm, yarn or pnpm was run");
});

test("R6 a run creates no file: curl reads no config file, every curl command starts with -q, and HOME, CURL_HOME and TMPDIR stay as they were", () => {
  const home = folder(), curlHome = folder(), tmp = folder(), out = folder();
  for (const d of [home, curlHome]) writeFileSync(join(d, ".curlrc"), `--stderr ${join(out, "stderr")}\n--trace-ascii ${join(out, "trace")}\n`);
  const r = run(["--no-network"], { HOME: home, CURL_HOME: curlHome, TMPDIR: tmp });
  assert.ok(r.lines.some((l) => l.startsWith("curl ")), "curl's version was not read");
  assert.deepEqual([home, curlHome, tmp, out].map((d) => readdirSync(d)), [[".curlrc"], [".curlrc"], [], []], "a file was created");
  assert.equal(r.out.match(/\bcurl -(?!q )/g), null, "a curl command does not start with -q");
});

test("R7 each cgroup limit is printed from this process's own cgroup up to its mount point, and no cgroup path or UUID appears", () => {
  const r = run(["--no-network"]);
  const cgroup = readFileSync("/proc/self/cgroup", "utf8"), values = [];
  for (let d = `/sys/fs/cgroup/memory${cgroup.match(/^\d+:memory:(.*)$/m)?.[1] ?? ""}`.replace(/\/$/, ""); d.startsWith("/sys/fs/cgroup/memory"); d = dirname(d)) {
    values.push(readFileSync(join(d, "memory.limit_in_bytes"), "utf8").trim());
  }
  assert.ok(r.lines.includes(`memory/memory.limit_in_bytes: ${values.join(" ")}`), "the memory limit is not printed from the process's own cgroup up");
  // Path parts of 8 or more characters: identifiers are long, and a short part such as "user" can appear for other reasons.
  const parts = cgroup.split("\n").flatMap((l) => l.split(":").slice(2).join(":").split("/")).filter((s) => s.length >= 8);
  assert.ok(!parts.some((s) => r.out.includes(s)), "a cgroup path is printed");
  assert.doesNotMatch(r.out, /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/i, "a UUID is printed");
});

test("R8 environment rows say set or not set, and a variable set to an empty value is set", () => {
  const r = run(["--no-network"], { CI: "", DATABASE_URL: "x", GRADLE_USER_HOME: undefined });
  for (const row of ["CI: set", "DATABASE_URL: set", "GRADLE_USER_HOME: not set"]) assert.ok(r.lines.includes(row), `no row "${row}"`);
});

test("R9 a tool that hangs is killed with its process group after 20 s, and the run goes on to the end", () => {
  const started = Date.now();
  const r = run(["--no-network"], { PATH: pathWith({ git: [join(folder(), "git"), "trap '' TERM\nsleep 100 &\nsleep 100"] }) });
  const seconds = (Date.now() - started) / 1000;
  assert.match(r.out, /^\$ command -v git && git --version\n.+\n\(exit 137\)$/m, "the hung git was not killed");
  assert.ok(seconds >= 20 && seconds < 60, `the run took ${seconds} s`);
  assert.match(r.out, /\(not run: --no-network\)\n$/, "the run did not go on to the end");
});

test("R10 the printed probe command follows redirects and asks for the first byte only", () => {
  assert.match(run(["--no-network"]).out, /\bcurl -q -o \/dev\/null -L -r 0-0 /, "a probe does not follow redirects, or asks for more than the first byte");
});
