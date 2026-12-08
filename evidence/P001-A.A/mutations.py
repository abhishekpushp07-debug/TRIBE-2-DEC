import subprocess, sys, re, json
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]; SCRIPT = ROOT / "scripts/p001/platform-facts.mjs"
TEST = "scripts/test/p001-platform-facts.test.mjs"
M = [
 ("cgroup: the process's own level instead of the smallest", ".sort((a, b) => a.amount - b.amount)[0]", "[0]"),
 ("cgroup: 2^62 and above read as a real limit", 'Number(t) >= 2 ** 62 ? null : Number(t)', 'false ? null : Number(t)'),
 ("cgroup: no readable file reported as no limit", 'if (!found.length) return { amount: null, noLimit: false, file: null, label: "not measured" };', 'if (!found.length) return { amount: null, noLimit: true, file: null, label: "measured" };'),
 ("cgroup: the mount's root is not taken off the path", 'join(m.at, relative(m.root, path))', 'join(m.at, path)'),
 ("cgroup: a path outside the mount's root is read anyway", 'if (!path || relative(m.root, path).startsWith("..")) return [];', 'if (!path) return [];'),
 ("cgroup: hybrid reported as v1", 'v1 && v2 ? "hybrid" : ', ''),
 ("tool: raw first line shown when no version matches", 'return m ? { runs: true, version: m[1], source } : { runs: true, version: null, note: "no version in its output", source };', 'return { runs: true, version: m ? m[1] : r.output.split("\\n")[0], source };'),
 ("tool: java is run instead of read from its release file", '["java", () => which("java"), fromFile((p) => join(up(p, 2), "release"), match(/^JAVA_VERSION="([^"]+)"/m))],', '["java", () => which("java"), ran(["-version"], /version "([^"]+)"/)],'),
 ("tool: npm is run instead of read from its package.json", '["npm", () => which("npm"), fromFile((p) => join(up(p, 2), "package.json"), pkg("npm"))],', '["npm", () => which("npm"), ran(["--version"], new RegExp(`^${SEMVER}`, "m"))],'),
 ("tool: realpath reported instead of the PATH entry", 'const path = find();', 'const path = find() && real(find());'),
 ("probe: curl's own message shown on failure", 'error: `curl ${r.code}${CURL[r.code] ? `: ${CURL[r.code]}` : ""}` });', 'error: r.output.trim() });'),
 ("probe: median takes the upper middle value", 's.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2', 's[m]'),
 ("probe: no deadline per attempt", 'Math.min(10, left).toFixed(1)', '"10"'),
 ("probe: scheme always HTTPS", '${new URL(url).protocol.slice(0, -1).toUpperCase()} ${name}', 'HTTPS ${name}'),
 ("probe: run even without curl", 'const curl = which("curl"),', 'const curl = which("curl") ?? "curl",'),
 ("env: the value is shown instead of whether it is set", 'Boolean(process.env[n])', '(process.env[n] ?? false)'),
 ("documented: shown on every platform", 'onPlatform = process.env.CLAUDE_CODE_REMOTE === "true";', 'onPlatform = true;'),
 ("part4: the line number is off by one", 'return i < 0 ? null : i + 1;', 'return i < 0 ? null : i;'),
 ("part4: memory compared as RAM, not as the limit", '[mem, cpu, disk] = [v("cgroup.memory"), v("cgroup.cpu"), v("disk./")]', '[mem, cpu, disk] = [{ bytes: v("memory.total"), file: "x" }, v("cgroup.cpu"), v("disk./")]'),
 ("flags: unknown flags ignored", 'parseArgs({ args, options: FLAGS })', 'parseArgs({ args, options: FLAGS, strict: false, allowPositionals: true })'),
 ("flags: --from measures again instead of rendering the saved run", 'process.stdout.write(markdown(saved));', 'process.stdout.write(markdown(await measure([], false)));'),
]
orig = SCRIPT.read_text(); out = []
try:
    for name, old, new in M:
        assert orig.count(old) == 1, f"not unique: {name}"
        SCRIPT.write_text(orig.replace(old, new))
        r = subprocess.run(["node", "--test", TEST], cwd=ROOT, capture_output=True, text=True, timeout=1200)
        p = re.search(r"^# pass (\d+)", r.stdout, re.M).group(1); f = re.search(r"^# fail (\d+)", r.stdout, re.M).group(1)
        failed = [l.split(" - ", 1)[1][:60] for l in r.stdout.splitlines() if l.startswith("not ok ")]
        out.append(f"{'CAUGHT' if int(f) > 0 else 'SURVIVED'}  pass {p} fail {f}  {name}  <- {'; '.join(failed)[:150]}")
        print(out[-1], flush=True)
finally:
    SCRIPT.write_text(orig)
Path(sys.argv[1]).write_text("\n".join(out) + "\n")
