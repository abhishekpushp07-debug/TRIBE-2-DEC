// @ts-check
// P001-A.A version 4e: tests for scripts/p001/platform-facts.sh (specs/P001-A.A/spec.md). Each run starts from the repository
// root with fresh HOME, CURL_HOME and TMPDIR folders. Every assertion gets only true or false and a fixed message, so a failing
// test never prints the output it searched.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { isDeepStrictEqual } from "node:util";

const temp = realpathSync(mkdtempSync(join(tmpdir(), "facts-")));
after(() => rmSync(temp, { recursive: true, force: true }));
const folder = () => mkdtempSync(join(temp, "d"));
/** A PATH that finds these shell scripts first, each written to its file and linked as its command. @param {Record<string, [string, string]>} programs command → [file, body] */
function pathWith(programs) {
  const bin = folder();
  for (const [command, [file, body]] of Object.entries(programs)) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
    symlinkSync(file, join(bin, command));
  }
  return `${bin}:${process.env.PATH}`;
}
/** Fakes, one in each section that runs a command with --no-network, that write their environment to standard error and exit with their section's code: nproc (machine) 1, awk (cgroup) 5, gh (tools) 2; and a cat that fails the same way, so the cgroup section reads each limit as "-". */
const noisy = () => pathWith({ nproc: [join(folder(), "nproc"), "env >&2\necho 99\nexit 1"], awk: [join(folder(), "awk"), "env >&2\nexit 5"], cat: [join(folder(), "cat"), "env >&2\nexit 1"],
  gh: [join(folder(), "gh"), "env >&2\nexit 2"] });
/** What noisy()'s fakes leave on standard output: nproc's, awk's and gh's exit lines, and a cgroup limit that cat cannot read. */
const ran = [/^\$ nproc\n99\n\(exit 1\)$/m, /^\$ awk .+\n\(exit 5\)$/m, /^\$ command -v gh && gh --version\n.+\n\(exit 2\)$/m, /^[\w,=]*\/[\w.]+:( -)+$/m];
/** R3's canaries: the eight proxy names, whichever this runner has, and every other proxy-named variable of the runner, the three JVM option strings, a password, a token, a key and a database URL. */
const proxies = ["http_proxy", "HTTP_PROXY", "https_proxy", "HTTPS_PROXY", "all_proxy", "ALL_PROXY", "no_proxy", "NO_PROXY"];
const canaries = { ...Object.fromEntries(proxies.concat(Object.keys(process.env).filter((k) => /proxy/i.test(k))).map((k) => [k, "CANARY-8"])), JAVA_TOOL_OPTIONS: "-Dx=CANARY-1", _JAVA_OPTIONS: "-Dx=CANARY-2",
  JDK_JAVA_OPTIONS: "-Dx=CANARY-3", CANARY_PASSWORD: "CANARY-4", CANARY_TOKEN: "CANARY-5", CANARY_KEY: "CANARY-6", DATABASE_URL: ["postgres://canary", "CANARY-7@db.invalid/a"].join(":") };
/** The tools section's commands, exactly; the PostgreSQL servers as bash expands their glob (the glob itself when none is installed). */
const pg = "/usr/lib/postgresql", servers = existsSync(pg) ? readdirSync(pg).sort().map((v) => `${pg}/${v}/bin/postgres`).filter((p) => existsSync(p)) : [];
const toolsSection = ["node", "/opt/node24/bin/node", "python3", "git", "gh", "psql", "docker", ...(servers.length ? servers : [`${pg}/*/bin/postgres`])].map((t) => `$ command -v ${t} && ${t} --version`)
  .concat("$ command -v curl && curl -q --version", "$ command -v ffmpeg && ffmpeg -version",
    ["npm", "yarn", "pnpm"].map((t) => `$ p=$(readlink -f "$(command -v ${t})") && echo "$p" && node -p 'const j = require(process.argv[1]); j.name + " " + j.version' "\${p%/*/*}/package.json"`),
    ["java", "gradle", "mvn", "kotlinc", "dockerd"].map((t) => `$ readlink -f "$(command -v ${t})"`), '$ p=$(readlink -f "$(command -v java)") && grep JAVA_VERSION= "${p%/*/*}/release"',
    '$ grep -H Pkg.Revision "${ANDROID_HOME:-$HOME/android-sdk}"/{cmdline-tools/latest,platform-tools}/source.properties', '$ ls -d "${PLAYWRIGHT_BROWSERS_PATH:-$HOME/.cache/ms-playwright}"/chromium-*/chrome-*/',
    "$ ls -l /var/run/docker.sock");
const homes = () => ({ HOME: folder(), CURL_HOME: folder(), TMPDIR: folder() });
/** @param {Record<string, string>} dirs */
const snapshot = (dirs) => Object.values(dirs).map((d) => readdirSync(d));
/** @param {string[]} args @param {Record<string, string | undefined>} env */
function run(args, env = {}) {
  const r = spawnSync("bash", ["scripts/p001/platform-facts.sh", ...args], { cwd: join(import.meta.dirname, "..", ".."), encoding: "utf8",
    timeout: 120_000, env: { ...process.env, ...homes(), ...env } });
  return { code: r.status, out: r.stdout, all: r.stdout + r.stderr, lines: r.stdout.split("\n") };
}

test("R1 any argument other than --no-network exits 2 with the usage line on standard error and nothing on standard output", () => {
  for (const args of [["--json"], ["--no-network", "--no-network"], [""], ["--"]]) {
    const r = run(args);
    assert.ok(r.code === 2 && r.out === "" && r.all === "usage: bash scripts/p001/platform-facts.sh [--no-network]\n", `${JSON.stringify(args)} is not refused with exit 2 and the usage line`);
  }
});

test("R2 the four sections in order, the machine commands as listed, the tools no other test checks, and --no-network prints the network command without running it", () => {
  const r = run(["--no-network"], { PATH: noisy() });
  const machine = ["date -u +%FT%TZ", "uname -srm", "nproc", "nproc --all", "grep MemTotal /proc/meminfo", "df -B1 --output=target,size,avail / /home/user /tmp", "grep PRETTY_NAME /etc/os-release", "ls -l /dev/kvm"];
  const tools = ["node", "/opt/node24/bin/node", "python3", "gh", "psql", "docker"].map((t) => `$ command -v ${t} && ${t} --version`).concat("$ command -v ffmpeg && ffmpeg -version",
    '$ grep -H Pkg.Revision "${ANDROID_HOME:-$HOME/android-sdk}"/{cmdline-tools/latest,platform-tools}/source.properties', '$ ls -d "${PLAYWRIGHT_BROWSERS_PATH:-$HOME/.cache/ms-playwright}"/chromium-*/chrome-*/', "$ ls -l /var/run/docker.sock");
  assert.ok(isDeepStrictEqual(r.out.match(/^## \w+/gm), ["## machine", "## cgroup", "## tools", "## network"]), "the sections are not machine, cgroup, tools and network, in that order");
  assert.ok(isDeepStrictEqual(r.out.slice(0, r.out.indexOf("\n## cgroup")).split("\n").filter((l) => l.startsWith("$ ")), machine.map((c) => `$ ${c}`)), "the machine section does not print the listed commands in order");
  assert.ok(tools.every((l) => r.lines.includes(l)) && /^\$ command -v \/usr\/lib\/postgresql\/.+\/bin\/postgres && /m.test(r.out), "a tool that R2 lists is not read");
  assert.ok(r.code === 0 && !r.lines.includes("(exit 0)") && /## network[^\n]*\n+\$ [^\n]*curl -q[\s\S]*\n\(not run: --no-network\)\n$/.test(r.out), "a command that exits 0 shows an exit line, or --no-network does not print the network command without running it");
  assert.ok(r.all === r.out, "the script writes to standard error");
  assert.ok(!/^PATH=/m.test(r.out), "a fake's standard error is printed");
  assert.ok(ran.every((e) => e.test(r.out)), "a failing command's exit line does not show its own exit code, or a cgroup limit that cannot be read is not printed as -");
});

test("R3 no value of a secret-bearing variable is printed, even when a tool writes its environment to standard error", () => {
  const r = run(["--no-network"], { ...canaries, PATH: noisy() });
  assert.ok(ran.every((e) => e.test(r.out)), "a fake that writes its environment to standard error did not run");
  assert.ok(!r.all.includes("CANARY-"), "a secret-bearing value is printed");
  const tools = r.out.slice(r.out.indexOf("\n## tools"), r.out.indexOf("\n## network")).split("\n").filter((l) => l.startsWith("$ "));
  assert.ok(isDeepStrictEqual(tools, toolsSection), "the tools section runs a command that is not listed, or leaves one out");
});

test("R4 java, gradle, mvn, kotlinc and dockerd are located, never started, and Java's version is read from its release file", () => {
  const jdk = folder(), started = join(jdk, "started"), tools = ["java", "gradle", "mvn", "kotlinc", "dockerd"];
  /** @type {Record<string, [string, string]>} */
  const programs = {};
  for (const t of tools) programs[t] = [join(jdk, "bin", t), `touch '${started}'`];
  writeFileSync(join(jdk, "release"), 'JAVA_VERSION="21.0.99"\n');
  const r = run(["--no-network"], { PATH: pathWith(programs) });
  for (const t of tools) assert.ok(r.lines.includes(join(jdk, "bin", t)), `${t} is not located`);
  assert.ok(r.lines.includes('JAVA_VERSION="21.0.99"'), "Java's version is not read from its release file");
  assert.ok(!existsSync(started), "a JVM tool or dockerd was started");
});

test("R5 npm, yarn and pnpm are never run: each line is the name and version from the package.json two folders above the command", () => {
  const lib = folder(), ran = join(lib, "ran"), touch = `touch '${ran}'`;
  const PATH = pathWith({ npm: [join(lib, "npm/bin/npm-cli.js"), touch], yarn: [join(lib, "corepack/shims/yarn"), touch], pnpm: [join(lib, "pnpm/bin/pnpm.cjs"), touch] });
  for (const [name, version] of Object.entries({ npm: "10.99.1", corepack: "7.7.7", pnpm: "9.99.2" })) writeFileSync(join(lib, name, "package.json"), JSON.stringify({ name, version }));
  const r = run(["--no-network"], { PATH });
  assert.ok(["npm 10.99.1", "corepack 7.7.7", "pnpm 9.99.2"].every((l) => r.lines.includes(l)), "a line is not the name and version of the package.json two folders above the command");
  assert.ok(!existsSync(ran), "npm, yarn or pnpm was run");
});

test("R6 curl reads no config file, and HOME, CURL_HOME and TMPDIR stay as they were", () => {
  const dirs = homes(), out = folder();
  for (const d of [dirs.HOME, dirs.CURL_HOME]) writeFileSync(join(d, ".curlrc"), `--stderr "${join(out, "stderr")}"\n--trace-ascii "${join(out, "trace")}"\n`);
  const r = run(["--no-network"], dirs);
  assert.ok(r.lines.some((l) => l.startsWith("curl ")), "curl's version was not read");
  assert.ok(isDeepStrictEqual(snapshot({ ...dirs, out }), [[".curlrc"], [".curlrc"], [], []]), "a file was created");
});

/** Derive expected mount and limit lines independently of the reporter.
 * @param {string} cgroup
 */
function liveLimits(cgroup) {
  const limits = [];
  for (const row of cgroup.trimEnd().split("\n")) {
    const [, controller, path] = row.match(/^\d+:([^:]*):(.*)$/) ?? [];
    assert.ok(controller !== undefined && path !== undefined, "invalid cgroup entry");
    const mount = join("/sys/fs/cgroup", controller);
    const files = controller ? ["memory.limit_in_bytes", "cpu.cfs_quota_us", "cpu.cfs_period_us"] : ["memory.max", "cpu.max"];
    for (const file of files) {
      let dir = join(mount, path);
      if (!existsSync(join(dir, file))) continue;
      const values = [];
      while (dir === mount || dir.startsWith(mount + "/")) {
        const entry = join(dir, file);
        values.push(existsSync(entry) ? readFileSync(entry, "utf8").trim() : "-");
        dir = dirname(dir);
      }
      limits.push(`${controller}/${file}: ${values.join(" ")}`);
    }
  }
  return limits;
}

// Feed the real script a nested hierarchy without changing the host's cgroup.
function checkNestedLimits() {
  const root = folder();
  const leaf = "fixture-leaf";
  const hierarchy = join(root, "hierarchy");
  writeFileSync(hierarchy, `2:memory:/${leaf}\n1:cpu:/${leaf}\n0::/\n`);
  for (const controller of ["memory", "cpu"]) mkdirSync(join(root, controller, leaf), { recursive: true });
  writeFileSync(join(root, "memory", leaf, "memory.limit_in_bytes"), "1024");
  writeFileSync(join(root, "memory", "memory.limit_in_bytes"), "2048");
  writeFileSync(join(root, "cpu", leaf, "cpu.cfs_quota_us"), "40000");
  writeFileSync(join(root, "cpu", leaf, "cpu.cfs_period_us"), "100000");
  writeFileSync(join(root, "memory.max"), "max");
  writeFileSync(join(root, "cpu.max"), "max 100000");
  const script = readFileSync(join(import.meta.dirname, "../p001/platform-facts.sh"), "utf8")
    .replaceAll("/sys/fs/cgroup", root).replaceAll("/proc/self/cgroup", hierarchy);
  const r = spawnSync("bash", ["-s", "--", "--no-network"], { input: script, encoding: "utf8", timeout: 120_000 });
  assert.ok(r.status === 0 && !r.stdout.includes(leaf), "the fixture failed or exposed a cgroup path");
  const expected = ["memory/memory.limit_in_bytes: 1024 2048", "cpu/cpu.cfs_quota_us: 40000 -",
    "cpu/cpu.cfs_period_us: 100000 -", "/memory.max: max", "/cpu.max: max 100000"];
  assert.ok(isDeepStrictEqual(r.stdout.split("\n").filter((l) => /^[\w,=]*\/[\w.]+: /.test(l)), expected),
    "the reporter must retain each limit in order, even with a missing parent file");
}

test("R7 the cgroup mounts and each v1 limit file from this process's own cgroup up to its mount point are printed, and no cgroup path or UUID appears", () => {
  const r = run(["--no-network"]);
  const cgroup = readFileSync("/proc/self/cgroup", "utf8");
  const mounts = readFileSync("/proc/self/mountinfo", "utf8").split("\n")
    .filter((line) => / - cgroup2? /.test(line))
    .map((line) => line.split(" ")[4] + " " + line.split(" - ")[1]?.split(" ")[0]);
  const limits = liveLimits(cgroup);
  assert.ok(mounts.length > 0 && isDeepStrictEqual(r.lines.filter((l) => / cgroup2?$/.test(l)), mounts),
    "a cgroup mount is not printed with its type");
  assert.ok(limits.length > 0 && isDeepStrictEqual(r.lines.filter((l) => /^[\w,=]*\/[\w.]+: /.test(l)), limits),
    "a live cgroup limit is missing, out of order or unexpected");
  checkNestedLimits();
  // Path parts of 8 or more characters: identifiers are long, and a short part such as "user" can appear for other reasons.
  const parts = cgroup.split("\n").flatMap((l) => l.split(":").slice(2).join(":").split("/")).filter((s) => s.length >= 8);
  assert.ok(!parts.some((s) => r.out.includes(s)), "a cgroup path is printed");
  assert.ok(!/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/i.test(r.out), "a UUID is printed");
});

test("R9 a tool that hangs is killed with its process group after 20 s, and the run goes on to the end", () => {
  const started = Date.now();
  const r = run(["--no-network"], { PATH: pathWith({ git: [join(folder(), "git"), "trap '' TERM\nsleep 100 &\nsleep 100"] }) });
  const seconds = (Date.now() - started) / 1000;
  assert.ok(/^\$ command -v git && git --version\n.+\n\(exit 137\)$/m.test(r.out), "the hung git was not killed");
  assert.ok(seconds >= 20 && seconds < 40, "the hung git was not killed after 20 s");
  assert.ok(/\(not run: --no-network\)\n$/.test(r.out), "the run did not go on to the end");
});

test("R10 a bare run probes 13 URLs 3 times each with curl -q, -L, -r 0-0 and a 10 s limit, Google's Maven Central mirror among them, and only the network section has a deadline other than 20 s: 120 s", () => {
  const log = join(folder(), "deadlines"), tmps = join(folder(), "tmpdirs"), dirs = homes();
  const r = run([], { ...canaries, ...dirs, PATH: pathWith({ curl: [join(folder(), "curl"), `env >&2\necho "$TMPDIR" >> '${tmps}'\nprintf "%s\\n" "curl $*"`], timeout: [join(folder(), "timeout"), `echo "$3" >> '${log}'\nexec /usr/bin/timeout "$@"`] }) });
  const calls = r.lines.filter((l) => l.startsWith("curl "));
  const probe = "curl -q -o /dev/null -L -r 0-0 --max-time 10 -w %{url} %{http_code} %{exitcode} %{time_total}\\n https://";
  assert.ok(r.code === 0 && calls.length === 40, "a bare run does not read curl's version and probe 13 URLs 3 times each");
  assert.ok(!r.all.includes("CANARY-"), "a bare run prints curl's standard error or a secret-bearing value");
  assert.ok(isDeepStrictEqual(snapshot(dirs), [[], [], []]), "a bare run writes in HOME, CURL_HOME or TMPDIR");
  assert.ok(isDeepStrictEqual([...new Set(readFileSync(tmps, "utf8").split("\n").slice(0, -1))], [dirs.TMPDIR]), "curl does not run with the TMPDIR whose listing is checked");
  assert.ok(calls.every((l) => l.startsWith("curl -q ")), "a curl call does not start with -q");
  assert.ok(calls.slice(1).every((l) => l.startsWith(probe) && !l.slice(probe.length).includes(" ")), "a probe does not follow redirects, ask for the first byte within 10 s and print the URL, status, exit code and time, or gives curl anything after its URL");
  assert.ok(["maven-central.storage-download.googleapis.com", "github.com"].every((h) => calls.some((l) => l.includes(` https://${h}/`))), "Google's Maven Central mirror (D-158) or GitHub's release downloads (D-159) are not probed");
  assert.ok(isDeepStrictEqual(readFileSync(log, "utf8").split("\n").filter((d) => d !== "" && d !== "20"), ["120"]) , "the network section is not killed after 120 s, or another command not after 20 s");
  assert.ok(r.out.includes("killed at 120 s\n\n$ probe() { "), "the network section's header does not name 120 s, or a bare run does not print the network command after it");
  const printed = r.out.slice(r.out.indexOf("\n$ probe() { "), r.out.indexOf("\ncurl -q -o "));
  assert.ok(calls.slice(1).every((l) => printed.includes(l.slice(l.lastIndexOf(" ") + 1))), "the printed network command leaves out a URL it downloads from");
});
