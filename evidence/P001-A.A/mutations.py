# P001-A.A planted defects (version 3). Each defect is one or more text replacements in scripts/p001/platform-facts.mjs.
# For each defect the script is changed, the whole test file runs, and the script is restored before the next defect.
# CAUGHT means at least one test failed. Run it only in a throwaway git worktree: it edits the script in place.
#   python3 evidence/P001-A.A/mutations.py --check          every replacement is unique and every mutant parses
#   python3 evidence/P001-A.A/mutations.py <output file>    run every defect and write one line per defect
import os, re, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts/p001/platform-facts.mjs"
TEST = "scripts/test/p001-platform-facts.test.mjs"

# (name, requirement, [(old, new), ...]). "v2" marks the 21 defects of version 2's list, rewritten for version 3's code;
# "survivor" marks the 7 defects the review of version 2 showed surviving (the v2 period is the cpu.max form of the first).
M = [
 # --- version 2's list, rewritten for version 3 ---
 ("v2: cgroup: the process's own level instead of the smallest", "R2",
  [('if (typeof amount === "number" && (best.kind !== "limit" || amount < best.amount))', 'if (typeof amount === "number" && best.kind !== "limit")')]),
 ("v2: cgroup: 2^62 and above read as a real limit", "R2",
  [('return t === "max" || n >= 2 ** 62 ? null', 'return t === "max" ? null')]),
 ("v2: cgroup: no readable file reported as no limit", "R2",
  [("  });\n  return best;\n}", '  });\n  return best.kind === "not measured" ? { kind: "no limit", file, level: 0 } : best;\n}')]),
 ("v2: cgroup: the mount's root is not taken off the path", "R2",
  [("? { m, inside } : null;", "? { m, inside: path ?? \"\" } : null;")]),
 ("v2: cgroup: a path outside the mount's root is read anyway", "R2",
  [('return m && inside.split("/")[0] !== ".." ? { m, inside } : null;', 'return m && path !== undefined ? { m, inside } : null;'),
   ("    if (d === cg.m.at) return", "    if (d === cg.m.at || d === dirname(d)) return")]),
 ("v2: cgroup: hybrid reported as v1", "R2",
  [('return v1 && v2 ? "hybrid" : v1 ? "v1"', 'return v1 ? "v1"')]),
 ("v2: tool: raw first line shown when no version matches", "R3",
  [('version: match(r.stdout, re) }', 'version: match(r.stdout, re) ?? r.stdout.split("\\n")[0] ?? null }')]),
 ("v2: tool: java is run instead of read from its release file", "R6",
  [('{ id: "java", find: () => which("java"), reader: { how: "text", at: "../../release", re: JAVA } },',
    '{ id: "java", find: () => which("java"), reader: { how: "run", args: ["-version"], re: /version "([^"]+)"/ } },')]),
 ("v2: tool: npm is run instead of read from its package.json", "R6",
  [('{ id: "npm", find: () => which("npm"), reader: { how: "package", at: "../../package.json", name: "npm" } },',
    '{ id: "npm", find: () => which("npm"), reader: version("") },')]),
 ("v2: tool: realpath reported instead of the PATH entry", "R3",
  [("    const path = find();", "    const path = ((p) => p && real(p))(find());")]),
 ("v2: probe: curl's own message shown on failure", "R4, R5",
  [('["-q", "-s", "-o"', '["-q", "-sS", "--stderr", "-", "-o"'),
   ('`curl ${r.code}: ${CURL[r.code] ?? "other error"}`', '`curl ${r.code}: ${r.stdout.trim()}`')]),
 ("v2: probe: median takes the upper middle value", "R4",
  [("s.length % 2 ? s[m] ?? null : ((s[m - 1] ?? 0) + (s[m] ?? 0)) / 2", "s[m] ?? null")]),
 ("v2: probe: no deadline per attempt", "R4",
  [('"--max-time", left.toFixed(1)', '"--max-time", "10"')]),
 ("v2: probe: scheme always HTTPS", "R4",
  [("${new URL(url).protocol.slice(0, -1).toUpperCase()} ${name}", "HTTPS ${name}")]),
 ("v2: probe: run even without curl", "R4",
  [('const curl = which("curl"),', 'const curl = which("curl") ?? "curl",')]),
 ("v2: env: the value is shown instead of whether it is set", "R5",
  [('process.env[n] ? "set" : "not set"', 'process.env[n] ?? "not set"')]),
 ("v2: documented: shown on every platform", "R7",
  [('onPlatform = process.env.CLAUDE_CODE_REMOTE === "true";', "onPlatform = true;")]),
 ("v2: part4: the line number is off by one", "R7",
  [("return i < 0 ? null : i + 1;", "return i < 0 ? null : i;")]),
 ("v2: part4: memory compared as RAM, not as the limit", "R7",
  [('limitHere(limitOf("cgroup.memory"), 8 * 2 ** 30)', 'limitHere({ kind: "limit", amount: os.totalmem(), unit: "bytes", file: "RAM", level: 0 }, 8 * 2 ** 30)')]),
 ("v2: flags: unknown flags ignored", "R1",
  [('from: { type: "string" } } }).values;', 'from: { type: "string" } }, strict: false }).values;')]),
 ("v2: flags: --from measures again instead of rendering the saved run", "R1",
  [("process.stdout.write(markdown(run));", "process.stdout.write(markdown(await measure([], false)));")]),
 # --- the review of version 2: defects that survived its tests ---
 ("survivor: cgroup v1: the CPU period fixed at 100000", "R2",
  [('read(join(dir, "cpu.cfs_period_us"))?.trim()', '"100000"')]),
 ("survivor: cgroup v2: the cpu.max period fixed at 100000", "R2",
  [('(read(join(dir, file)) ?? "").trim().split(" ")', '[(read(join(dir, file)) ?? "").trim().split(" ")[0], "100000"]')]),
 ("survivor: probe: the deadline counted per host", "R4",
  [("await probe(curl, url, deadline)", "await probe(curl, url, Date.now() + 1000 * seam.deadlineSeconds)")]),
 ("survivor: tool: npm's package.json read one folder too shallow", "R3, R6",
  [('reader: { how: "package", at: "../../package.json", name: "npm" }', 'reader: { how: "package", at: "../package.json", name: "npm" }')]),
 ("survivor: tool: Gradle's lib folder read one folder too shallow", "R3, R6",
  [('reader: { how: "names", at: "../../lib", re: new RegExp(`^gradle-launcher-', 'reader: { how: "names", at: "../lib", re: new RegExp(`^gradle-launcher-')]),
 ("survivor: part4: the CPU quota always the same", "R7",
  [('limitHere(limitOf("cgroup.cpu"), 4)]', '{ ...limitHere(limitOf("cgroup.cpu"), 4), same: "yes" }]')]),
 ("survivor: part4: the CPU quota value replaced by 4 CPUs", "R7",
  [('limitHere(limitOf("cgroup.cpu"), 4)]', '{ ...limitHere(limitOf("cgroup.cpu"), 4), here: "4 CPUs" }]')]),
 ("survivor: part4: the disk always the same", "R7",
  [('same: yes(gb === "9.8") }', 'same: "yes" }')]),
 # --- version 3's new and changed requirements ---
 ("R1: --json accepted", "R1",
  [('options: { md: { type: "boolean" },', 'options: { json: { type: "boolean" }, md: { type: "boolean" },')]),
 ("R1: a stray word accepted", "R1",
  [('from: { type: "string" } } }).values;', 'from: { type: "string" } }, allowPositionals: true }).values;')]),
 ("R1: an empty --from measures", "R1",
  [("if (opts.from === undefined) {", "if (!opts.from) {")]),
 ("R1: --from without --md accepted", "R1",
  [('const run = opts.md && !opts["no-network"] ?', 'const run = !opts["no-network"] ?')]),
 ("R1: --no-network accepted with --from", "R1",
  [('const run = opts.md && !opts["no-network"] ?', 'const run = opts.md ?')]),
 ("R1: a saved file that is not a run accepted", "R1",
  [("return Array.isArray(f?.facts) && Array.isArray(f?.part4) ? f : null;", "return f;")]),
 ("R2 machine: the CPU architecture from os.arch()", "R2",
  [('plain("cpu.arch", "CPU architecture", os.machine(),', 'plain("cpu.arch", "CPU architecture", os.arch(),')]),
 ("R2 machine: the kernel from os.version()", "R2",
  [('plain("os.kernel", "Kernel", os.release(),', 'plain("os.kernel", "Kernel", os.version(),')]),
 ("R2 machine: free memory reported as the machine's memory", "R2",
  [('{ kind: "memory", value: os.totalmem() }', '{ kind: "memory", value: os.freemem() }')]),
 ("R2 machine: the free space reported as the disk size", "R2",
  [("totalBytes: s.blocks * s.bsize", "totalBytes: s.bavail * s.bsize")]),
 ("R2 machine: the logical CPU count off by one", "R2",
  [('plain("cpu.logical", "Logical CPUs online", os.cpus().length,', 'plain("cpu.logical", "Logical CPUs online", os.cpus().length + 1,')]),
 ("R2: the nproc row from os.availableParallelism(), which applies the CPU quota", "R2",
  [('affinity(read(join(PROC, "self", "status"))), "/proc/self/status (Cpus_allowed_list)"', 'os.availableParallelism(), "/proc/self/status (Cpus_allowed_list)"')]),
 ("R2: the affinity list's ranges counted as single CPUs", "R2",
  [("sum + b - a + 1", "sum + 1")]),
 ("R2: a limit names its file by its full path", "R2",
  [('unit: memory ? "bytes" : "CPUs", file, level }', 'unit: memory ? "bytes" : "CPUs", file: join(dir, file), level }')]),
 ("R2: a limit's level counted from the mount instead of the process's cgroup", "R2",
  [("dirs.forEach((dir, level) => {", "dirs.reverse().forEach((dir, level) => {")]),
 ("R2: the mount point not resolved, so a trailing slash is never met", "R2",
  [("at: resolve(unescape(at))", "at: unescape(at)"),
   ("    if (d === cg.m.at) return", "    if (d === cg.m.at || d === dirname(d)) return")]),
 ("R2: the mount point not resolved: with a trailing slash the walk never ends", "R2",
  [("at: resolve(unescape(at))", "at: unescape(at)")]),
 ("R2: a malformed mountinfo line not skipped", "R2",
  [("if (at === undefined || options === undefined) return [];", "")]),
 ("R2: a malformed cgroup line not skipped", "R2",
  [(".filter((f) => f.length >= 3)", "")]),
 ("R2: mountinfo escapes not decoded in the mount point", "R2",
  [("at: resolve(unescape(at))", "at: resolve(at)")]),
 ("R2: mountinfo escapes not decoded in the root", "R2",
  [("root: unescape(root)", "root")]),
 ("R3: a tool's standard error read with its standard output", "R3",
  [('stdio: ["ignore", "pipe", "ignore"]', 'stdio: ["ignore", "pipe", "pipe"]'),
   ("child.stdout.on(\"data\", (d) => (stdout += d));", "child.stdout.on(\"data\", (d) => (stdout += d));\n    child.stderr?.on(\"data\", (d) => (stdout += d));")]),
 ("R3: a failing tool reported as running", "R3",
  [("return r.code === 0 ? {", "return r.code !== -1 ? {")]),
 ("R3: Chromium's version pattern not anchored", "R3, R5",
  [("re: /^(?:Chromium|Google Chrome for Testing) (\\d+(?:\\.\\d+){3})/", "re: /(\\d+(?:\\.\\d+){3})/")]),
 ("R3: Chromium's default folder not searched", "R3",
  [('process.env.PLAYWRIGHT_BROWSERS_PATH || join(os.homedir(), ".cache", "ms-playwright")', 'process.env.PLAYWRIGHT_BROWSERS_PATH || "/opt/pw-browsers"')]),
 ("R3: PLAYWRIGHT_BROWSERS_PATH ignored", "R3",
  [('process.env.PLAYWRIGHT_BROWSERS_PATH || join(os.homedir(), ".cache", "ms-playwright")', 'join(os.homedir(), ".cache", "ms-playwright")')]),
 ("R3: the oldest browser folder chosen", "R3",
  [('.sort((a, b) => b.localeCompare(a, "en", { numeric: true }))', '.sort((a, b) => a.localeCompare(b, "en", { numeric: true }))')]),
 ("R3: the Docker daemon present when only the client exists", "R3",
  [('find: () => (existsSync(DOCKER_SOCKET) ? DOCKER_SOCKET : which("dockerd"))', 'find: () => which("docker")')]),
 ("R3: dockerd run for the daemon's version", "R3",
  [('reader: { how: "client" } },', 'reader: version("Docker version ") },')]),
 ("R3: ANDROID_HOME ignored", "R3, R6",
  [('const SDK = process.env.ANDROID_HOME || join(os.homedir(), "android-sdk");', 'const SDK = join(os.homedir(), "android-sdk");')]),
 ("R6: the Kotlin compiler run for its version", "R6",
  [('reader: { how: "text", at: "../../build.txt", re: new RegExp(`^${SEMVER}`) }', 'reader: version("info: kotlinc-jvm ")')]),
 ("R6: sdkmanager run for its version", "R6",
  [('reader: { how: "text", at: "../../source.properties", re: REVISION } },', 'reader: { how: "run", args: ["--version"], re: new RegExp(`^${SEMVER}`) } },')]),
 ("R6: adb run for its version", "R6",
  [('reader: { how: "text", at: "../source.properties", re: REVISION } },', 'reader: version("Android Debug Bridge version ") },')]),
 ("R6: curl reads its config file (-q removed)", "R4, R6",
  [('["-q", "-s", "-o"', '["-s", "-o"')]),
 ("R6: a file's times changed during the run", "R6",
  [("import { accessSync, constants,", "import { utimesSync, accessSync, constants,"),
   ("const measuredAt = new Date().toISOString(),", "const measuredAt = (utimesSync(GUIDE, new Date(0), new Date(0)), new Date().toISOString()),")]),
 ("R6: a file's mode changed during the run", "R6",
  [("import { accessSync, constants,", "import { chmodSync, accessSync, constants,"),
   ("const measuredAt = new Date().toISOString(),", "const measuredAt = (chmodSync(GUIDE, 0o644), new Date().toISOString()),")]),
 ("R6: a cache file written in the temporary folder", "R6",
  [("import { accessSync, constants,", "import { writeFileSync, accessSync, constants,"),
   ("const measuredAt = new Date().toISOString(),", "const measuredAt = (writeFileSync(join(os.tmpdir(), \"facts-cache\"), \"x\"), new Date().toISOString()),")]),
 ("R4: curl exit 56 named connection reset", "R4",
  [('56: "failure in receiving network data"', '56: "connection reset"')]),
 ("R4: an exit code outside the table gets no name", "R4",
  [('`curl ${r.code}: ${CURL[r.code] ?? "other error"}`', '`curl ${r.code}${CURL[r.code] ? `: ${CURL[r.code]}` : ""}`')]),
 ("R4: a probe whose attempts the deadline all skipped stays measured", "R4, R7",
  [('  if (attempts.every((a) => a.kind === "skipped")) return { kind: "not run", url, note: "not run: deadline" };\n', "")]),
 ("R4: an attempt runs past the deadline", "R4",
  [("Math.min(10000, deadline - Date.now())", "10000")]),
 ("R4: the attempts not counted when answered", "R4",
  [("answered: answered.length,", "answered: attempts.length,")]),
 ("R7: a row with no value labelled measured", "R7",
  [("measured = v.value !== null) =>", "measured = true) =>")]),
 ("R7: the network policy back as a documented row", "R7",
  [("...(onPlatform ? [PERSISTENCE] : [])", '...(onPlatform ? [PERSISTENCE, { ...PERSISTENCE, id: "documented.network", fact: "Network policy" }] : [])')]),
 ("R7: the documented fact cites no public link", "R7",
  [("documentation (https://code.claude.com/docs/en/claude-code-on-the-web: the introduction", "documentation (the introduction")]),
 ("R7: the documented fact has no read date", "R7",
  [('\\"Environment expired\\"), read 2026-12-08"', '\\"Environment expired\\")"')]),
 ("R7: part4: a present tool with no version shown as absent", "R7",
  [('{ here: "present, version unknown", same: "not measured" }', '{ here: "absent", same: "no" }')]),
 ("R7: part4: the nproc row from the logical CPUs", "R7",
  [('plainHere(value("cpu.available"), value("cpu.available") === 16)', 'plainHere(value("cpu.logical"), value("cpu.logical") === 16)')]),
 ("R7: part4: what persists the same as the guide", "R7",
  [('{ here: "nothing in the VM; only work pushed to GitHub (documented)", same: "no" }', '{ here: "nothing in the VM; only work pushed to GitHub (documented)", same: "yes" }')]),
 ("R7: part4: an absent tool counted as the same", "R7",
  [('if (t.kind === "absent") return { here: "absent", same: "no" };', 'if (t.kind === "absent") return { here: "absent", same: "yes" };')]),
]


def mutant(orig, edits):
    text = orig
    for old, new in edits:
        if text.count(old) != 1:
            raise SystemExit(f"not unique ({text.count(old)}): {old[:80]}")
        text = text.replace(old, new)
    return text


def check(orig):
    with tempfile.TemporaryDirectory() as d:
        for name, _, edits in M:
            p = Path(d) / "m.mjs"
            p.write_text(mutant(orig, edits))
            r = subprocess.run(["node", "--check", str(p)], capture_output=True, text=True)
            print(f"{'parses' if r.returncode == 0 else 'DOES NOT PARSE'}  {name}")
            if r.returncode != 0:
                raise SystemExit(r.stderr)
    print(f"{len(M)} defects, each replacement unique, every mutant parses")


def run_all(orig, out_file):
    env = {**os.environ, "NO_COLOR": "1"}
    lines = []
    try:
        for name, req, edits in M:
            SCRIPT.write_text(mutant(orig, edits))
            r = subprocess.run(["node", "--test", "--test-reporter=spec", TEST], cwd=ROOT, capture_output=True, text=True, timeout=1200, env=env)
            passed = re.search(r"^ℹ pass (\d+)", r.stdout, re.M)
            failed = re.search(r"^ℹ fail (\d+)", r.stdout, re.M)
            p, f = (passed.group(1) if passed else "?"), (failed.group(1) if failed else "?")
            names = []
            for l in r.stdout.splitlines():
                m = re.match(r"^✖ (R\d .*?)(?: \(\d[\d.]*m?s\))?$", l)
                if m and m.group(1) not in names:
                    names.append(m.group(1))
            caught = f not in ("?", "0")
            lines.append(f"{'CAUGHT' if caught else 'SURVIVED'}  pass {p} fail {f}  [{req}] {name}  <- {'; '.join(n[:70] for n in names)}")
            print(lines[-1], flush=True)
    finally:
        SCRIPT.write_text(orig)
    Path(out_file).write_text("\n".join(lines) + "\n")
    print(f"{sum(l.startswith('CAUGHT') for l in lines)} of {len(lines)} caught")


if __name__ == "__main__":
    original = SCRIPT.read_text()
    if sys.argv[1:] == ["--check"]:
        check(original)
    elif len(sys.argv) == 2:
        run_all(original, sys.argv[1])
    else:
        raise SystemExit("usage: mutations.py --check | <output file>")
