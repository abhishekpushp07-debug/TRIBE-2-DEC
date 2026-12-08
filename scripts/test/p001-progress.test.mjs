// P001-A.PROG: progress in percent from plan/progress.csv, with the owner's anti-hallucination checks (CLAUDE.md).
// Every test builds a throwaway git repository with two small guide phases, so checks run against real commits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..");
const SCRIPT = join(ROOT, "scripts", "progress.py");
const AT = "2026-12-08T14:00:00+05:30";
// The child must not think it runs inside this test runner (node passes NODE_TEST_CONTEXT down).
const childEnv = (extra) => { const e = { ...process.env, PROGRESS_NOW: AT, ...extra }; delete e.NODE_TEST_CONTEXT; return e; };
const py = (dir, args, extra = {}) => {
  const r = spawnSync("python3", [SCRIPT, "--root", dir, ...args], { encoding: "utf8", env: childEnv(extra), timeout: 300000 });
  return { code: r.status, out: (r.stdout || "") + (r.stderr || "") };
};
const git = (dir, ...args) => {
  const r = spawnSync("git", ["-C", dir, "-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};
const put = (dir, path, text) => { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), text); };
const commitAll = (dir, msg) => { git(dir, "add", "-A"); git(dir, "commit", "-q", "--allow-empty", "-m", msg); return git(dir, "rev-parse", "HEAD"); };
const ledgerFile = (dir) => join(dir, "plan", "progress.csv");
const ledger = (dir) => readFileSync(ledgerFile(dir), "utf8");
const row = (dir, id) => ledger(dir).split("\n").find((l) => l.startsWith(id + ","));
// Fixture titles hold no comma, so a plain split is enough here.
const setRow = (dir, id, status, commit = "", evidence = "") => writeFileSync(ledgerFile(dir), ledger(dir).split("\n")
  .map((l) => { if (!l.startsWith(id + ",")) return l; const f = l.split(","); f[3] = status; f[4] = commit; f[5] = evidence; return f.join(","); }).join("\n"));

const P001 = "# P001 · Fixture one\n\n## Goal\nText.\n\n## Pockets\n- **A.** **Read the facts** (Part 4):\n  - a sub-bullet is not a pocket\n"
  + "- **B.** **Map the template:**\n- **C.** Resource budget. More words.\n\n## Done means proven\n- **D.** not a pocket\n";
const P002 = "# P002 · Fixture two\n\n## Goal\nText.\n\n### C13 · Statements\n\n#### Pockets for C13\n- **1A.** **Read and restate.**\n"
  + "- **1B.** **Build or adopt.** Record it.\n\n### C14 · Limits\n\n#### Pockets for C14\n- **2A.** **Read and restate.**\n\n## Done means proven\nNothing.\n";

const fixture = ({ seed = true } = {}) => {
  const dir = mkdtempSync(join(tmpdir(), "progress-"));
  put(dir, "memory/product/TRIBE-BUILD-GUIDE/phases/P001.md", P001);
  put(dir, "memory/product/TRIBE-BUILD-GUIDE/phases/P002.md", P002);
  put(dir, "README.md", "fixture\n");
  assert.equal(spawnSync("git", ["init", "-q", "-b", "main", dir]).status, 0);
  if (seed) { const r = py(dir, ["seed"]); assert.equal(r.code, 0, r.out); }
  commitAll(dir, "fixture");
  return dir;
};
const done = (dir, f) => { try { f(dir); } finally { rmSync(dir, { recursive: true, force: true }); } };

// A pocket's spec naming its tests, the test file, a recorded run, a commit, then `mark done`.
// Node prints its spec reporter or TAP (Node 22 when its output is not a terminal); both must be read correctly.
const makeDone = (dir, id, { name = `R1 ${id} works`, call = "test", body = "", extraTests = "", specNames = [name], screen = false, reporter = "spec" } = {}) => {
  put(dir, `specs/${id}-fixture/spec.md`, `# ${id}\nChanges a screen: ${screen ? "yes" : "no"}\n\n## Tests\n\n${specNames.map((n) => "- `" + n + "`").join("\n")}\n`);
  put(dir, `scripts/test/${id}.test.mjs`, `import { test } from "node:test";\n${call}(${JSON.stringify(name)}, () => {${body}});\n${extraTests}`);
  const rec = py(dir, ["record", id, "--", `node --test --test-reporter=${reporter} scripts/test/${id}.test.mjs`]);
  const commit = commitAll(dir, id);
  const mark = py(dir, ["mark", id, "done"]);
  return { rec, commit, mark };
};

test("R1 seed adds one row per guide pocket and four prove pockets per phase, and never changes a row", () => done(fixture({ seed: false }), (dir) => {
  const r = py(dir, ["seed"]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /added 14\b/);
  const lines = ledger(dir).trim().split("\n");
  assert.equal(lines[0], "id,phase,title,status,commit,evidence");
  assert.deepEqual(lines.slice(1).map((l) => l.split(",")[0]), ["P001-A.A", "P001-A.B", "P001-A.C", "P001-B.1", "P001-B.2", "P001-B.3", "P001-B.4",
    "P002-A.1A", "P002-A.1B", "P002-A.2A", "P002-B.1", "P002-B.2", "P002-B.3", "P002-B.4"]);
  assert.equal(row(dir, "P001-A.A"), "P001-A.A,P001-A,Read the facts,todo,,");
  assert.equal(row(dir, "P001-A.B"), "P001-A.B,P001-A,Map the template,todo,,");
  assert.equal(row(dir, "P001-A.C"), "P001-A.C,P001-A,Resource budget,todo,,");
  assert.equal(row(dir, "P002-A.1B"), "P002-A.1B,P002-A,C13: Build or adopt,todo,,");
  assert.equal(row(dir, "P002-A.2A"), "P002-A.2A,P002-A,C14: Read and restate,todo,,");
  assert.equal(row(dir, "P001-B.1"), "P001-B.1,P001-B,Benchmark run,todo,,");
  assert.equal(row(dir, "P001-B.4"), "P001-B.4,P001-B,Device regression,todo,,");
  setRow(dir, "P001-A.B", "blocked");
  const add = py(dir, ["add", "P001-A.S4", "--title", "Move the old folders"]);
  assert.equal(add.code, 0, add.out);
  const again = py(dir, ["seed"]);
  assert.equal(again.code, 0, again.out);
  assert.match(again.out, /added 0\b/);
  assert.equal(row(dir, "P001-A.B"), "P001-A.B,P001-A,Map the template,blocked,,");
  assert.equal(row(dir, "P001-A.S4"), "P001-A.S4,P001-A,Move the old folders,todo,,");
  const ids = ledger(dir).trim().split("\n").slice(1).map((l) => l.split(",")[0]);
  assert.equal(ids.length, 15);
  assert.equal(ids.indexOf("P001-A.S4"), 3, "an added build pocket sits after its phase's guide pockets");
  assert.equal(py(dir, ["add", "P001-A.S4", "--title", "again"]).code, 2, "an id is added once");
  assert.equal(py(dir, ["add", "P007-A.X", "--title", "no such phase"]).code, 2, "the phase must exist in the guide");
}));

test("R2 the percent has two decimals and is never rounded up", () => done(fixture(), (dir) => {
  assert.match(py(dir, ["status"]).out, /^PROGRESS 0\.00%  \(0 \/ 14 pockets\)   scripts\/progress\.py at 14:00 IST$/m);
  const a = makeDone(dir, "P001-A.A");
  assert.equal(a.mark.code, 0, a.rec.out + a.mark.out);
  assert.match(py(dir, ["status"]).out, /^PROGRESS 7\.14%  \(1 \/ 14 pockets\)/m);
  const b = makeDone(dir, "P001-A.B");
  assert.equal(b.mark.code, 0, b.mark.out);
  const s = py(dir, ["status"]);
  assert.equal(s.code, 0, s.out);
  assert.match(s.out, /^PROGRESS 14\.28%  \(2 \/ 14 pockets\)/m, "2/14 is 14.2857…%: shown as 14.28, not 14.29");
  const j = JSON.parse(py(dir, ["status", "--json"]).out);
  assert.equal(j.percent, "14.28");
  assert.equal(j.done, 2);
  assert.equal(j.total, 14);
}));

test("R3 a ledger missing a guide pocket, repeating an id or holding an unknown status is refused", () => done(fixture(), (dir) => {
  const csv = ledger(dir);
  const line = csv.split("\n").find((l) => l.startsWith("P001-A.A,"));
  writeFileSync(ledgerFile(dir), csv.split("\n").filter((l) => !l.startsWith("P002-A.1B,")).join("\n"));
  let r = py(dir, ["status"]);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /missing.*P002-A\.1B/);
  writeFileSync(ledgerFile(dir), csv.trimEnd() + "\n" + line + "\n");
  r = py(dir, ["status"]);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /duplicate.*P001-A\.A/);
  writeFileSync(ledgerFile(dir), csv.replace("P001-A.C,P001-A,Resource budget,todo", "P001-A.C,P001-A,Resource budget,finished"));
  r = py(dir, ["status"]);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /status.*finished/);
}));

test("R4 check 1: an unknown commit, or one that touches none of the pocket's folders, does not count", () => done(fixture(), (dir) => {
  const ok = makeDone(dir, "P001-A.A");
  assert.equal(ok.mark.code, 0, ok.mark.out);
  setRow(dir, "P001-A.A", "done", "0123456789abcdef0123456789abcdef01234567", "evidence/P001-A.A/");
  let s = py(dir, ["status"]);
  assert.equal(s.code, 1, s.out);
  assert.match(s.out, /P001-A\.A: check 1/);
  assert.match(s.out, /^PROGRESS 0\.00%/m);
  put(dir, "README.md", "changed\n");
  const other = commitAll(dir, "touches only README");
  setRow(dir, "P001-A.A", "done", other, "evidence/P001-A.A/");
  s = py(dir, ["status"]);
  assert.match(s.out, /P001-A\.A: check 1/);
  assert.match(s.out, /^PROGRESS 0\.00%/m);
  git(dir, "checkout", "-q", "-b", "side");
  put(dir, "evidence/P001-A.A/note.txt", "on another branch\n");
  const side = commitAll(dir, "side branch");
  git(dir, "checkout", "-q", "main");
  setRow(dir, "P001-A.A", "done", side, "evidence/P001-A.A/");
  s = py(dir, ["status"]);
  assert.match(s.out, /P001-A\.A: check 1/, "a commit outside the current branch does not count");
  setRow(dir, "P001-A.A", "done", ok.commit, "evidence/P001-A.A/");
  assert.match(py(dir, ["status"]).out, /^PROGRESS 7\.14%/m);
}));

test("R5 check 2: a missing tests.txt, a non-zero exit code or a skipped test does not count", () => done(fixture(), (dir) => {
  const a = makeDone(dir, "P001-A.A");
  assert.equal(a.mark.code, 0, a.mark.out);
  const tests = join(dir, "evidence", "P001-A.A", "tests.txt");
  const saved = readFileSync(tests, "utf8");
  rmSync(tests);
  commitAll(dir, "evidence lost");
  let s = py(dir, ["status"]);
  assert.match(s.out, /P001-A\.A: check 2/);
  assert.match(s.out, /^PROGRESS 0\.00%/m);
  writeFileSync(tests, saved.replace(/exit code: 0\s*$/, "exit code: 1\n"));
  commitAll(dir, "a failing run");
  s = py(dir, ["status"]);
  assert.match(s.out, /P001-A\.A: check 2/);
  writeFileSync(tests, saved);
  commitAll(dir, "the passing run again");
  assert.match(py(dir, ["status"]).out, /^PROGRESS 7\.14%/m);
  const b = makeDone(dir, "P001-A.B", { extraTests: "test(\"an extra test that is skipped\", { skip: true }, () => {});\n" });
  assert.notEqual(b.mark.code, 0, "mark refuses a run with a skipped test");
  setRow(dir, "P001-A.B", "done", b.commit, "evidence/P001-A.B/");
  s = py(dir, ["status"]);
  assert.match(s.out, /P001-A\.B: check 2.*skipped/);
  // the same in TAP: a skipped or a todo test does not count
  const c = makeDone(dir, "P001-A.C", { reporter: "tap", extraTests: "test(\"an extra test that is skipped\", { skip: true }, () => {});\n" });
  assert.notEqual(c.mark.code, 0, "mark refuses a TAP run with a skipped test");
  assert.match(c.mark.out, /check 2.*skipped 1/);
  const d = makeDone(dir, "P002-A.1A", { reporter: "tap", extraTests: "test(\"an extra test left to do\", { todo: true }, () => {});\n" });
  assert.notEqual(d.mark.code, 0, "mark refuses a TAP run with a todo test");
  assert.match(d.mark.out, /check 2.*todo 1/);
}));

test("R5 check 2: a warning, no pass, no command line, a Picked up line or an uncommitted run does not count", () => done(fixture(), (dir) => {
  // a runtime warning, in node's spec reporter and in TAP (where node prints it as "# (node:<pid>) Warning: …")
  for (const [id, reporter] of [["P002-A.1B", "spec"], ["P002-A.2A", "tap"]]) {
    const w = makeDone(dir, id, { reporter, body: "process.emitWarning('fixture warning');" });
    assert.notEqual(w.mark.code, 0, `mark refuses a ${reporter} run that printed a warning`);
    assert.match(w.mark.out, /check 2.*warning/, w.mark.out);
  }
  const a = makeDone(dir, "P001-A.A");
  assert.equal(a.mark.code, 0, a.mark.out);
  const tests = join(dir, "evidence", "P001-A.A", "tests.txt");
  const saved = readFileSync(tests, "utf8");
  const edited = {
    "no passing test": saved.replace(/^ℹ pass \d+$/m, "ℹ pass 0"),
    "must start with the command": saved.split("\n").slice(1).join("\n"),
    "Picked up": saved.replace(/^ℹ tests/m, "Picked up JAVA_TOOL_OPTIONS: -Dfixture=1\nℹ tests"),
  };
  for (const [problem, text] of Object.entries(edited)) {
    writeFileSync(tests, text);
    commitAll(dir, problem);
    const s = py(dir, ["status"]);
    assert.match(s.out, new RegExp(`P001-A\\.A: check 2: .*${problem}`), s.out);
    assert.match(s.out, /^PROGRESS 0\.00%/m);
  }
  // evidence counts only when committed: the passing run back on disk, not yet committed, still does not count
  writeFileSync(tests, saved);
  const s = py(dir, ["status"]);
  assert.match(s.out, /P001-A\.A: check 2/, "a run that is not committed does not count");
  assert.match(s.out, /^PROGRESS 0\.00%/m);
  commitAll(dir, "the passing run, committed");
  assert.match(py(dir, ["status"]).out, /^PROGRESS 7\.14%/m);
}));

test("R5 check 2: a pocket that changes a screen needs images in previews", () => done(fixture(), (dir) => {
  const a = makeDone(dir, "P001-A.A", { screen: true });
  assert.notEqual(a.mark.code, 0, a.mark.out);
  assert.match(a.mark.out, /check 2.*previews/);
  put(dir, "previews/P001-A.A/home-dark-hi-small.png", "\x89PNG fixture");
  commitAll(dir, "previews");
  const again = py(dir, ["mark", "P001-A.A", "done"]);
  assert.equal(again.code, 0, again.out);
  assert.match(py(dir, ["status"]).out, /^PROGRESS 7\.14%/m);
}));

test("R6 check 3: a spec-named test that is missing, skipped or absent from the run does not count", () => done(fixture(), (dir) => {
  const a = makeDone(dir, "P001-A.A", { specNames: ["R1 P001-A.A works", "R2 a test nobody wrote"] });
  assert.notEqual(a.mark.code, 0);
  assert.match(a.mark.out, /check 3.*R2 a test nobody wrote/);
  const b = makeDone(dir, "P001-A.B", { call: "test.skip" });
  assert.notEqual(b.mark.code, 0);
  assert.match(b.mark.out, /check 3.*R1 P001-A\.B works.*skipped/);
  put(dir, "scripts/test/elsewhere.test.mjs", "import { test } from \"node:test\";\ntest(\"R2 lives in a file the run did not include\", () => {});\n");
  const c = makeDone(dir, "P001-A.C", { specNames: ["R1 P001-A.C works", "R2 lives in a file the run did not include"] });
  assert.notEqual(c.mark.code, 0);
  assert.match(c.mark.out, /check 3.*R2 lives in a file the run did not include.*tests\.txt/);
  // in TAP, a test counts only on its own "ok N - <name>" line: a longer name that starts the same does not
  const d = makeDone(dir, "P002-A.1A", { reporter: "tap", specNames: ["R1 P002-A.1A works", "R2 short"],
    extraTests: "const listed = [\"R2 short\"];\ntest(\"R2 short and longer\", () => {});\n" });
  assert.notEqual(d.mark.code, 0, "a spec-named test absent from a TAP run does not count");
  assert.match(d.mark.out, /check 3.*R2 short/);
  // the same in node's spec reporter: only "✔ <name> (" counts
  const f = makeDone(dir, "P002-A.2A", { specNames: ["R1 P002-A.2A works", "R2 short"],
    extraTests: "const listed = [\"R2 short\"];\ntest(\"R2 short and longer\", () => {});\n" });
  assert.notEqual(f.mark.code, 0, "a spec-named test absent from a spec-reporter run does not count");
  assert.match(f.mark.out, /check 3.*R2 short/);
  // a spec whose Tests section names no test proves nothing
  const e = makeDone(dir, "P002-A.1B", { specNames: [] });
  assert.notEqual(e.mark.code, 0);
  assert.match(e.mark.out, /check 3.*names no test/);
  assert.match(py(dir, ["status"]).out, /^PROGRESS 0\.00%/m);
}));

test("R7 mark refuses done unless checks 1 to 3 pass", () => done(fixture(), (dir) => {
  let r = py(dir, ["mark", "P001-A.A", "done"]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /check 3: expected one committed spec/);
  assert.match(row(dir, "P001-A.A"), /,todo,/);
  const red = makeDone(dir, "P001-A.B", { body: "throw new Error('red');" });
  assert.equal(red.mark.code, 1, red.mark.out);
  assert.match(red.mark.out, /check 2/);
  assert.match(row(dir, "P001-A.B"), /,todo,/);
  r = py(dir, ["mark", "P001-A.B", "doing"]);
  assert.equal(r.code, 0, r.out);
  assert.match(row(dir, "P001-A.B"), /,doing,/);
  assert.equal(py(dir, ["mark", "P001-A.B", "finished"]).code, 2);
}));

test("R8 update re-runs done pockets and moves a failing one back to doing", () => done(fixture(), (dir) => {
  for (const id of ["P001-A.A", "P001-A.B", "P001-A.C"]) { const m = makeDone(dir, id); assert.equal(m.mark.code, 0, m.mark.out); }
  commitAll(dir, "ledger");
  put(dir, "scripts/test/P001-A.B.test.mjs", "import { test } from \"node:test\";\ntest(\"R1 P001-A.B works\", () => { throw new Error(\"regressed\"); });\n");
  commitAll(dir, "a later change breaks P001-A.B");
  const u = py(dir, ["update", "--now", "P001-A.D", "--blocked", "kuch nahi", "--next", "P001-A.E", "--seed", "7"]);
  assert.equal(u.code, 0, u.out);
  assert.match(u.out, /Jaanch: 3 random done pockets dobara test kiye: 2\/3 pass.*P001-A\.B/);
  assert.match(row(dir, "P001-A.B"), /,doing,/);
  assert.match(row(dir, "P001-A.A"), /,done,/);
  assert.match(u.out, /^PROGRESS 14\.28%  \(2 \/ 14 pockets\)/m);
}));

test("R9 update puts a six-line entry with IST time at the top of PROGRESS.md and reports a changed total", () => done(fixture(), (dir) => {
  const m = makeDone(dir, "P001-A.A");
  assert.equal(m.mark.code, 0, m.mark.out);
  const statusLine = py(dir, ["status"]).out.split("\n")[0];
  const u1 = py(dir, ["update", "--now", "P001-A.B: map", "--blocked", "", "--next", "P001-A.C"]);
  assert.equal(u1.code, 0, u1.out);
  const block = (md) => md.split("```text\n")[1].split("\n```")[0].split("\n");
  const md1 = readFileSync(join(dir, "PROGRESS.md"), "utf8");
  const e1 = block(md1);
  assert.equal(e1.length, 6, md1);
  assert.equal(e1[0], statusLine);
  assert.match(e1[0], /at 14:00 IST$/);
  assert.match(md1, /^## 2026-12-08 14:00 IST$/m);
  assert.equal(e1[2], "Abhi chal raha: P001-A.B: map");
  assert.equal(e1[3], "Atka hua: kuch nahi");
  assert.match(e1[4], /^Jaanch: /);
  assert.equal(e1[5], "Agla: P001-A.C");
  assert.equal(py(dir, ["add", "P001-A.S4", "--title", "Move the old folders"]).code, 0);
  const n = makeDone(dir, "P001-A.B");
  assert.equal(n.mark.code, 0, n.mark.out);
  const u2 = py(dir, ["update", "--now", "x", "--blocked", "y", "--next", "z"], { PROGRESS_NOW: "2026-12-08T17:10:00+05:30" });
  assert.equal(u2.code, 0, u2.out);
  const md2 = readFileSync(join(dir, "PROGRESS.md"), "utf8");
  const e2 = block(md2);
  assert.equal(e2.length, 6, md2);
  assert.equal(e2[0], "PROGRESS 13.33%  (2 / 15 pockets)   scripts/progress.py at 17:10 IST");
  assert.match(e2[1], /^Pichhle 3 ghante 10 min \(14:00 IST se\): \+6\.19% \(1 pocket\): P001-A\.B/);
  assert.match(e2[1], /total badla: 14 → 15/);
  assert.ok(md2.indexOf("## 2026-12-08 17:10 IST") < md2.indexOf("## 2026-12-08 14:00 IST"), "the newest entry is first");
}));

test("R10 record keeps the command, the output and the exit code, drops only Picked up lines, and refuses secrets", () => done(fixture(), (dir) => {
  const cmd = "echo first line; echo 'Picked up JAVA_TOOL_OPTIONS: -Dfixture=1' >&2; echo last line; exit 3";
  const r = py(dir, ["record", "P001-A.A", "--", cmd]);
  assert.equal(r.code, 3, r.out);
  const t = readFileSync(join(dir, "evidence", "P001-A.A", "tests.txt"), "utf8").trimEnd().split("\n");
  assert.equal(t[0], "$ " + cmd);
  assert.match(t[1], /^# recorded 2026-12-08 14:00 IST .*Picked up/);
  assert.deepEqual(t.slice(2), ["first line", "last line", "exit code: 3"]);
  const planted = "api" + "_key=" + "Q".repeat(20);
  const bad = py(dir, ["record", "P001-A.B", "--", `echo ${planted}`]);
  assert.equal(bad.code, 4, bad.out);
  assert.equal(existsSync(join(dir, "evidence", "P001-A.B", "tests.txt")), false, "nothing is saved");
  assert.doesNotMatch(bad.out, /QQQQQQQQQQQQ/, "the refused value is never printed");
  assert.equal(py(dir, ["record", "P009-A.Q", "--", "true"]).code, 2, "the pocket must be in the ledger");
}));
