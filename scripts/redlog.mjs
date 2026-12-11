// P005 M (REQ-1409/1410, D-145): record a pocket's red log BEFORE the production files it covers exist or change.
//   node scripts/redlog.mjs record <pocket> --covers <file> [<file> …] -- <test command …>
// The command must fail with an assertion. A log that only shows an import, syntax or setup error is rejected, and so is a
// passing run. The entry keeps the time, HEAD, the uncommitted files and each covered file's blob at the phase base and now.
// The .log names no machine path: the repository root reads <repo> and the OS temp folder <tmp> (P001-A.GP).
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { entryOf, git as run, spawnGit, withoutGit } from "./hardened-git.mjs";
const root = process.env.GATE_ROOT || process.cwd();
const git = (...a) => run(a, { cwd: root });  // R48: through the hardened runner only
// A blob id or null. "rev:path" is looked up with --verify: for a path that is absent at rev, plain rev-parse echoes the
// argument back (seen with "[id]" paths in P006), which must not count as a version of the file. A path now is read by the
// runner's one reader, as the gate reads it (R71): a link's text, never the file it names, and a file's bytes with no filter
// (R49). An id has 40 hex digits, or 64 in a SHA-256 repository (R63).
const blob = (rev, p) => { try { const v = rev ? git("rev-parse", "--verify", "--quiet", `${rev}:${p}`).trim() : entryOf(root, p)?.id; return v && /^[0-9a-f]{40}([0-9a-f]{24})?$/.test(v) ? v : null; } catch { return null; } };
// Each path as given and as resolved, longest first, so a root inside the temp folder reads <repo>, not <tmp>/….
const mask = (s) => [[resolve(root), "<repo>"], [realpathSync(root), "<repo>"], [tmpdir(), "<tmp>"], [realpathSync(tmpdir()), "<tmp>"]]
  .sort((a, b) => b[0].length - a[0].length).reduce((t, [p, m]) => t.replaceAll(p, m), s);
// R22, R34: an assertion counts only where a failing test that is not todo reports it. Spec reporter: in the failure details
// of a ✖ line without # TODO, that is the lines below it indented deeper, and only in the "✖ failing tests:" section when there
// is one. TAP (a "TAP version" line): a code ERR_ASSERTION line in the YAML block of a line that starts with "not ok" and has
// no # TODO. Neither (a plain script): a line that starts, after whitespace, with an assertion error. A node:test summary,
// spec or TAP, when there is one, must show a test that ran and failed.
// R41: a test's name may hold "# TODO". In TAP a todo test's directive is the "# TODO" that is not escaped (TAP prints a name's
// "#" as "\#"); in the spec reporter it is " # TODO" right after the "(…ms)" duration, with no parenthesis after it. The
// failing-tests section is the last one: a test may print a line like its header.
const ASSERTION = /^\s*(AssertionError \[ERR_ASSERTION\]|AssertionError:|Error \[ERR_ASSERTION\])/;
const depth = (l) => /^\s*/.exec(l)[0].length;
function asserted(out) {
  const lines = out.split("\n"), section = lines.findLastIndex((l) => /^✖ failing tests:\s*$/.test(l)), mark = /^\s*[✔✖⚠﹣▶] /;
  if (section < 0 && /^TAP version \d+$/m.test(out)) {
    let failing = false, yaml = false;
    for (const l of lines) {
      if (/^\s*(not )?ok\b/.test(l)) { failing = /^\s*not ok\b/.test(l) && !/(?<!\\)#\s*TODO\b/i.test(l); yaml = false; }
      else if (/^\s*---$/.test(l)) yaml = failing;
      else if (/^\s*\.\.\.$/.test(l)) failing = yaml = false;
      else if (yaml && /^\s*code: ('ERR_ASSERTION'|ERR_ASSERTION(?!\w))/.test(l)) return true;
    }
    return false;
  }
  if (section < 0 && !lines.some((l) => mark.test(l))) return lines.some((l) => ASSERTION.test(l));
  const open = [];  // the test lines that hold the line being read, innermost last
  for (const l of lines.slice(section + 1)) {
    while (open.length && open.at(-1).depth >= depth(l)) open.pop();
    if (mark.test(l)) open.push({ depth: depth(l), fails: /^\s*✖ /.test(l) && !/ \(\d+(\.\d+)?ms\) # TODO\b[^()]*$/.test(l) });
    else if (open.at(-1)?.fails && ASSERTION.test(l)) return true;
  }
  return false;
}
// R40: colour codes (FORCE_COLOR) never change the verdict: they are stripped first.
export function judge(coloured, code) {
  const out = coloured.replace(/\x1b\[[0-9;]*m/g, "");
  if (code === 0) return "the command passed, so this is not a red log";
  if (/^ℹ tests 0$/m.test(out)) return "no test ran (setup error)";
  // R41: [ \t]*, not \s*: in a multi-line pattern \s* runs on through every blank line after each line's start.
  // R57 (L6): TAP prints the error in the YAML block: by its name, and a module not found by its code.
  if (/^[ \t]*(Error \[ERR_MODULE_NOT_FOUND\]|Error: Cannot find module|SyntaxError|ReferenceError)(?!\w)/m.test(out)
    || /^[ \t]*(name: '(SyntaxError|ReferenceError)'|code: '(ERR_)?MODULE_NOT_FOUND')/m.test(out)) return "the failure is an import or setup error, not the intended assertion";
  if (!asserted(out)) return "no assertion failed (setup error?)";
  const count = (word) => [...out.matchAll(new RegExp(`^(?:ℹ|#) ${word} (\\d+)$`, "gm"))].map((m) => Number(m[1]));
  const tests = count("tests"), fail = count("fail");
  if ((tests.length || fail.length) && !(Math.max(0, ...tests) >= 1 && Math.max(0, ...fail) >= 1)) return "the test summary shows no test that ran and failed";
  return null;
}
// The command line runs only when this file is the entry point: scripts/mutate.mjs imports judge() from it.
const [cmd, pocket, ...rest] = process.argv.slice(2);
if (import.meta.main && cmd === "record") {
  const cfg = JSON.parse(readFileSync(join(root, process.env.GATE_CONFIG || "gate.config.json"), "utf8"));
  const sep = rest.indexOf("--"); const covers = rest.slice(rest.indexOf("--covers") + 1, sep); const command = rest.slice(sep + 1);
  if (!pocket || sep < 0 || !covers.length || !command.length) { console.error("usage: redlog.mjs record <pocket> --covers <files…> -- <command…>"); process.exit(2); }
  // R67 (N1): a base that this repository does not hold (a shallow clone cut above it) is refused: every path would read as absent
  // at the base. A path that the base does not hold is still absent (null).
  if (spawnGit(["rev-parse", "--verify", "--quiet", `${cfg.base}^{commit}`], { cwd: root }).status !== 0) {
    console.error(`rejected: the base ${cfg.base} is not in this repository (a shallow clone cut above it?): fetch more history (git fetch --deepen=<n>, or git fetch --unshallow)`); process.exit(1);
  }
  const dir = join(root, cfg.ledger); mkdirSync(dir, { recursive: true });
  if (existsSync(join(dir, `${pocket}.json`))) { console.error(`rejected: ${pocket} already has a red log`); process.exit(1); }
  // A nested node --test must report on its own, and without colour (R40); no GIT_ variable of the caller (a hook's GIT_DIR or
  // GIT_INDEX_FILE) reaches the command, whose tests run git in their own repositories (R60).
  const env = { ...withoutGit(process.env), NO_COLOR: "1" }; delete env.NODE_TEST_CONTEXT; delete env.FORCE_COLOR;
  const r = spawnSync(command[0], command.slice(1), { cwd: root, encoding: "utf8", env }); const out = `${r.stdout}${r.stderr}`;
  const why = judge(out, r.status);
  if (why) { console.error(`rejected: ${why}`); process.exit(1); }
  const entry = { pocket, recorded_at: new Date().toISOString(), head: git("rev-parse", "HEAD").trim(), base: cfg.base,
    uncommitted: git("status", "--porcelain").split("\n").filter(Boolean), command: command.join(" "), exit_code: r.status,
    covers: covers.map((p) => ({ path: p, at_base: blob(cfg.base, p), at_record: blob(null, p) })), log: `${pocket}.log` };
  writeFileSync(join(dir, `${pocket}.log`), mask(out)); writeFileSync(join(dir, `${pocket}.json`), JSON.stringify(entry, null, 1));
  console.log(JSON.stringify(entry));
}
