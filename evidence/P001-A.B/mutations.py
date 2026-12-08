# P001-A.B planted defects: plant one defect at a time in a throwaway checkout (never this working tree), run that
# part's whole test file with node --test --test-reporter=spec, restore. A defect is caught when at least one test fails.
#   git worktree add --detach <dir> <commit>; python3 evidence/P001-A.B/mutations.py <dir> <out.txt>
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(sys.argv[1]).resolve()
SCRIPT, SCRIPT_TEST = "scripts/verify-steps.mjs", "scripts/test/p001-verify-steps.test.mjs"
MAP, MAP_TEST = "plan/repo-map.md", "scripts/test/p001-repo-map.test.mjs"
ROW_NOTES = ("| `NOTES.md` | docs | Short builder notes: Node 24, mirrors, evidence hygiene, progress commands. | keep | "
             "`NOTES.md:1` |")
ROW_TESTS = ("| `tests` | emergent | 27 probe scripts by the first build's tester for P002 to P004. They read `/app` paths and "
             "the preview URL, so none runs here. | reference | `tests/p004_preview_webhook.mjs:3` |")
LIGHT_GITCONFIG = ("| `.gitconfig` (the Emergent bot's identity) | Nothing to replace: git never reads it, and commits use the "
                   "session's identity. Removed with the move. | P001-A.S4 |")
M = [
    # scripts/verify-steps.mjs
    (SCRIPT, "a failing step stops the rest", "report.steps = p.steps.map((s, i) => runStep(s, i, p));",
     "for (const [i, s] of p.steps.entries()) { const row = runStep(s, i, p); report.steps.push(row); "
     "if (row.status !== \"passed\") break; }"),
    (SCRIPT, "test layers not run", '.filter((n) => n.startsWith("test:"))', ".filter(() => false)"),
    (SCRIPT, "the chained `test` script counted as a layer", '.filter((n) => n.startsWith("test:"))',
     '.filter((n) => n.startsWith("test"))'),
    (SCRIPT, "stderr left out of the log", 'stdio: ["ignore", fd, fd]', 'stdio: ["ignore", fd, "ignore"]'),
    (SCRIPT, "the exit code flattened to 0 or 1", "exit_code: r.status,", "exit_code: r.status === 0 ? 0 : 1,"),
    (SCRIPT, "TAP summaries not read", "const SUMMARY = /^(?:ℹ|#) ", "const SUMMARY = /^(?:ℹ) "),
    (SCRIPT, "the last summary wins instead of the sum", "sum[key] += Number(n);", "sum[key] = Number(n);"),
    (SCRIPT, "indented diagnostics counted as summaries", "const SUMMARY = /^(?:ℹ|#) ", "const SUMMARY = /^\\s*(?:ℹ|#) "),
    (SCRIPT, "a step with no summary reports zero counts", 'if (!matches.some((m) => m[1] === "tests")) return null;', ""),
    (SCRIPT, "Picked up lines kept", 'const kept = lines.filter((l) => !l.startsWith("Picked up "));', "const kept = lines;"),
    (SCRIPT, "Picked up lines not counted", "picked_up_lines: lines.length - kept.length,", "picked_up_lines: 0,"),
    (SCRIPT, "--skip ignored: the step runs", "if (skips.has(step)) return row;", ""),
    (SCRIPT, "timeout: only the direct child is stopped", 'spawnSync("timeout", ["-k", "10", String(timeout), ...argv], {',
     "spawnSync(argv[0], argv.slice(1), { timeout: timeout * 1000,"),
    (SCRIPT, "a timed-out step reported as failed",
     "const timedOut = (r.status === 124 || r.status === 137) && seconds >= timeout;", "const timedOut = false;"),
    (SCRIPT, "unknown flags accepted", "({ values } = parseArgs({ options: {",
     "({ values } = parseArgs({ strict: false, options: {"),
    (SCRIPT, "a used output folder accepted", "if (existsSync(values.out) && readdirSync(values.out).length) refuse(",
     "if (false) refuse("),
    (SCRIPT, "a --skip naming no step accepted", "if (!steps.some((s) => s.step === name)) refuse(", "if (false) refuse("),
    (SCRIPT, "a bad --timeout accepted", "if (!(timeout > 0)) refuse(", "if (false) refuse("),
    (SCRIPT, "refusals exit 1, not 2", "process.exit(2);", "process.exit(1);"),
    (SCRIPT, "a refused run writes the output folder first", "const p = plan();",
     'const o = process.argv.indexOf("--out"); if (o > 0) mkdirSync(process.argv[o + 1], { recursive: true });'
     "\nconst p = plan();"),
    (SCRIPT, "the commit not recorded", "const commit = head.status === 0 ? head.stdout.trim() : null;", "const commit = null;"),
    (SCRIPT, "a dirty tree reported clean", 'clean: commit ? git("status", "--porcelain").stdout === "" : null,',
     "clean: commit ? true : null,"),
    (SCRIPT, "the table drops the reason a step was not run", "s.reason ? `not run: ${s.reason}` : s.status", "s.status"),
    (SCRIPT, "the table drops the test counts", "tests(s.tests), s.log ?", '"", s.log ?'),
    (SCRIPT, "a log name keeps the step's colon", 'step.replaceAll(":", "-")', "step"),
    (SCRIPT, "logs numbered from 00", "const log = `${String(i + 1)", "const log = `${String(i)"),
    # plan/repo-map.md
    (MAP, "a top-level path left out", ROW_TESTS + "\n", ""),
    (MAP, "a row for a path git does not track", ROW_NOTES,
     ROW_NOTES + "\n| `nosuch` | docs | A folder that does not exist anywhere. | keep | `NOTES.md:1` |"),
    (MAP, "a path listed twice", ROW_NOTES, ROW_NOTES + "\n" + ROW_NOTES),
    (MAP, "an unknown kind", "| `.screenshots` | emergent |", "| `.screenshots` | screenshot |"),
    (MAP, "an unknown fate", "none runs here. | reference |", "none runs here. | archive |"),
    (MAP, "a row with no evidence", "| keep | `NOTES.md:1` |", "| keep | see the file |"),
    (MAP, "a citation past the end of a file", "| keep | `NOTES.md:1` |", "| keep | `NOTES.md:999` |"),
    (MAP, "a citation of a file git does not track", "| keep | `NOTES.md:1` |", "| keep | `NOTES-old.md:1` |"),
    (MAP, "a citation with a reversed range", "`Makefile:14-15`", "`Makefile:15-14`"),
    (MAP, "a row with a cell missing", "| keep | `NOTES.md:1` |", "| `NOTES.md:1` |"),
    (MAP, "a template question left out", re.compile(r"^\| Q6 \|.*\n", re.M), ""),
    (MAP, "template questions out of order", "| Q5 | `.env` URL keys |", "| Q7 | `.env` URL keys |"),
    (MAP, "a template question with no evidence and no reason",
     "| `memory/product/try/P006/report.md:7`, `$ git ls-files \\| grep -c eas.json` (0) |", "| see the first build's report |"),
    (MAP, "a lightness item with no pocket", "the ship-safety check, `CLAUDE.md:335`). | P005-A.U |",
     "the ship-safety check, `CLAUDE.md:335`). | later |"),
    (MAP, "a lightness item naming a pocket not in the ledger", "the ship-safety check, `CLAUDE.md:335`). | P005-A.U |",
     "the ship-safety check, `CLAUDE.md:335`). | P005-A.ZZ |"),
    (MAP, "a retired path missing from the lightness list", LIGHT_GITCONFIG + "\n", ""),
    (MAP, "a lightness item with no replacement", LIGHT_GITCONFIG,
     "| `.gitconfig` (the Emergent bot's identity) | - | P001-A.S4 |"),
]


def plant(text, old, new):
    if isinstance(old, re.Pattern):
        assert len(old.findall(text)) == 1, f"pattern not found once: {old.pattern}"
        return old.sub(new, text)
    assert text.count(old) == 1, f"not found once: {old[:80]}"
    return text.replace(old, new)


def run(test):
    r = subprocess.run(["node", "--test", "--test-reporter=spec", test], cwd=ROOT, capture_output=True, text=True,
                       timeout=600, check=False)
    passed, failed = (int(re.search(rf"^ℹ {k} (\d+)$", r.stdout, re.M).group(1)) for k in ("pass", "fail"))
    failing = sorted({line[2:].rsplit(" (", 1)[0][:40] for line in r.stdout.splitlines() if line.startswith("✖ R")})
    return passed, failed, failing


lines = []
for path, name, old, new in M:
    target = ROOT / path
    orig = target.read_text(encoding="utf-8")
    try:
        target.write_text(plant(orig, old, new), encoding="utf-8")
        passed, failed, failing = run(SCRIPT_TEST if path == SCRIPT else MAP_TEST)
    finally:
        target.write_text(orig, encoding="utf-8")
    lines.append(f"{'CAUGHT  ' if failed else 'SURVIVED'} pass {passed} fail {failed}  {path}: {name}  <- {'; '.join(failing)}")
    print(lines[-1], flush=True)
for test in (SCRIPT_TEST, MAP_TEST):
    passed, failed, _ = run(test)
    lines.append(f"restored: {test} pass {passed} fail {failed}")
caught = sum(line.startswith("CAUGHT") for line in lines)
header = (f"# P001-A.B planted defects: {caught} of {len(M)} caught. Each line: one defect in a throwaway checkout, that "
          f"part's whole test file run with node --test --test-reporter=spec, then restored.")
Path(sys.argv[2]).write_text("\n".join([header, *lines]) + "\n", encoding="utf-8")
print(lines[-2], lines[-1], sep="\n")
