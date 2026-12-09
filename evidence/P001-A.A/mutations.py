# P001-A.A planted defects (version 4). Each defect is one or more text replacements in scripts/p001/platform-facts.sh.
# For each defect the script is changed, the whole test file runs, and the script is restored before the next defect.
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
Verdict = Literal["CAUGHT", "SURVIVED", "NO ASSERTION"]

# (name, requirement, [(old, new), ...]). "review 3" names a defect the third review showed surviving (or a protection
# it showed untested), in version 4's form; "review 2" the second review's.
M: list[tuple[str, str, list[tuple[str, str]]]] = [
    ("R1: any single argument accepted", "R1", [("0: | 1:--no-network)", "0: | 1:*)")]),
    ("R1: the usage line on standard output", "R1", [('[--no-network]" >&2; exit 2', '[--no-network]"; exit 2')]),
    ("R1: exit 1 instead of 2", "R1", [("exit 2 ;; esac", "exit 1 ;; esac")]),
    ("R2: the cgroup section's header missing", "R2", [('echo; echo "## cgroup:', 'echo; echo "cgroup:')]),
    ("R2: --no-network leaves the network command out", "R2",
     [(r"""printf '\n$ %s\n(not run: --no-network)\n' "$net";""", r"""printf '\n(not run: --no-network)\n';""")]),
    ("R2: a failing command's exit code not shown", "R2", [('|| echo "(exit $?)"', "|| true")]),
    ("R3: standard error not dropped", "R3", [("exec 2>/dev/null\n", "")]),
    ("R3: an environment row prints the value", "R3, R8", [('echo "$v: ${s:-not set}"', 'echo "$v: ${!v-not set}"')]),
    ("R4: java started for its version", "R4",
     [("""show 'p=$(readlink -f "$(command -v java)")""", """show 'java -version; p=$(readlink -f "$(command -v java)")""")]),
    ("R4: Java's version not read from its release file", "R4", [("grep JAVA_VERSION=", "grep IMPLEMENTOR=")]),
    ("R5: npm, yarn and pnpm run for their version", "R5", [(r'&& echo \"\$p\" && node -p', r'&& echo \"\$p\" && $t --version && node -p')]),
    ("review 3, simplicity#3: R5's package.json name not checked", "R5",
     [(r'j.name === \"$t\" ? j.version : \"package.json of \" + j.name', "j.version")]),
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
    ("review 3, spec#11: a variable set to an empty value reported as not set", "R8", [("s=${!v+set}", "s=${!v:+set}")]),
    ("review 3, break#10: the timeout sends TERM, not KILL", "R9", [("timeout -s KILL", "timeout")]),
    ("review 3, break#10: only the tool killed, not its process group", "R9", [("timeout -s KILL", "timeout --foreground -s KILL")]),
    ("review 3, simplicity#3: 60 s instead of 20 s", "R9", [('"${2:-20}"', '"${2:-60}"')]),
    ("review 3, break#3 c: redirects not followed", "R10", [(" -L -r 0-0 ", " -r 0-0 ")]),
    ("review 3, break#3 d: the whole file downloaded", "R10", [(" -L -r 0-0 ", " -L ")]),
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
    print(f"{len(M)} defects, each replacement unique, every mutant parses")


def verdict(r: subprocess.CompletedProcess[str]) -> Verdict:
    if r.returncode == 0:
        return "SURVIVED"
    return "CAUGHT" if re.search(r"AssertionError|ERR_ASSERTION", r.stdout + r.stderr) else "NO ASSERTION"


def run_all(orig: str, out_file: str) -> None:
    env = {k: v for k, v in os.environ.items() if k != "NODE_TEST_CONTEXT"}
    verdicts: list[Verdict] = []
    lines: list[str] = []
    try:
        for name, req, edits in M:
            SCRIPT.write_text(mutant(orig, edits))
            r = subprocess.run(["node", "--test", "--test-reporter=spec", TEST], cwd=ROOT, capture_output=True, text=True, env=env, timeout=600)
            failed = sorted({t[:70] for t in re.findall(r"^✖ (R\d+ .*?)(?: \([\d.]+m?s\))?$", r.stdout, re.M)})
            verdicts.append(verdict(r))
            lines.append(f"{verdicts[-1]}  [{req}] {name}  <- {'; '.join(failed)}")
            print(lines[-1], flush=True)
    finally:
        SCRIPT.write_text(orig)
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
