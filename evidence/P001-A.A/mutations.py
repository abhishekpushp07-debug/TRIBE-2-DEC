# P001-A.A planted defects (version 4e and its follow-up T086). Each defect is one or more text replacements in
# scripts/p001/platform-facts.sh, or, for the helper defects in H, in the test file. For each defect the file is changed, the
# whole test file runs, and the file is restored before the next defect.
# CAUGHT means a test failed on an assertion (AssertionError or ERR_ASSERTION, as scripts/redlog.mjs judges a red run);
# SURVIVED means every test passed; NO ASSERTION means the run failed some other way. Run it only in a throwaway git
# worktree: it edits the script in place.
#   python3 evidence/P001-A.A/mutations.py --check          every replacement is unique and every mutant parses
#   python3 evidence/P001-A.A/mutations.py <output file>    run every defect and write one line per defect
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Literal

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts/p001/platform-facts.sh"
TEST = "scripts/test/p001-platform-facts.test.mjs"
TEST_FILE = ROOT / TEST
Verdict = Literal["CAUGHT", "SURVIVED", "NO ASSERTION"]

# (name, requirement, [(old, new), ...]). "review 3" names a defect the third review showed surviving (or a protection
# it showed untested), in version 4's form; "review 2" the second review's; "review 4" the fourth's, and "ruling" a
# defect the orchestrator's rulings on review 4 named; "converge" one that version 4c's converge check found surviving;
# "re-review" one that the convergence re-review of version 4c showed surviving (its lens and finding, counted from 0);
# "4d re-review" one that the re-review of version 4d showed surviving, and "4e ruling n" the orchestrator's ruling on it;
# "4e re-review, <finding>" one that the re-review of version 4e showed surviving (its row in review.md, and the reviewer's
# plant where it named one), and "T086" a variant the follow-up added.
M: list[tuple[str, str, list[tuple[str, str]]]] = [
    ("R1: any single argument accepted", "R1", [("0: | 1:--no-network)", "0: | 1:*)")]),
    ("R1: the usage line on standard output", "R1", [('[--no-network]" >&2; exit 2', '[--no-network]"; exit 2')]),
    ("R1: exit 1 instead of 2", "R1", [("exit 2 ;; esac", "exit 1 ;; esac")]),
    ("R2: the cgroup section's header missing", "R2", [('echo; echo "## cgroup:', 'echo; echo "cgroup:')]),
    ("R2: --no-network leaves the network command out", "R2",
     [(r"""printf '\n$ %s\n(not run: --no-network)\n' "$net";""", r"""printf '\n(not run: --no-network)\n';""")]),
    ("R2: a failing command's exit code not shown", "R2", [('|| echo "(exit $?)"', "|| true")]),
    ("R3: standard error not dropped", "R3", [("exec 2>/dev/null\n", "")]),
    ("R4: java started for its version", "R4",
     [("""show 'p=$(readlink -f "$(command -v java)")""", """show 'java -version; p=$(readlink -f "$(command -v java)")""")]),
    ("R4: Java's version not read from its release file", "R4", [("grep JAVA_VERSION=", "grep IMPLEMENTOR=")]),
    ("R5: npm, yarn and pnpm run for their version", "R5", [(r'&& echo \"\$p\" && node -p', r'&& echo \"\$p\" && $t --version && node -p')]),
    ("review 3, simplicity#3, and review 4, simplicity#4: R5's line without the package's name", "R5",
     [(r'j.name + \" \" + j.version', "j.version")]),
    ("review 2: npm's package.json read one folder too shallow", "R5", [(r'\"\${p%/*/*}/package.json\"', r'\"\${p%/*}/package.json\"')]),
    ("review 3, break#1 and spec#1: curl's version read without -q", "R6", [("curl -q --version", "curl --version")]),
    ("R6: a probe without -q", "R6, R10", [("do curl -q -o /dev/null", "do curl -o /dev/null")]),
    ("R6: a file written in the temporary folder", "R6", [("exec 2>/dev/null\n", 'exec 2>/dev/null\n: > "${TMPDIR:?}/facts-cache"\n')]),
    ("R7: a cgroup path printed", "R7", [('printf "%s:" "$c/$f"', 'printf "%s:" "$c$p/$f"')]),
    ("R7: only the mount point's limit (the A4 brief's decision 4)", "R7", [("d=$m${p%/}; [ -r", "d=$m; [ -r")]),
    ("R7: only the process's own cgroup, no parent", "R7", [('[ "$d" != "$m" ]; do', "false; do")]),
    ("review 3, break#11 b: only the first /proc/self/cgroup line", "R7",
     [("done; done < /proc/self/cgroup'", "done; done < <(head -n 1 /proc/self/cgroup)'")]),
    ("R7: /proc/self/cgroup printed", "R7", [("""show "awk '/ - cgroup2? /""", """show "cat /proc/self/cgroup; awk '/ - cgroup2? /""")]),
    ("review 3, break#10: the timeout sends TERM, not KILL", "R9", [("timeout -s KILL", "timeout")]),
    ("review 3, break#10: only the tool killed, not its process group", "R9", [("timeout -s KILL", "timeout --foreground -s KILL")]),
    ("review 3, simplicity#3: 60 s instead of 20 s", "R9", [('"${2:-20}"', '"${2:-60}"')]),
    ("review 3, break#3 c: redirects not followed", "R10", [(" -L -r 0-0 ", " -r 0-0 ")]),
    ("review 3, break#3 d: the whole file downloaded", "R10", [(" -L -r 0-0 ", " -L ")]),
    # Version 4c: review 4's survivors and the rulings' plants.
    ("review 4, spec#3: the time not in UTC", "R2", [("'date -u +%FT%TZ'", "'date +%FT%TZ'")]),
    ("review 4, break#5: uname -srm dropped", "R2", [("'uname -srm' ", "")]),
    ("review 4, spec#3: /dev/kvm not listed", "R2", [(" 'ls -l /dev/kvm'", "")]),
    ("review 4, spec#3: the Android SDK's Pkg.Revision not read", "R2", [("show 'grep -H Pkg.Revision", ": 'grep -H Pkg.Revision")]),
    ("ruling 5: gh not read", "R2", [(" git gh psql ", " git psql ")]),
    ("ruling 5: no PostgreSQL server read", "R2", [(" docker /usr/lib/postgresql/*/bin/postgres; do", " docker; do")]),
    ("ruling 5: ffmpeg not read", "R2", [("show 'command -v ffmpeg && ffmpeg -version'\n", "")]),
    ("ruling 5: the Chromium folders not listed", "R2", [("""show 'ls -d "${PLAYWRIGHT""", """: 'ls -d "${PLAYWRIGHT""")]),
    ("review 4, break#5: standard error kept in the machine and cgroup sections", "R3",
     [("exec 2>/dev/null\n", ""), ('echo; echo "## tools:', 'exec 2>/dev/null; echo; echo "## tools:')]),
    ("review 4, break#3 b: dockerd not located", "R4", [("mvn kotlinc dockerd; do", "mvn kotlinc; do")]),
    ("review 4, spec#2 and break#2: the CPU quota not read", "R7",
     [("memory.limit_in_bytes cpu.cfs_quota_us cpu.cfs_period_us", "memory.limit_in_bytes cpu.cfs_period_us")]),
    ("review 4, spec#2: the cgroup mounts not printed", "R7", [("""show "awk '/ - cgroup2? /""", """: "awk '/ - cgroup2? /""")]),
    ("review 4, spec#2: a file that cannot be read printed", "R7", [('[ -r "$d/$f" ] || continue', '[ -r "$d/$f" ] || :')]),
    ("review 4, break#4: each command killed after 45 s", "R9", [('"${2:-20}"', '"${2:-45}"')]),
    ("ruling 1: the timeout fixed at 20 s, the network's included", "R10", [('"${2:-20}"', "20")]),
    ("ruling 1: the network deadline 12 s", "R10", [("deadline=120;", "deadline=12;")]),
    ("review 3, spec#5: the network deadline 1200 s", "R10", [("deadline=120;", "deadline=1200;")]),
    ("review 4, fact#0: the header says 120 s, the deadline applied is 60 s", "R10",
     [("deadline=120;", "deadline=60;"), ("killed at $deadline s", "killed at 120 s")]),
    ("converge (review 4, fact#0 the other way): the header says 60 s, the deadline applied is 120 s", "R10",
     [("killed at $deadline s", "killed at 60 s")]),
    ("review 2 (review 4, reproduce#0): the deadline counted per host", "R10",
     [('then show "$net" "$deadline"', 'then show "$net" 0'), ("do curl -q -o /dev/null", "do timeout -s KILL 120 curl -q -o /dev/null")]),
    ("review 3, spec#5, and ruling 1: Google's Maven Central mirror swapped for another host", "R10",
     [("https://maven-central.storage-download.googleapis.com/maven2/org/jetbrains/kotlin/kotlin-stdlib/maven-metadata.xml", "https://example.com/")]),
    ("ruling 1: the mirror's line deleted", "R10",
     [("  https://maven-central.storage-download.googleapis.com/maven2/org/jetbrains/kotlin/kotlin-stdlib/maven-metadata.xml \\\n", "")]),
    ("review 4, break#0: 1 attempt per URL instead of 3", "R10", [("for _ in 1 2 3;", "for _ in 1;")]),
    ("review 4, break#0: the -w format cut to URL and status", "R10",
     [(r'-w "%{url} %{http_code} %{exitcode} %{time_total}\n"', r'-w "%{url} %{http_code}\n"')]),
    ("review 4, spec#1: a bare run refused with exit 2", "R1, R10", [("0: | 1:--no-network)", "1:--no-network)")]),
    ("review 4, spec#1: a bare run skips the probes", "R10", [("if [ $# = 0 ]; then", "if false; then")]),
    ("review 4, spec#1: a bare run probes without -L, the --no-network output unchanged", "R10",
     [('then show "$net" "$deadline"', 'then show "${net/ -L / }" "$deadline"')]),
    # Version 4d: the re-review's survivors; version 4c's tests miss each (mutations.txt, run 1).
    ("re-review, spec#0: --max-time 100 after the URL", "R10", [('"$u"; done; done; }', '"$u" --max-time 100; done; done; }')]),
    ("re-review, spec#0: -K reads a curl config file after the URL", "R6, R10", [('"$u"; done; done; }', '"$u" -K "$HOME/.curlrc"; done; done; }')]),
    ("re-review, spec#0: --no-location after the URL", "R10", [('"$u"; done; done; }', '"$u" --no-location; done; done; }')]),
    ("re-review, spec#0: -c writes a cookie jar in HOME after the URL", "R6, R10", [('"$u"; done; done; }', '"$u" -c "$HOME/.jar"; done; done; }')]),
    ("re-review, spec#1: every variable whose name contains proxy printed with its value", "R3",
     [("show 'ls -l /var/run/docker.sock'\n", "show 'ls -l /var/run/docker.sock'\nshow \"env | grep -i '^[^=]*proxy'\"\n")]),
    ("re-review, spec#2 and break#2: the cgroup2 mounts not printed (v1 only)", "R7", [("/ - cgroup2? /", "/ - cgroup /")]),
    ("re-review, spec#3: an exit line after every command, (exit 0) included", "R2", [('bash -c "$1" || echo', 'bash -c "$1"; echo')]),
    ("re-review, break#0: standard error kept in the network section", "R2", [('then show "$net" "$deadline"', 'then show "$net 2>&1" "$deadline"')]),
    ("re-review, break#1: GitHub's release-download probe swapped for a second npm ping", "R10",
     [("https://github.com/JetBrains/kotlin/releases/download/v2.1.0/kotlin-compiler-2.1.0.zip", "https://registry.npmjs.org/-/ping")]),
    # Version 4e: the 4d re-review's survivors; version 4d's tests miss each (mutations.txt, run 1).
    ("4d re-review, spec#0, and 4e ruling 1: the network command prints every proxy-named variable", "R3",
     [("net='probe() { for u; do", """net='probe() { env | grep -i "^[^=]*proxy"; for u; do""")]),
    ("4d re-review, spec#0, and 4e ruling 1: the network command prints the whole environment", "R3", [("net='probe() { for u; do", "net='probe() { env; for u; do")]),
    ("4d re-review, break#0 a: every proxy-named variable printed before probe is defined", "R3",
     [("net='probe() {", """net='env | grep -i "^[^=]*proxy"; probe() {""")]),
    ("4d re-review, break#0 b: the whole environment printed before probe is defined", "R3", [("net='probe() {", "net='env; probe() {")]),
    ("4d re-review, spec#1, and 4e ruling 2: standard error kept in the cgroup section alone", "R2",
     [("exec 2>/dev/null\n", "exec 3>&2 2>/dev/null\n"), ('echo; echo "## cgroup:', 'exec 2>&3; echo; echo "## cgroup:'),
      ('echo; echo "## tools:', 'exec 2>/dev/null; echo; echo "## tools:')]),
    ("4d re-review, spec#2, and 4e ruling 3: every failing command shows (exit 137)", "R2", [('|| echo "(exit $?)"', '|| echo "(exit 137)"')]),
    ("4d re-review, spec#3, and 4e ruling 1: the network command writes a file in TMPDIR", "R6", [("net='probe() { for u; do", """net='probe() { : > "$TMPDIR/probe"; for u; do""")]),
    ("4d re-review, spec#4, and 4e ruling 1: a bare run runs the network command without printing it", "R2",
     [('then show "$net" "$deadline"', 'then timeout -s KILL "$deadline" bash -c "$net"')]),
    ("4d re-review, break#1 c: curl's standard error kept in a file in TMPDIR", "R2, R6", [('"$u"; done; done; }', '"$u" 2>>"$TMPDIR/curl.err"; done; done; }')]),
    ("4d re-review, break#1 d: curl's standard error kept in a file in HOME", "R2, R6", [('"$u"; done; done; }', '"$u" 2>>"$HOME/.curl-errors"; done; done; }')]),
    # T086: the 4e re-review's survivors; version 4e's tests miss each (red logs r13 to r19).
    ("4e re-review, B1: standard error kept from the ffmpeg line to the docker socket", "R2",
     [("exec 2>/dev/null\n", "exec 3>&2 2>/dev/null\n"), ("show 'command -v ffmpeg", "exec 2>&3; show 'command -v ffmpeg"),
      ("deadline=120; echo;", "exec 2>/dev/null; deadline=120; echo;")]),
    ("4e re-review, B2: the tools section prints http_proxy and ALL_PROXY, names a runner may lack", "R3",
     [("show 'command -v ffmpeg", """echo "proxy: ${http_proxy-}${ALL_PROXY-}"; show 'command -v ffmpeg""")]),
    ("4e re-review, B3: no exit line for exit codes 1 and 2", "R2", [('|| echo "(exit $?)"; }', '|| { c=$?; [ "$c" -le 2 ] || echo "(exit $c)"; }; }')]),
    ("T086: no exit line for exit code 2 alone", "R2", [('|| echo "(exit $?)"; }', '|| { c=$?; [ "$c" = 2 ] || echo "(exit $c)"; }; }')]),
    ("4e re-review, B4: an added tools command, gh auth token", "R3",
     [("show 'command -v curl && curl -q --version'", "show 'command -v gh && gh auth token'; show 'command -v curl && curl -q --version'")]),
    ("4e re-review, S1 (plant P5): standard error kept for the cgroup limits command alone", "R2",
     [("done; done < /proc/self/cgroup'", "done; done < /proc/self/cgroup 2>&1'")]),
    ("T086: a failing cat's standard error read into the limit's value", "R2, R3", [('"$(cat "$d/$f" || echo -)"', '"$(cat "$d/$f" 2>&1 || echo -)"')]),
    ("4e re-review, S2 (plant P2): show prints only a command's first line", "R2",
     [("""printf '\\n$ %s\\n' "$1"; timeout""", """printf '\\n$ %s\\n' "$(printf %s "$1" | head -n1)"; timeout""")]),
]
# T086: defects in the test file's helpers (the 4e re-review's B5, Rule 63: a wrong helper makes a check look at something
# the run never used). Each is one or more text replacements in the test file.
H: list[tuple[str, str, list[tuple[str, str]]]] = [
    ("4e re-review, B5: run() lets fresh folders override the test's own", "R6, R10",
     [("env: { ...process.env, ...homes(), ...env }", "env: { ...process.env, ...env, ...homes() }")]),
    ("4e re-review, B5 (the reviewer's plant 6): snapshot() always empty", "R6, R10", [("map((d) => readdirSync(d))", "map(() => [])")]),
    ("4e re-review, B5 (the reviewer's plant 7): pathWith() puts the fakes last on PATH", "R2 to R5, R9, R10",
     [("return `${bin}:${process.env.PATH}`;", "return `${process.env.PATH}:${bin}`;")]),
]


def mutant(orig: str, edits: list[tuple[str, str]]) -> str:
    text = orig
    for old, new in edits:
        if text.count(old) != 1:
            raise SystemExit(f"not unique ({text.count(old)}): {old[:80]}")
        text = text.replace(old, new)
    return text


def check(orig: str) -> None:
    with tempfile.TemporaryDirectory() as d:
        path = Path(d) / "mutant.sh"
        for name, _, edits in M:
            path.write_text(mutant(orig, edits))
            r = subprocess.run(["bash", "-n", str(path)], capture_output=True, text=True)
            if r.returncode != 0:
                raise SystemExit(f"does not parse: {name}\n{r.stderr}")
    for _, _, edits in H:
        mutant(TEST_FILE.read_text(), edits)
    print(f"{len(M) + len(H)} defects, each replacement unique, every script mutant parses")


def verdict(r: subprocess.CompletedProcess[str]) -> Verdict:
    if r.returncode == 0:
        return "SURVIVED"
    return "CAUGHT" if re.search(r"AssertionError|ERR_ASSERTION", r.stdout + r.stderr) else "NO ASSERTION"


def run_all(orig: str, out_file: str) -> None:
    orig_test = TEST_FILE.read_text()
    env = {k: v for k, v in os.environ.items() if k != "NODE_TEST_CONTEXT"}
    verdicts: list[Verdict] = []
    lines: list[str] = []
    try:
        for target, text, (name, req, edits) in [(SCRIPT, orig, m) for m in M] + [(TEST_FILE, orig_test, h) for h in H]:
            target.write_text(mutant(text, edits))
            r = subprocess.run(["node", "--test", "--test-reporter=spec", TEST], cwd=ROOT, capture_output=True, text=True, env=env, timeout=600)
            failed = sorted({t[:70] for t in re.findall(r"^✖ (R\d+ .*?)(?: \([\d.]+m?s\))?$", r.stdout, re.M)})
            verdicts.append(verdict(r))
            lines.append(f"{verdicts[-1]}  [{req}] {name}  <- {'; '.join(failed)}")
            print(lines[-1], flush=True)
            target.write_text(text)
    finally:
        SCRIPT.write_text(orig)
        TEST_FILE.write_text(orig_test)
    Path(out_file).write_text("\n".join(lines) + "\n")
    print(f"{verdicts.count('CAUGHT')} of {len(verdicts)} caught")
    if verdicts.count("CAUGHT") != len(verdicts):
        raise SystemExit(1)


if __name__ == "__main__":
    original = SCRIPT.read_text()
    if sys.argv[1:] == ["--check"]:
        check(original)
    elif len(sys.argv) == 2:
        run_all(original, sys.argv[1])
    else:
        raise SystemExit("usage: mutations.py --check | <output file>")
