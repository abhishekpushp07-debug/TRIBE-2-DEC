// P005 B/M (REQ-1409, REQ-1410, D-145): the tests-first gate, tested in a throwaway git repository.
// P001-A.GP R16: the gate also fails on a false or stale card and on stale or survived mutation evidence.
import { after, afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, chmodSync, copyFileSync, existsSync, mkdtempSync, writeFileSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { judge } from "../redlog.mjs";
const S = join(import.meta.dirname, "..");
// R46 (K8): every fixture of this file lies under one prefix of its own, with the pid, so no other run shares it; each is
// removed after its test, failed or not, and the last hook checks that none is left.
const PREFIX = `gp-gate-${process.pid}-`, made = [];
const tmp = () => { const d = mkdtempSync(join(tmpdir(), PREFIX)); made.push(d); return d; };
afterEach(() => { for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true, maxRetries: 3 }); });
after(() => assert.deepEqual(readdirSync(tmpdir()).filter((n) => n.startsWith(PREFIX)), [], "the tool tests leave no temp folder"));
// Fixture commits carry fixed dates, so a card's age against its files is known.
const on = (date) => ({ ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date });
const put = (d, p, text) => { mkdirSync(dirname(join(d, p)), { recursive: true }); writeFileSync(join(d, p), text); };
const commit = (d, date) => { for (const a of [["add", "-A"], ["commit", "-qm", date]]) execFileSync("git", a, { cwd: d, env: on(date) }); };
function repo(init = []) {
  const d = tmp(); const g = (...a) => execFileSync("git", a, { cwd: d, encoding: "utf8", env: on("2026-01-01T00:00:00Z") });
  g("init", "-q", ...init); g("config", "user.email", "t@t"); g("config", "user.name", "t");
  mkdirSync(join(d, "src")); mkdirSync(join(d, "test")); writeFileSync(join(d, "src", "old.ts"), "export const a = 1;\n");
  // The gate runs the repository's own scripts/summaries.mjs on its specs/ folder, so the fixture holds both, and the git
  // runner summaries.mjs imports (R48) once it exists. P001-A.CRUCIAL R5: the gate also runs scripts/crucial.mjs, which reads
  // task lines with scripts/task-lines.mjs; the first commit holds a crucial-paths list whose entries each match a file of the
  // fixture (so the check warns of none), and the second pins the first as the anchor, so the check passes.
  mkdirSync(join(d, "scripts")); mkdirSync(join(d, "specs"));
  for (const f of ["summaries.mjs", "hardened-git.mjs", "crucial.mjs", "task-lines.mjs"]) if (existsSync(join(S, f))) copyFileSync(join(S, f), join(d, "scripts", f));
  put(d, "plan/crucial-paths.txt", "plan/crucial-paths.txt\nplan/crucial-anchor.txt\nscripts/\n");
  g("add", "."); g("commit", "-qm", "base");
  const base = g("rev-parse", "HEAD").trim(); put(d, "plan/crucial-anchor.txt", `${base}\n`);
  writeFileSync(join(d, "gate.config.json"), JSON.stringify({ phase: "PX", base, production: ["src/"], ledger: "redlogs" })); g("add", "."); g("commit", "-qm", "cfg");
  return { d, g };
}
const run = (d, script, args) => spawnSync(process.execPath, [join(S, script), ...args], { cwd: d, encoding: "utf8", env: { ...process.env, GATE_ROOT: d } });
const failing = (d, name, body) => { writeFileSync(join(d, "test", name), `import { test } from "node:test"; import assert from "node:assert/strict";\n${body}\n`); return `node --test test/${name}`; };
// The gate's exit code and its JSON line, whose shape stays as it was, with the crucial check's warnings last (P001-A.CRUCIAL R5).
function gate(d, env = {}) {
  const r = spawnSync(process.execPath, [join(S, "gate.mjs"), "check"], { cwd: d, encoding: "utf8", env: { ...process.env, GATE_ROOT: d, ...env } }); assert.ok(r.stdout, r.stderr); const out = JSON.parse(r.stdout);
  assert.deepEqual(Object.keys(out), ["gate_ok", "phase", "red_logs", "production_files_changed", "problems", "crucial_warnings"]);
  return { status: r.status, ...out };
}

test("M a red log that is only an import error is rejected", () => {
  const { d } = repo();
  const r = run(d, "redlog.mjs", ["record", "PX-B", "--covers", "src/new.ts", "--", "bash", "-c", failing(d, "imp.test.mjs", 'import "./missing.mjs"; test("t", () => {});')]);
  assert.equal(r.status, 1); assert.match(r.stderr, /rejected: .*(import|setup)/);
});
test("M an assertion red log is recorded with time, HEAD and the uncommitted files", () => {
  const { d } = repo(); writeFileSync(join(d, "notes.txt"), "wip");
  const r = run(d, "redlog.mjs", ["record", "PX-B", "--covers", "src/new.ts", "--", "bash", "-c", failing(d, "a.test.mjs", 'test("t", () => assert.equal(1, 2));')]);
  assert.equal(r.status, 0, r.stderr); const e = JSON.parse(r.stdout);
  assert.match(e.recorded_at, /^\d{4}-\d{2}-\d{2}T/); assert.match(e.head, /^[0-9a-f]{40}$/); assert.ok(e.uncommitted.some((l) => l.includes("notes.txt")));
  assert.deepEqual(e.covers, [{ path: "src/new.ts", at_base: null, at_record: null }]);
});
test("redlog: the log holds no machine path", () => {
  const { d } = repo();
  // The failing test prints the repository root and a path in the OS temp folder, as real test output does.
  const cmd = failing(d, "path.test.mjs", 'import { tmpdir } from "node:os";\ntest("t", () => assert.equal(`${process.cwd()} ${tmpdir()}/x`, ""));');
  const r = run(d, "redlog.mjs", ["record", "PX-P", "--covers", "src/new.ts", "--", "bash", "-c", cmd]); assert.equal(r.status, 0, r.stderr);
  const log = readFileSync(join(d, "redlogs", "PX-P.log"), "utf8");
  // The root is masked first, so a repository inside the temp folder reads <repo>, not <tmp>/…
  assert.match(log, /<repo> <tmp>\/x/);
  assert.equal(log.includes(d), false); assert.equal(log.includes(tmpdir()), false);
});
test("B the gate passes when the covered file is created after its red log", () => {
  const { d } = repo();
  assert.equal(run(d, "redlog.mjs", ["record", "PX-B", "--covers", "src/new.ts", "--", "bash", "-c", failing(d, "a.test.mjs", 'test("t", () => assert.equal(1, 2));')]).status, 0);
  writeFileSync(join(d, "src", "new.ts"), "export const b = 2;\n");
  const r = run(d, "gate.mjs", ["check"]); assert.equal(r.status, 0, r.stdout + r.stderr);
});
test("B the gate fails and names a covered file that was written before its red log", () => {
  const { d } = repo(); writeFileSync(join(d, "src", "new.ts"), "export const b = 2;\n");
  run(d, "redlog.mjs", ["record", "PX-B", "--covers", "src/new.ts", "--", "bash", "-c", failing(d, "a.test.mjs", 'test("t", () => assert.equal(1, 2));')]);
  const r = run(d, "gate.mjs", ["check"]); assert.equal(r.status, 1); assert.match(r.stdout, /src\/new\.ts.*before its red log/);
});
test("B the gate fails and names a production file changed since the phase base with no red log at all", () => {
  const { d } = repo(); writeFileSync(join(d, "src", "old.ts"), "export const a = 3;\n");
  const r = run(d, "gate.mjs", ["check"]); assert.equal(r.status, 1); assert.match(r.stdout, /src\/old\.ts.*no red log/);
});

test("B a later pocket may add a red log for a file an earlier pocket already brought under test-first", () => {
  const { d } = repo();
  assert.equal(run(d, "redlog.mjs", ["record", "PX-1", "--covers", "src/new.ts", "--", "bash", "-c", failing(d, "a.test.mjs", 'test("t", () => assert.equal(1, 2));')]).status, 0);
  writeFileSync(join(d, "src", "new.ts"), "export const b = 2;\n");
  assert.equal(run(d, "redlog.mjs", ["record", "PX-2", "--covers", "src/new.ts", "--", "bash", "-c", failing(d, "b.test.mjs", 'test("t2", () => assert.equal(3, 4));')]).status, 0);
  writeFileSync(join(d, "src", "new.ts"), "export const b = 3;\n");
  const r = run(d, "gate.mjs", ["check"]); assert.equal(r.status, 0, JSON.stringify(r.stdout));
});

test("B code under src/testing/ is production (imported by the app) and needs a red log; only test/ folders and .test. files are exempt", () => {
  const { d } = repo(); mkdirSync(join(d, "src", "testing")); writeFileSync(join(d, "src", "testing", "probe.ts"), "export const p = 1;\n");
  const r = run(d, "gate.mjs", ["check"]); assert.equal(r.status, 1, JSON.stringify(r.stdout)); assert.match(r.stdout, /src\/testing\/probe\.ts: production file changed/);
});

test("B a deleted production file needs no red log (nothing was written), an added or edited one still does", () => {
  const { d, g } = repo(); g("rm", "-q", "src/old.ts"); g("commit", "-qm", "remove old");
  const r = run(d, "gate.mjs", ["check"]); assert.equal(r.status, 0, JSON.stringify(r.stdout));
  mkdirSync(join(d, "src"), { recursive: true }); writeFileSync(join(d, "src", "fresh.ts"), "export const f = 1;\n"); const r2 = run(d, "gate.mjs", ["check"]); assert.equal(r2.status, 1); assert.match(r2.stdout, /src\/fresh\.ts/);
});

test("M a covered path that does not exist yet (even with [brackets]) is recorded as absent, so creating it after the red log passes", () => {
  const { d } = repo(); mkdirSync(join(d, "src", "item"), { recursive: true });
  assert.equal(run(d, "redlog.mjs", ["record", "PX-BR", "--covers", "src/item/[id].ts", "--", "bash", "-c", failing(d, "br.test.mjs", 'test("t", () => assert.equal(1, 2));')]).status, 0);
  const led = JSON.parse(readFileSync(join(d, "redlogs", "PX-BR.json"), "utf8")); assert.equal(led.covers[0].at_base, null); assert.equal(led.covers[0].at_record, null);
  writeFileSync(join(d, "src", "item", "[id].ts"), "export const x = 1;\n"); const r = run(d, "gate.mjs", ["check"]); assert.equal(r.status, 0, JSON.stringify(r.stdout));
});

test("B a base file that was deleted, then red-logged while absent, then written again passes: its new content came after the red log", () => {
  const { d, g } = repo(); g("rm", "-q", "src/old.ts"); mkdirSync(join(d, "src"), { recursive: true });
  assert.equal(run(d, "redlog.mjs", ["record", "PX-RE", "--covers", "src/old.ts", "--", "bash", "-c", failing(d, "re.test.mjs", 'test("t", () => assert.equal(1, 2));')]).status, 0);
  writeFileSync(join(d, "src", "old.ts"), "export const a = 2;\n"); const r = run(d, "gate.mjs", ["check"]); assert.equal(r.status, 0, JSON.stringify(r.stdout));
});

test("gate: a stale card fails the gate", () => {
  const { d } = repo();
  put(d, "docs/guide.md", "one\n"); put(d, "specs/PX/CARD.md", "# PX\nGuide: `docs/guide.md`.\n"); commit(d, "2026-03-01T10:00:00Z");
  // A card committed with the files it names passes.
  assert.deepEqual(gate(d).problems, []);
  // A later commit changes a file it names and leaves the card as it was.
  put(d, "docs/guide.md", "two\n"); commit(d, "2026-03-02T10:00:00Z");
  const r = gate(d);
  assert.equal(r.status, 1); assert.equal(r.gate_ok, false);
  assert.deepEqual(r.problems, ["stale card: specs/PX/CARD.md: older than docs/guide.md"]);
});

test("gate: a false card fails the gate", () => {
  const { d } = repo();
  put(d, "plan/02-decision-register.md", "## D-001 · One\n- **Choice:** (a)\n"); put(d, "tests/a.test.mjs", "// t one\n");
  put(d, "specs/PX/CARD.md", '# PX\nCode: `src/old.ts`. Decision: D-001.\nTest: "t one"\n'); commit(d, "2026-03-01T10:00:00Z");
  // A card whose path, test and decision all exist passes.
  assert.deepEqual(gate(d).problems, []);
  // A card that names a missing path, a test nobody wrote and an unknown decision: each false item is a problem.
  put(d, "specs/PX/CARD.md", '# PX\nCode: `src/gone.ts`. Decision: D-999.\nTest: "a test nobody wrote"\n'); commit(d, "2026-03-02T10:00:00Z");
  const r = gate(d);
  assert.equal(r.status, 1); assert.equal(r.gate_ok, false);
  assert.deepEqual(r.problems, [
    "false card: specs/PX/CARD.md: path does not exist: src/gone.ts",
    'false card: specs/PX/CARD.md: no test named "a test nobody wrote"',
    "false card: specs/PX/CARD.md: unknown D-999",
  ]);
});

// A defects list with two defects on file, and the evidence scripts/mutate.mjs writes for it (R21); more changes the evidence.
const NOT_EVIDENCE = "not mutation evidence (needs planted, caught, survived, list, list_blob, test and blobs)";
function listed(d, id, file, survived = [], more = {}, extra = {}) {
  const blob = (p) => execFileSync("git", ["hash-object", "--", p], { cwd: d, encoding: "utf8" }).trim();
  const list = `specs/PX/defects/${id}.json`, test = extra.test ?? ["node", "--test", "test/lib.test.mjs"];
  put(d, list, JSON.stringify({ id, test, timeout_s: 9, defects: [1, 2].map((n) => ({ id: `d${n}`, file, find: "1", replace: `${n + 1}`, covers: "R1" })), ...extra }));
  put(d, `evidence/${id}/mutations.json`, JSON.stringify({ planted: 2, caught: 2 - survived.length, survived, list, list_blob: blob(list), test,
    blobs: { [file]: blob(file), "test/lib.test.mjs": blob("test/lib.test.mjs") }, ...more }));
}
function libRepo(...files) {
  const r = repo(); put(r.d, "test/lib.test.mjs", "// the tests of lib/\n");
  for (const f of files) put(r.d, `lib/${f}.mjs`, `export const ${f} = 1;\n`);
  return r;
}

test("gate: stale or survived mutation evidence fails the gate", () => {
  const { d } = libRepo("a", "b", "c");
  listed(d, "PX.a", "lib/a.mjs"); listed(d, "PX.b", "lib/b.mjs");
  // A folder of other evidence, without mutations.json, is not mutation evidence and is not checked.
  put(d, "evidence/PX.notes/tests.txt", "ok\n"); commit(d, "2026-03-01T10:00:00Z");
  // Evidence whose files are as they were tested, with no survivor, passes.
  assert.deepEqual(gate(d).problems, []);
  // A tested file changes, another is deleted, a new run lists a survivor, and one file is not evidence at all.
  put(d, "lib/a.mjs", "export const a = 2;\n"); rmSync(join(d, "lib", "b.mjs")); listed(d, "PX.c", "lib/c.mjs", ["d2"]); put(d, "evidence/PX.d/mutations.json", "{");
  const r = gate(d);
  assert.equal(r.status, 1); assert.equal(r.gate_ok, false);
  assert.deepEqual(r.problems, [
    "evidence/PX.a/mutations.json: lib/a.mjs changed since the mutation run",
    "evidence/PX.b/mutations.json: lib/b.mjs is gone",
    "evidence/PX.c/mutations.json: survived: d2",
    `evidence/PX.d/mutations.json: ${NOT_EVIDENCE}`,
  ]);
});

test("gate: evidence that does not match its list fails the gate", () => {
  const f = "evidence/PX.a/mutations.json", L = "specs/PX/defects/PX.a.json";
  const ok = libRepo("a"); listed(ok.d, "PX.a", "lib/a.mjs"); commit(ok.d, "2026-03-01T10:00:00Z");
  assert.deepEqual(gate(ok.d).problems, []);
  // Each case starts from that passing evidence and changes one thing.
  const cases = [
    [(d) => listed(d, "PX.a", "lib/a.mjs", [], { list_blob: undefined }), [`${f}: ${NOT_EVIDENCE}`]],
    [(d) => listed(d, "PX.a", "lib/a.mjs", [], { blobs: undefined }), [`${f}: ${NOT_EVIDENCE}`]],
    [(d) => put(d, f, JSON.stringify({ planted: 15, caught: 0, survived: [], blobs: {} })), [`${f}: ${NOT_EVIDENCE}`]],
    [(d) => listed(d, "PX.a", "lib/a.mjs", [], { planted: 3, caught: 3 }), [`${f}: planted 3, but the list has 2 defects`]],
    [(d) => listed(d, "PX.a", "lib/a.mjs", [], { caught: 0 }), [`${f}: planted 2, but caught + survived is 0`]],
    [(d) => listed(d, "PX.a", "lib/a.mjs", [], { blobs: {} }), [`${f}: no blobs`]],
    // The tests were weakened after the run, or the list was edited, removed or broken.
    [(d) => put(d, "test/lib.test.mjs", "// gutted\n"), [`${f}: test/lib.test.mjs changed since the mutation run`]],
    [(d) => put(d, L, readFileSync(join(d, L), "utf8").replace("R1", "R2")), [`${f}: ${L} changed since the mutation run`]],
    [(d) => rmSync(join(d, L)), [`${f}: ${L} is gone`]],
    [(d) => put(d, L, "{"), [`${f}: ${L} changed since the mutation run`, `${f}: ${L} is not a defects list`, `${L}: never run`]],
    // Evidence moved to a folder that is not its list's id: the list is then also never run.
    [(d) => renameSync(join(d, "evidence", "PX.a"), join(d, "evidence", "PX.b")), ["evidence/PX.b/mutations.json: the list's id is PX.a, not PX.b", `${L}: never run`]],
  ];
  for (const [change, problems] of cases) {
    const { d } = libRepo("a"); listed(d, "PX.a", "lib/a.mjs"); commit(d, "2026-03-01T10:00:00Z");
    change(d);
    const r = gate(d);
    assert.equal(r.status, 1); assert.deepEqual(r.problems, problems);
  }
});

test("gate: a defects list never run fails the gate", () => {
  const { d } = libRepo("a"); listed(d, "PX.a", "lib/a.mjs");
  // A list with no evidence folder of its id, and a file that is not even a list, are named; other files are not lists.
  put(d, "specs/PX/defects/PX.b.json", JSON.stringify({ id: "PX.b", test: ["node"], timeout_s: 9, defects: [] }));
  put(d, "specs/PY/defects/bad.json", "{"); put(d, "specs/PY/defects/notes.md", "not a list\n");
  // An id that is not a plain name never ran either, even when it leads to someone else's evidence.
  put(d, "specs/PY/defects/escape.json", JSON.stringify({ id: "../evidence/PX.a", test: ["node"], timeout_s: 9, defects: [] }));
  const r = gate(d);
  assert.equal(r.status, 1);
  assert.deepEqual(r.problems, ["specs/PX/defects/PX.b.json: never run", "specs/PY/defects/bad.json: never run", "specs/PY/defects/escape.json: never run"]);
});

// Fixes after the fix-diff review of 10 Dec, round 2 (R32 to R36).
// The evidence a clean run of the list at path writes into evidence/<dir>/: as listed() does, for any list.
function ranClean(d, path, dir) {
  ranWith(d, path, dir, [...JSON.parse(readFileSync(join(d, path), "utf8")).defects.map((x) => x.file), "test/lib.test.mjs"]);
}
// The same, with the blobs of the files named, from the root, as scripts/mutate.mjs names them; a "test" that is not an array
// (which scripts/mutate.mjs refuses) is written as ["node"].
function ranWith(d, path, dir, files) {
  const blob = (p) => execFileSync("git", ["hash-object", "--", p], { cwd: d, encoding: "utf8" }).trim(), l = JSON.parse(readFileSync(join(d, path), "utf8"));
  put(d, `evidence/${dir}/mutations.json`, JSON.stringify({ planted: l.defects.length, caught: l.defects.length, survived: [], list: path, list_blob: blob(path),
    test: Array.isArray(l.test) ? l.test : ["node"], blobs: Object.fromEntries(files.map((p) => [p, blob(p)])) }));
}

test("gate: evidence from another list with the same id fails the gate", () => {
  const f = "evidence/PX.a/mutations.json", L = "specs/PX/defects/PX.a.json", C = "specs/PY/defects/copy.json";
  const trimmed = (d) => { const l = JSON.parse(readFileSync(join(d, L), "utf8")); return JSON.stringify({ ...l, defects: l.defects.slice(0, 1) }); };
  const cases = [
    // fxC1 N1: a trimmed copy of the list, kept outside specs/ with the same id, was run in its place.
    [(d) => { put(d, "scratch/PX.a.json", trimmed(d)); ranClean(d, "scratch/PX.a.json", "PX.a"); },
      [`${f}: its list scratch/PX.a.json is not one of the specs/*/defects/*.json files`, `${L}: never run: ${f} is the evidence of scratch/PX.a.json`]],
    // Two lists under specs/ with one id: the evidence of one is not the evidence of the other.
    [(d) => put(d, C, trimmed(d)), [`${L} and ${C} have the same id PX.a`, `${C}: never run: ${f} is the evidence of ${L}`]],
    [(d) => { put(d, C, trimmed(d)); ranClean(d, C, "PX.a"); }, [`${L}: never run: ${f} is the evidence of ${C}`, `${L} and ${C} have the same id PX.a`]],
    // A folder of other evidence, without mutations.json, is not a run of the list with its id.
    [(d) => { listed(d, "PX.b", "lib/a.mjs"); rmSync(join(d, "evidence", "PX.b", "mutations.json")); put(d, "evidence/PX.b/tests.txt", "ok\n"); },
      ["specs/PX/defects/PX.b.json: never run"]],
  ];
  for (const [change, problems] of cases) {
    const { d } = libRepo("a"); listed(d, "PX.a", "lib/a.mjs"); commit(d, "2026-03-01T10:00:00Z");
    assert.deepEqual(gate(d).problems, []);
    change(d);
    const r = gate(d);
    assert.equal(r.status, 1); assert.deepEqual(r.problems, problems);
  }
});

test("gate: evidence missing a test file's blob fails the gate", () => {
  const f = "evidence/PX.a/mutations.json";
  const blobs = (d, ...ps) => Object.fromEntries(ps.map((p) => [p, execFileSync("git", ["hash-object", "--", p], { cwd: d, encoding: "utf8" }).trim()]));
  // Evidence that binds every file passes: an option, a missing file, a folder and an argument longer than a file name may be
  // (R35) in the command need no blob, and a file argument counts however it is written.
  const ok = libRepo("a"); put(ok.d, "test/helper.mjs", "// read by the tests\n");
  listed(ok.d, "PX.a", "lib/a.mjs", [], { blobs: blobs(ok.d, "lib/a.mjs", "test/lib.test.mjs", "test/helper.mjs") },
    { test: ["node", "--test", "./test/lib.test.mjs", "missing.mjs", "test", "void 0; ".repeat(40)], binds: ["test/helper.mjs"] });
  assert.deepEqual(gate(ok.d).problems, []);
  const cases = [
    // fxC1 N4: the test file's blob is dropped from the evidence and the test is gutted.
    [(d) => { listed(d, "PX.a", "lib/a.mjs", [], { blobs: blobs(d, "lib/a.mjs") }); put(d, "test/lib.test.mjs", "// gutted\n"); }, [`${f}: no blob for test/lib.test.mjs`]],
    [(d) => listed(d, "PX.a", "lib/a.mjs", [], { blobs: blobs(d, "test/lib.test.mjs") }), [`${f}: no blob for lib/a.mjs`]],
    // A file the list binds, which no argument of the command names.
    [(d) => { put(d, "test/helper.mjs", "// read by the tests\n"); listed(d, "PX.a", "lib/a.mjs", [], {}, { binds: ["test/helper.mjs"] }); }, [`${f}: no blob for test/helper.mjs`]],
    // Evidence of another command.
    [(d) => listed(d, "PX.a", "lib/a.mjs", [], { test: ["node", "--test", "test/other.test.mjs"] }), [`${f}: its test is not the list's test`]],
  ];
  for (const [change, problems] of cases) {
    const { d } = libRepo("a");
    change(d);
    const r = gate(d);
    assert.equal(r.status, 1); assert.deepEqual(r.problems, problems);
  }
});

// Killing tests for the plants the round-2 test-strength reviewer saw survive (R47, K16).
test("gate: a path in a list counts however it is written", () => {
  // R2t: the list names its defect's file as ./lib/a.mjs and binds ./test/h.mjs; the evidence names them from the root, as
  // scripts/mutate.mjs writes it. A test argument that is a link to a file outside the root is not a file of the root: no blob.
  const { d } = libRepo("a"), out = tmp(), L = "specs/PX/defects/PX.a.json";
  writeFileSync(join(out, "x.mjs"), ""); symlinkSync(join(out, "x.mjs"), join(d, "test", "out.mjs")); put(d, "test/h.mjs", "// helper\n");
  put(d, L, JSON.stringify({ id: "PX.a", test: ["node", "--test", "test/lib.test.mjs", "test/out.mjs"], binds: ["./test/h.mjs"], timeout_s: 9,
    defects: [{ id: "d1", file: "./lib/a.mjs", find: "1", replace: "2", covers: "R1" }] }));
  ranWith(d, L, "PX.a", ["lib/a.mjs", "test/lib.test.mjs", "test/h.mjs"]);
  assert.deepEqual(gate(d).problems, []);
});

test("gate: a malformed list is a problem, not a crash", () => {
  // R2t: a "test" that is not an array, and a defect that is null: the gate names a problem and still prints its line.
  const f = "evidence/PX.a/mutations.json", L = "specs/PX/defects/PX.a.json", good = { id: "d1", file: "lib/a.mjs", find: "1", replace: "2", covers: "R1" };
  for (const [change, problem] of [[{ test: "node --test test/lib.test.mjs" }, `${f}: its test is not the list's test`], [{ defects: [null, good] }, `${f}: no blob for undefined`]]) {
    const { d } = libRepo("a");
    put(d, L, JSON.stringify({ id: "PX.a", test: ["node", "--test", "test/lib.test.mjs"], timeout_s: 9, defects: [good], ...change }));
    ranWith(d, L, "PX.a", ["lib/a.mjs", "test/lib.test.mjs"]);
    const r = gate(d);
    assert.equal(r.status, 1); assert.deepEqual(r.problems, [problem]);
  }
});

test("gate: a list under specs/ outside a defects folder is not a defects list", () => {
  // R2t: only specs/*/defects/*.json are defects lists, not any file under specs/.
  const { d } = libRepo("a"), L = "specs/PX/PX.z.json";
  put(d, L, JSON.stringify({ id: "PX.z", test: ["node", "--test", "test/lib.test.mjs"], timeout_s: 9, defects: [{ id: "d1", file: "lib/a.mjs", find: "1", replace: "2", covers: "R1" }] }));
  ranWith(d, L, "PX.z", ["lib/a.mjs", "test/lib.test.mjs"]);
  const r = gate(d);
  assert.equal(r.status, 1); assert.deepEqual(r.problems, [`evidence/PX.z/mutations.json: its list ${L} is not one of the specs/*/defects/*.json files`]);
});

const LEFTOVER = "a mutation run is in progress or was interrupted; if none is running, run node scripts/mutate.mjs --restore";
test("gate: a leftover .mutate-backup fails the gate", () => {
  const { d } = repo();
  // A mutation run holds .mutate-backup while it runs; one left behind means a file may still be planted.
  put(d, ".mutate-backup/manifest.json", JSON.stringify({ files: [] }));
  const r = gate(d);
  assert.equal(r.status, 1);
  assert.deepEqual(r.problems, [LEFTOVER]);
});

test("gate: a tracked .mutate-backup fails the gate", () => {
  const M = join(S, "mutate.mjs"), STUB = "export const a = 0;\n";
  const TRACKED = "git tracks .mutate-backup: a mutation backup is never committed; run git rm -r --cached .mutate-backup";
  // A crafted backup, committed: its manifest names src/old.ts as planted, and its "original" copy is a stub. R2t: a copy
  // committed alone, with no manifest, is tracked all the same.
  for (const manifest of [true, false]) {
    const { d, g } = repo(), blob = (args, input) => execFileSync("git", ["hash-object", ...args], { cwd: d, input, encoding: "utf8" }).trim();
    if (manifest) put(d, ".mutate-backup/manifest.json", JSON.stringify({ files: [{ path: "src/old.ts", original: blob(["--stdin"], STUB), planted: blob(["--", "src/old.ts"]) }] }));
    put(d, ".mutate-backup/copies/src%2Fold.ts", STUB);
    put(d, "lists/PX.l.json", JSON.stringify({ id: "PX.l", test: ["node", "--test", "test/t.test.mjs"], timeout_s: 9, defects: [{ id: "d", file: "src/old.ts", find: "1", replace: "2", covers: "R1" }] }));
    commit(d, "2026-03-01T10:00:00Z");
    assert.deepEqual(gate(d).problems, [LEFTOVER, TRACKED], `manifest: ${manifest}`);
    // A run and --restore refuse it too, and change nothing.
    const refused = (args) => {
      const r = spawnSync(process.execPath, [M, ...args], { cwd: d, encoding: "utf8" });
      assert.equal(r.status, 2, `${args[0]}: ${r.stdout}`); assert.match(r.stderr, /git tracks \.mutate-backup/, args[0]);
      assert.equal(g("status", "--porcelain").split("\n").filter((l) => !l.startsWith(" D .mutate-backup/")).join(""), "", args[0]);
    };
    for (const args of [["--restore"], ["lists/PX.l.json"]]) refused(args);
    // Tracked but gone from the working tree, it still fails the gate, and --restore still refuses: git is asked first.
    rmSync(join(d, ".mutate-backup"), { recursive: true });
    assert.deepEqual(gate(d).problems, [TRACKED], `manifest: ${manifest}`);
    refused(["--restore"]);
  }
});

test("gate: a summaries crash fails the gate", () => {
  const { d } = repo();
  const gone = (script) => { writeFileSync(join(d, "scripts", "summaries.mjs"), script); const r = gate(d); return r; };
  // an exit code other than 0 or 1, a silent exit 1, and a missing script: each command's failure is a problem naming it
  for (const [script, exit] of [["process.exit(7);\n", 7], ["process.exit(1);\n", 1]]) {
    const r = gone(script);
    assert.equal(r.status, 1); assert.equal(r.gate_ok, false);
    assert.deepEqual(r.problems, [`scripts/summaries.mjs check failed (exit ${exit}): no message`, `scripts/summaries.mjs stale failed (exit ${exit}): no message`]);
  }
  rmSync(join(d, "scripts", "summaries.mjs"));
  const r = gate(d);
  assert.equal(r.status, 1); assert.equal(r.gate_ok, false);
  assert.equal(r.problems.length, 2);
  assert.match(r.problems[0], /^scripts\/summaries\.mjs check failed \(exit 1\): Error/);
  assert.match(r.problems[1], /^scripts\/summaries\.mjs stale failed \(exit 1\): Error/);
});

test("gate: summaries lines that do not start with specs/ are a failure, not false cards", () => {
  const { d } = repo();
  writeFileSync(join(d, "scripts", "summaries.mjs"), 'console.error("something odd");\nprocess.exit(1);\n');
  const r = gate(d);
  assert.equal(r.status, 1);
  assert.deepEqual(r.problems, ["scripts/summaries.mjs check failed (exit 1): no message", "scripts/summaries.mjs stale failed (exit 1): no message"]);
});

test("gate: production files without a red log are named in sorted order", () => {
  const { d } = repo();
  writeFileSync(join(d, "src", "z.ts"), "export const z = 1;\n"); commit(d, "2026-03-01T10:00:00Z");
  writeFileSync(join(d, "src", "a.ts"), "export const a = 1;\n");
  const r = gate(d);
  assert.equal(r.status, 1);
  assert.deepEqual(r.problems.map((p) => p.split(":")[0]), ["src/a.ts", "src/z.ts"]);
});

test("gate: a file without a blobs list is not mutation evidence", () => {
  const { d } = repo();
  put(d, "evidence/PX.e/mutations.json", JSON.stringify({ planted: 1, caught: 1, survived: [] })); commit(d, "2026-03-01T10:00:00Z");
  const r = gate(d);
  assert.equal(r.status, 1);
  assert.deepEqual(r.problems, [`evidence/PX.e/mutations.json: ${NOT_EVIDENCE}`]);
});

test("redlog: the log masks a root reached through a link", () => {
  const { d } = repo(); const link = `${d}-link`; symlinkSync(d, link); made.push(link);
  // The test prints its working directory, which the OS reports as the resolved root, while the runner holds the link.
  const cmd = failing(d, "link.test.mjs", 'test("t", () => assert.equal(process.cwd(), ""));');
  const r = spawnSync(process.execPath, [join(S, "redlog.mjs"), "record", "PX-L", "--covers", "src/new.ts", "--", "bash", "-c", cmd], { cwd: link, encoding: "utf8", env: { ...process.env, GATE_ROOT: link } });
  assert.equal(r.status, 0, r.stderr);
  const log = readFileSync(join(d, "redlogs", "PX-L.log"), "utf8");
  assert.match(log, /<repo>/);
  assert.equal(log.includes(d), false); assert.equal(log.includes(`<tmp>/${PREFIX}`), false);
});

test("redlog: judge refuses an empty run and a syntax error even when an assertion is printed", () => {
  const assertion = "AssertionError [ERR_ASSERTION]: x\n";
  assert.match(judge(`ℹ tests 0\n${assertion}`, 1), /no test ran/);
  assert.match(judge(`SyntaxError: bad\n${assertion}`, 1), /import or setup/);
  assert.match(judge(assertion, 0), /passed/);
  assert.equal(judge(`ℹ tests 1\nℹ fail 1\n${assertion}`, 1), null);
});

test("redlog: judge refuses a missing module even when an assertion is printed", () => {
  const assertion = "AssertionError [ERR_ASSERTION]: x\n";
  assert.match(judge(`Error [ERR_MODULE_NOT_FOUND]: Cannot find module '/x/y.mjs'\n${assertion}`, 1), /import or setup/);
  assert.match(judge(`  Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'z'\n${assertion}`, 1), /import or setup/);
  // The (?!\w) lookahead: a line that only starts like a setup error's name is not one.
  assert.equal(judge(`ℹ tests 1\nℹ fail 1\nSyntaxErrorX: not a syntax error\n${assertion}`, 1), null);
});

test("redlog: judge counts only an assertion at the start of a line", () => {
  // A3-3: a passing test whose name holds an assertion's words, and a test that crashes on a TypeError, are no assertion failure.
  const crash = (name) => `✔ ${name} (0.5ms)\n✖ parse (0.2ms)\nℹ tests 2\nℹ suites 0\nℹ pass 1\nℹ fail 1\n\n✖ failing tests:\n\ntest at add.test.mjs:5:1\n✖ parse (0.2ms)\n  TypeError [Error]: s.nope is not a function\n`;
  for (const name of ["add rejects strings with ERR_ASSERTION", "add throws AssertionError [ERR_ASSERTION] on a string", "Error [ERR_ASSERTION] and AssertionError: in a name"]) {
    assert.match(judge(crash(name), 1), /no assertion failed/, name);
    // In the crash's own message, or in a plain script's error, the words are not at the line's start either.
    assert.match(judge(crash("t").replace("s.nope is not a function", name), 1), /no assertion failed/, name);
    assert.match(judge(`Error: ${name}\n`, 1), /no assertion failed/, name);
  }
  // The same run failing on an assertion is accepted, and each of the three forms counts at a line's start, after whitespace.
  assert.equal(judge(crash("t").replace("TypeError [Error]: s.nope is not a function", "AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:"), 1), null);
  for (const line of ["AssertionError [ERR_ASSERTION]: x", "  AssertionError: x", "\tError [ERR_ASSERTION]: x"]) assert.equal(judge(`ℹ tests 1\nℹ fail 1\n${line}\n`, 1), null, line);
  // A summary, spec or TAP, must show a test that ran and failed.
  for (const summary of ["ℹ tests 1\nℹ fail 0", "# tests 1\n# fail 0", "# tests 0\n# fail 1"]) {
    assert.match(judge(`${summary}\nAssertionError [ERR_ASSERTION]: printed by a passing test\n`, 1), /summary/, summary);
  }
  // With no summary at all (a plain script, not node:test), an assertion line is enough: the summary rule applies only when one is present.
  assert.equal(judge("AssertionError [ERR_ASSERTION]: echoed\n", 1), null);
});

test("redlog: judge accepts a TAP assertion failure", () => {
  // The form of the red logs P001-A.A.r2 and P001-A.PROG.r2 (node --test with no reporter named): the assertion shows only as
  // YAML lines under a "not ok" line.
  const tap = (code, verdict = "not ok") => `TAP version 13\n# Subtest: t\n${verdict} 1 - t\n  ---\n  duration_ms: 1.2\n  failureType: 'testCodeFailure'\n  error: 'Expected values to be strictly equal'\n${code}\n  name: 'AssertionError'\n  ...\n1..1\n# tests 1\n# suites 0\n# pass 0\n# fail 1\n`;
  assert.equal(judge(tap("  code: 'ERR_ASSERTION'"), 1), null);
  assert.equal(judge(tap("  code: ERR_ASSERTION"), 1), null);
  // Without a "not ok" line, with the code only inside another line, or with another code, it is no assertion failure.
  assert.match(judge(tap("  code: 'ERR_ASSERTION'", "ok"), 1), /no assertion failed/);
  assert.match(judge(tap("  detail: \"got code: 'ERR_ASSERTION'\""), 1), /no assertion failed/);
  assert.match(judge(tap("  code: 'ERR_INVALID_ARG_TYPE'"), 1), /no assertion failed/);
  // R34: only inside the YAML block, which ends at its "..." line.
  assert.match(judge(tap("  code: 'ERR_TEST_FAILURE'\n  ...\n  code: 'ERR_ASSERTION'"), 1), /no assertion failed/);
});

test("redlog: judge accepts every committed red log", () => {
  // The judge may grow stricter, but never so strict that a red log already in the ledger would be refused.
  const ledger = join(S, "..", "evidence", "redlogs"), entries = readdirSync(ledger).filter((n) => n.endsWith(".json"));
  assert.ok(entries.length >= 23);
  for (const n of entries) {
    const e = JSON.parse(readFileSync(join(ledger, n), "utf8"));
    assert.equal(judge(readFileSync(join(ledger, e.log), "utf8"), e.exit_code), null, e.log);
  }
});

// Runs node --test on one file of tests with the reporter named, as redlog.mjs runs a command, with more environment when
// given (a variable set to undefined is removed); ran() returns its output and exit code, judged() the judge's verdict.
function ran(body, reporter, more = {}, files = {}) {
  const d = tmp(), env = { ...process.env, ...more }; delete env.NODE_TEST_CONTEXT;
  for (const k of Object.keys(env)) if (env[k] === undefined) delete env[k];
  writeFileSync(join(d, "t.test.mjs"), `import { test } from "node:test"; import assert from "node:assert/strict";\n${body}\n`);
  for (const [name, text] of Object.entries(files)) writeFileSync(join(d, name), text);
  const r = spawnSync(process.execPath, ["--test", `--test-reporter=${reporter}`, "t.test.mjs"], { cwd: d, encoding: "utf8", env });
  return { out: `${r.stdout}${r.stderr}`, code: r.status };
}
const judged = (body, reporter, more, files) => { const { out, code } = ran(body, reporter, more, files); return judge(out, code); };
const CRASHES = 'test("parse", () => { const s = 5; s.nope(); });';

test("redlog: a todo test's assertion does not count", () => {
  // fxC1 N6, X2-5: a known gap marked todo fails its assertion on every run, and the planted defect only crashes another test.
  const gap = 'test("known gap", { todo: true }, () => assert.equal(1, 2));';
  for (const reporter of ["spec", "tap"]) {
    assert.match(judged(`${gap}\n${CRASHES}`, reporter), /no assertion failed/, reporter);
    assert.equal(judged(`${gap}\ntest("real", () => assert.equal(3, 4));`, reporter), null, reporter);  // beside a real assertion failure
  }
  // A todo test in the failing-tests section, marked ⚠ (node 24) or ✖ (as older reporters print it).
  const section = (mark) => `✖ parse (0.2ms)\nℹ tests 2\nℹ fail 1\nℹ todo 1\n\n✖ failing tests:\n\ntest at t.test.mjs:3:1\n${mark} known gap (1ms) # TODO\n`
    + "  AssertionError [ERR_ASSERTION]: x\n\ntest at t.test.mjs:4:1\n✖ parse (0.2ms)\n  TypeError [Error]: s.nope is not a function\n";
  for (const mark of ["⚠", "✖"]) assert.match(judge(section(mark), 1), /no assertion failed/, mark);
  assert.equal(judge(section("✖").replace(" # TODO", ""), 1), null);
  // Nested, an assertion belongs to its innermost test: a todo subtest's, under a failing parent, does not count.
  // The reporter prints the directive after the duration (R41).
  const nested = (child, todo = "") => `✖ parent (2ms)\n  ${child} (1ms)${todo}\n    AssertionError [ERR_ASSERTION]: x\nℹ tests 2\nℹ fail 1\n`;
  for (const child of ["⚠ known gap", "✖ known gap"]) assert.match(judge(nested(child, " # TODO"), 1), /no assertion failed/, child);
  assert.equal(judge(nested("✖ child"), 1), null);
  // A todo subtest in TAP, nested one level.
  const tap = (todo) => `TAP version 13\n# Subtest: s\n    # Subtest: known gap\n    not ok 1 - known gap${todo}\n      ---\n      code: 'ERR_ASSERTION'\n      ...\n    1..1\n`
    + "not ok 1 - s\n  ---\n  code: 'ERR_TEST_FAILURE'\n  ...\n1..1\n# tests 1\n# fail 1\n";
  assert.match(judge(tap(" # TODO"), 1), /no assertion failed/);
  assert.equal(judge(tap(""), 1), null);
});

test("redlog: a logged assertion in a passing test does not count", () => {
  // R2t (K16): in TAP, a passing test's YAML block that holds the assertion's code, beside a test that crashed. The judge of
  // 3898380, which paired any "not ok" line with any code line, counted it; this case comes first, so that judge fails here.
  const yaml = "TAP version 13\n# Subtest: logs\nok 1 - logs\n  ---\n  duration_ms: 1.1\n  code: 'ERR_ASSERTION'\n  ...\n# Subtest: parse\nnot ok 2 - parse\n"
    + "  ---\n  duration_ms: 0.2\n  failureType: 'testCodeFailure'\n  error: 's.nope is not a function'\n  code: 'ERR_TEST_FAILURE'\n  name: 'TypeError'\n  ...\n1..2\n# tests 2\n# pass 1\n# fail 1\n";
  assert.match(judge(yaml, 1), /no assertion failed/);
  assert.equal(judge(yaml.replace("code: 'ERR_TEST_FAILURE'", "code: 'ERR_ASSERTION'"), 1), null);  // the crash an assertion: counted
  // fxC1 N6, X2-5: a passing test catches an assertion and logs it, and the planted defect only crashes another test.
  for (const reporter of ["spec", "tap"]) for (const log of ["console.error(e)", "console.log(e)", 'console.log("  " + e.stack)']) {
    assert.match(judged(`test("logs", () => { try { assert.equal(1, 2); } catch (e) { ${log}; } });\n${CRASHES}`, reporter), /no assertion failed/, `${reporter}: ${log}`);
  }
  // A line logged in the listing, even indented under a ✖ line, is not a failure's detail: only the failing-tests section is.
  const listing = "✖ parse (0.2ms)\n  AssertionError [ERR_ASSERTION]: logged by the next test\n✔ logs (1ms)\nℹ tests 2\nℹ pass 1\nℹ fail 1\n\n"
    + "✖ failing tests:\n\ntest at t.test.mjs:4:1\n✖ parse (0.2ms)\n  TypeError [Error]: s.nope is not a function\n";
  assert.match(judge(listing, 1), /no assertion failed/);
  // An assertion belongs to the test it is indented under: one under a passing subtest of a failing test, and one in the
  // failing-tests section that is not indented under the ✖ line, do not count.
  assert.match(judge("✖ parent (2ms)\n  ✔ child (1ms)\n    AssertionError [ERR_ASSERTION]: logged\nℹ tests 2\nℹ fail 1\n", 1), /no assertion failed/);
  assert.match(judge(listing.replace(/function\n$/, "function\nAssertionError [ERR_ASSERTION]: logged\n"), 1), /no assertion failed/);
  // TAP: only a line that starts with "not ok" opens a failing test; an ok test's name, or a comment, may hold the words.
  const tap = (line) => `TAP version 13\n# Subtest: t\n${line}\n  ---\n  code: 'ERR_ASSERTION'\n  ...\n1..1\n# tests 1\n# fail 1\n`;
  for (const line of ["ok 1 - prints not ok", "# not ok 1 - logged"]) assert.match(judge(tap(line), 1), /no assertion failed/, line);
  assert.equal(judge(tap("not ok 1 - t"), 1), null);
  // R2t: a passing test whose name holds ✖ is not a failing test.
  assert.match(judge("✔ prints ✖ on a failure (1ms)\n  AssertionError [ERR_ASSERTION]: logged\n✖ parse (1ms)\nℹ tests 2\nℹ fail 1\n", 1), /no assertion failed/);
});

// Fixes after the Rule 70 review of round 2 (R40, R41).
test("redlog: colour codes do not change the verdict", () => {
  // R2c K1: with FORCE_COLOR, each test line starts with a colour code, so no line read as a test line and the output was read
  // as a plain script, where a logged assertion counts. A passing test logs one, and another test crashes.
  const logs = `test("logs", () => console.log("AssertionError: logged, not failed"));\n${CRASHES}`, real = 'test("real", () => assert.equal(3, 4));';
  for (const [body, verdict] of [[logs, /no assertion failed/], [real, null]]) {
    const coloured = ran(body, "spec", { FORCE_COLOR: "1", NO_COLOR: undefined });
    assert.match(coloured.out, /\x1b\[3\dm✖ /, "the output is in colour");
    for (const v of [judge(coloured.out, coloured.code), judged(body, "spec", { FORCE_COLOR: undefined })]) if (verdict) assert.match(v, verdict); else assert.equal(v, null);
  }
  // A code with parameters, as other tools print it, is stripped too.
  assert.match(judge("\x1b[1;32m✔ logs (1ms)\x1b[22;39m\nAssertionError: logged\n\x1b[1;31m✖ parse (1ms)\x1b[0m\nℹ tests 2\nℹ fail 1\n", 1), /no assertion failed/);
  // redlog.mjs record runs the command with NO_COLOR=1 and without FORCE_COLOR: the test sees them so, and its log has no colour.
  const { d } = repo();
  failing(d, "env.test.mjs", 'import { writeFileSync } from "node:fs";\ntest("t", () => { writeFileSync("env.json", JSON.stringify([process.env.NO_COLOR ?? null, process.env.FORCE_COLOR ?? null])); assert.equal(1, 2); });');
  // NO_COLOR is left unset here: under the mutation runner it is set already.
  const cmd = [process.execPath, "--test", "--test-reporter=spec", "test/env.test.mjs"], env = { ...process.env, GATE_ROOT: d, FORCE_COLOR: "1" }; delete env.NO_COLOR;
  const r = spawnSync(process.execPath, [join(S, "redlog.mjs"), "record", "PX-C", "--covers", "src/new.ts", "--", ...cmd], { cwd: d, encoding: "utf8", env });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(readFileSync(join(d, "env.json"), "utf8")), ["1", null]);
  assert.equal(readFileSync(join(d, "redlogs", "PX-C.log"), "utf8").includes("\x1b"), false);
});

test("redlog: a megabyte of blank lines is judged in under a second", () => {
  // R2c K5: ^\s* in a multi-line pattern runs on through every blank line after each line's start: 0.3 MB of blank lines took
  // 71 s. The judge runs in a child, stopped after 5 s.
  const js = `import { judge } from ${JSON.stringify(pathToFileURL(join(S, "redlog.mjs")).href)};
    const out = "\\n".repeat(1 << 20) + "AssertionError [ERR_ASSERTION]: x\\n", t = performance.now(), v = judge(out, 1);
    console.log(JSON.stringify({ v, ms: performance.now() - t }));`;
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", js], { encoding: "utf8", timeout: 5000 });
  assert.equal(r.signal, null, "the judge was still at work after 5 s");
  const { v, ms } = JSON.parse(r.stdout);
  assert.equal(v, null); assert.ok(ms < 1000, `${ms} ms`);
  // The setup error's indent is spaces or tabs on its own line.
  for (const indent of ["", "  ", "\t", " \t "]) assert.match(judge(`${indent}Error [ERR_MODULE_NOT_FOUND]: x\nAssertionError [ERR_ASSERTION]: y\n`, 1), /import or setup/, JSON.stringify(indent));
  assert.equal(judge("\n\nAssertionError [ERR_ASSERTION]: y\n\n  \nnot a SyntaxError\n", 1), null);
});

test("redlog: a failing test named '# TODO' still counts", () => {
  // R2c K6: a name may hold "# TODO". A todo test is marked after its name: in TAP by an unescaped "# TODO" (TAP prints a
  // name's "#" as "\#"), in the spec reporter by " # TODO" right after the "(…ms)" duration.
  for (const reporter of ["spec", "tap"]) for (const name of ["fix # TODO later", "x (1ms) # TODO", "y \\# TODO"]) {
    assert.equal(judged(`test(${JSON.stringify(name)}, () => assert.equal(1, 2));\n${CRASHES}`, reporter), null, `${reporter}: ${name}`);
  }
  // A real todo test still does not count, with or without a reason.
  for (const todo of ["true", '"a reason"']) assert.match(judged(`test("gap", { todo: ${todo} }, () => assert.equal(1, 2));\n${CRASHES}`, "tap"), /no assertion failed/, todo);
  // The spec reporter's ✖ form for a todo test (older reporters print it so): the directive comes after the duration.
  const spec = (line) => `${line}\n✖ parse (0.2ms)\nℹ tests 2\nℹ fail 1\n\n✖ failing tests:\n\ntest at t.test.mjs:3:1\n${line}\n  AssertionError [ERR_ASSERTION]: x\n`
    + "\ntest at t.test.mjs:4:1\n✖ parse (0.2ms)\n  TypeError [Error]: s.nope is not a function\n";
  for (const line of ["✖ gap (1ms) # TODO", "✖ gap (1.5ms) # TODO a reason"]) assert.match(judge(spec(line), 1), /no assertion failed/, line);
  for (const line of ["✖ fix # TODO later (2ms)", "✖ x (1ms) # TODO (0.4ms)", "✖ gap (1ms) # TODOS (2ms)"]) assert.equal(judge(spec(line), 1), null, line);
});

test("redlog: a fake failing-tests section printed by a passing test does not count", () => {
  // R2a K10: a passing test prints a "✖ failing tests:" section with an assertion in it, before the reporter's own section,
  // and another test crashes. Only the last such section is the reporter's.
  const fake = "\n✖ failing tests:\n\ntest at t.test.mjs:9:1\n✖ fake (1ms)\n  AssertionError [ERR_ASSERTION]: printed, not failed\n";
  assert.match(judged(`test("prints", () => console.log(${JSON.stringify(fake)}));\n${CRASHES}`, "spec"), /no assertion failed/);
  assert.equal(judged(`test("prints", () => console.log(${JSON.stringify(fake)}));\ntest("real", () => assert.equal(3, 4));`, "spec"), null);
});

// Fixes after the fix check of round 3 (R48 to R58).
// R48, R59, R60: every git call of the five tools starts with these settings and runs with these variables, and with no other
// GIT_ variable.
const HARDENED = {
  args: ["-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null", "-c", "core.attributesFile=/dev/null", "-c", "core.commitGraph=false", "-c", "log.showSignature=false",
    "-c", "advice.graftFileDeprecated=false"],
  env: { GIT_NO_REPLACE_OBJECTS: "1", GIT_GRAFT_FILE: "/dev/null", GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null", GIT_ATTR_NOSYSTEM: "1" },
};
const baseOf = (d) => JSON.parse(readFileSync(join(d, "gate.config.json"), "utf8")).base;
const noRedLog = (d, p) => `${p}: production file changed since ${baseOf(d).slice(0, 7)} with no red log`;
const record = (d, id, file, env) => spawnSync(process.execPath, [join(S, "redlog.mjs"), "record", id, "--covers", file, "--", "bash", "-c",
  failing(d, `${id}.test.mjs`, 'test("t", () => assert.equal(1, 2));')], { cwd: d, encoding: "utf8", env: { ...process.env, GATE_ROOT: d, ...env } });
// A clean filter, set in .git/info/attributes, that gives back the file's bytes as they are now, whatever the file then holds.
function freeze(d, g, path) {
  const name = path.replace(/\W/g, "_"), copy = join(d, ".git", `${name}.orig`);
  copyFileSync(join(d, path), copy);
  appendFileSync(join(d, ".git", "info", "attributes"), `${path} filter=${name}\n`); g("config", `filter.${name}.clean`, `cat >/dev/null; cat '${copy}'`);
}
// Sets a file's times one hour back, so that git trusts what its index holds about the file (the file is not racily clean).
const older = (d, p) => { const t = new Date(Date.now() - 3600e3); utimesSync(join(d, p), t, t); };

test("gate: a replace ref or a graft does not hide a change", () => {
  // R3 L1 (i): `git replace <base> HEAD` made the base read as HEAD, so a production file with no red log passed the gate, and a
  // red log recorded then took HEAD's file for the base's. A replaced or grafted parent made a card's commit look newest.
  const { d, g } = repo(), base = baseOf(d);
  put(d, "src/new.ts", "export const b = 2;\n"); put(d, "src/old.ts", "export const a = 3;\n"); commit(d, "2026-03-01T10:00:00Z");
  g("replace", base, "HEAD");
  const first = gate(d);
  assert.equal(first.status, 1); assert.equal(first.production_files_changed, 2);
  assert.deepEqual(first.problems, [noRedLog(d, "src/new.ts"), noRedLog(d, "src/old.ts")]);
  const rec = record(d, "PX-R", "src/old.ts"); assert.equal(rec.status, 0, rec.stderr);
  assert.equal(JSON.parse(rec.stdout).covers[0].at_base, execFileSync("git", ["--no-replace-objects", "rev-parse", `${base}:src/old.ts`], { cwd: d, encoding: "utf8" }).trim());
  const r = gate(d);
  assert.equal(r.status, 1); assert.equal(r.production_files_changed, 2);
  assert.equal(r.problems.length, 2, JSON.stringify(r.problems));
  assert.match(r.problems[0], /^src\/old\.ts: changed before its red log \(PX-R, /); assert.equal(r.problems[1], noRedLog(d, "src/new.ts"));
  // A stale card stays stale when HEAD seems to have no parent, by a replace ref or by .git/info/grafts.
  const s = repo(), STALE = ["stale card: specs/PX/CARD.md: older than docs/guide.md"];
  put(s.d, "docs/guide.md", "one\n"); put(s.d, "specs/PX/CARD.md", "# PX\nGuide: `docs/guide.md`.\n"); commit(s.d, "2026-03-01T10:00:00Z");
  put(s.d, "docs/guide.md", "two\n"); commit(s.d, "2026-03-02T10:00:00Z");
  assert.deepEqual(gate(s.d).problems, STALE);
  const head = s.g("rev-parse", "HEAD").trim();
  assert.equal(spawnSync("git", ["replace", "--graft", head], { cwd: s.d }).status, 0);
  assert.deepEqual(gate(s.d).problems, STALE, "git replace --graft");
  s.g("replace", "-d", head); writeFileSync(join(s.d, ".git", "info", "grafts"), `${head}\n`);
  assert.deepEqual(gate(s.d).problems, STALE, ".git/info/grafts");
});

test("gate: an fsmonitor hook does not hide a change", () => {
  // R3 L1 (ii): an fsmonitor command that reports no change hid an uncommitted production edit from git status and git diff.
  const { d, g } = repo(), hook = join(d, ".git", "fsmonitor.sh");
  writeFileSync(hook, "#!/bin/sh\nexit 0\n", { mode: 0o755 }); g("config", "core.fsmonitor", hook); g("config", "core.fsmonitorHookVersion", "1");
  older(d, "src/old.ts"); g("status", "--porcelain"); g("status", "--porcelain");  // the second status marks every entry valid
  put(d, "src/old.ts", "export const a = 666;\n");
  assert.equal(g("status", "--porcelain", "--untracked-files=no"), "", "the hook hides the edit from git status");
  const r = gate(d);
  assert.equal(r.status, 1); assert.deepEqual(r.problems, [noRedLog(d, "src/old.ts")]);
  // A red log names it among the uncommitted files.
  const rec = record(d, "PX-F", "src/new.ts"); assert.equal(rec.status, 0, rec.stderr);
  assert.ok(JSON.parse(rec.stdout).uncommitted.includes(" M src/old.ts"), rec.stdout);
});

test("gate: a clean filter or the index does not hide a change", () => {
  // R3 L1 (iii): a clean filter in .git/info/attributes gives back the old bytes, so git hash-object through it, git status and
  // git diff saw a test file weakened after its mutation run, or an edited production file, as unchanged.
  const f = "evidence/PX.a/mutations.json";
  const a = libRepo("a"); listed(a.d, "PX.a", "lib/a.mjs"); commit(a.d, "2026-03-01T10:00:00Z");
  freeze(a.d, a.g, "test/lib.test.mjs"); put(a.d, "test/lib.test.mjs", "// gutted\n");
  assert.deepEqual(gate(a.d).problems, [`${f}: test/lib.test.mjs changed since the mutation run`]);
  // An edited production file is named, and a red log recorded after the edit holds the edited bytes.
  const b = repo(); freeze(b.d, b.g, "src/old.ts"); put(b.d, "src/old.ts", "export const a = 9;\n");
  assert.deepEqual(gate(b.d).problems, [noRedLog(b.d, "src/old.ts")]);
  assert.equal(record(b.d, "PX-E", "src/old.ts").status, 0);
  const e = gate(b.d).problems; assert.equal(e.length, 1, JSON.stringify(e)); assert.match(e[0], /^src\/old\.ts: changed before its red log \(PX-E, /);
  // The index: its assume-unchanged and skip-worktree bits, and a stat cache that still holds a removed filter's verdict (the
  // edit keeps the file's size, and the filter is gone when the gate runs).
  const c = repo(); put(c.d, "src/b.ts", "export const b = 1;\n"); commit(c.d, "2026-03-01T10:00:00Z");
  c.g("update-index", "--assume-unchanged", "src/old.ts"); c.g("update-index", "--skip-worktree", "src/b.ts");
  put(c.d, "src/old.ts", "export const a = 7;\n"); put(c.d, "src/b.ts", "export const b = 7;\n");
  assert.equal(c.g("status", "--porcelain", "--untracked-files=no"), "", "the bits hide the edits from git status");
  assert.deepEqual(gate(c.d).problems, [noRedLog(c.d, "src/b.ts"), noRedLog(c.d, "src/old.ts")]);
  const s = repo(); freeze(s.d, s.g, "src/old.ts"); put(s.d, "src/old.ts", "export const a = 8;\n"); older(s.d, "src/old.ts");
  s.g("status", "--porcelain"); writeFileSync(join(s.d, ".git", "info", "attributes"), "");
  assert.equal(s.g("status", "--porcelain", "--untracked-files=no"), "", "the stat cache hides the edit from git status");
  assert.deepEqual(gate(s.d).problems, [noRedLog(s.d, "src/old.ts")]);
});

test("gate: a link is compared by its text", () => {
  // R50: the gate hashes each production file's bytes; git stores a link as its text, so a link that still names the same
  // file is no change, and one that names another file is.
  const { d, g } = repo();
  put(d, "src/new.ts", "export const b = 2;\n"); symlinkSync("old.ts", join(d, "src", "l.ts")); commit(d, "2026-03-01T10:00:00Z");
  put(d, "gate.config.json", JSON.stringify({ ...JSON.parse(readFileSync(join(d, "gate.config.json"), "utf8")), base: g("rev-parse", "HEAD").trim() })); commit(d, "2026-03-02T10:00:00Z");
  assert.deepEqual(gate(d).problems, []);
  rmSync(join(d, "src", "l.ts")); symlinkSync("new.ts", join(d, "src", "l.ts"));
  assert.deepEqual(gate(d).problems, [noRedLog(d, "src/l.ts")]);
});

test("gate: an ignored untracked file is no change", () => {
  // R50: the untracked files are those that no ignore file hides, as git status listed them: build output under src/ that
  // .gitignore names is no production change.
  const { d } = repo(); put(d, ".gitignore", "src/gen/\n"); put(d, "src/gen/out.ts", "export const g = 1;\n");
  assert.deepEqual(gate(d).problems, []);
  put(d, "src/new.ts", "export const b = 2;\n");
  assert.deepEqual(gate(d).problems, [noRedLog(d, "src/new.ts")]);
});

test("gate: a repository git cannot read fails the gate", () => {
  // R48, R50: a git that fails stops the gate. With a corrupt index git lists no file, and the gate must not pass.
  const { d } = repo(); put(d, "src/new.ts", "export const b = 2;\n"); writeFileSync(join(d, ".git", "index"), "not an index\n");
  const r = run(d, "gate.mjs", ["check"]);
  assert.notEqual(r.status, 0); assert.doesNotMatch(r.stdout, /"gate_ok":true/);
});

// A git first on PATH that notes, for each call, its first arguments, the variables of R48 and the names of any other GIT_
// variables (R60), then runs the real git.
function noting() {
  const real = spawnSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).stdout.trim(), bin = tmp(), log = join(bin, "calls.jsonl"), n = HARDENED.args.length;
  writeFileSync(join(bin, "git"), [`#!${process.execPath}`, `const keys = ${JSON.stringify(Object.keys(HARDENED.env))}, args = process.argv.slice(2);`,
    `require("node:fs").appendFileSync(${JSON.stringify(log)}, JSON.stringify({ args: args.slice(0, ${n}), env: Object.fromEntries(keys.map((k) => [k, process.env[k] ?? null])), others: Object.keys(process.env).filter((k) => k.startsWith("GIT_") && !keys.includes(k)).sort(), line: args.slice(${n}).join(" ").slice(0, 120) }) + "\\n");`,
    `process.exitCode = require("node:child_process").spawnSync(${JSON.stringify(real)}, args, { stdio: "inherit" }).status ?? 1;`, ""].join("\n"), { mode: 0o755 });
  return { PATH: `${bin}:${process.env.PATH}`, calls: () => { const c = existsSync(log) ? readFileSync(log, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []; rmSync(log, { force: true }); return c; } };
}
// A fixture where each of the five tools has work that calls git: a card, a mutation list on src/old.ts, a range for a pack.
function toolsRepo() {
  const r = repo();
  put(r.d, "test/old.test.mjs", 'import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";\ntest("old", () => assert.match(readFileSync("src/old.ts", "utf8"), /= 1;/));\n');
  put(r.d, "lists/PX.l.json", JSON.stringify({ id: "PX.l", test: [process.execPath, "--test", "test/old.test.mjs"], timeout_s: 60, defects: [{ id: "d", file: "src/old.ts", find: "= 1;", replace: "= 2;", covers: "R1" }] }));
  put(r.d, "specs/PX/CARD.md", "# PX\nCode: `src/old.ts`.\n"); put(r.d, "job.json", JSON.stringify({ task: "t", diff: "HEAD~1..HEAD" }));
  commit(r.d, "2026-03-01T10:00:00Z");
  const tools = (env) => Object.entries({
    gate: ["gate.mjs", "check"], redlog: ["redlog.mjs", "record", "PX-T", "--covers", "src/new.ts", "--", "bash", "-c", failing(r.d, "t.test.mjs", 'test("t", () => assert.equal(1, 2));')],
    mutate: ["mutate.mjs", "lists/PX.l.json"], restore: ["mutate.mjs", "--restore"], pack: ["pack.mjs", "job.json", "pack.md"], stale: ["summaries.mjs", "stale"], preview: ["summaries.mjs", "preview"],
  }).map(([name, [script, ...args]]) => [name, () => spawnSync(process.execPath, [join(S, script), ...args], { cwd: r.d, encoding: "utf8", env: { ...process.env, GATE_ROOT: r.d, ...env } })]);
  return { ...r, tools };
}

test("tools: every git call carries the hardened settings", () => {
  // R3 L1, R48: gate.mjs (and summaries.mjs, which it runs), redlog.mjs, mutate.mjs, pack.mjs and summaries.mjs run git only
  // through scripts/hardened-git.mjs. Each tool runs once with the noting git first on PATH, and every call it made must start
  // with the settings and carry the five variables, set over other values of them in the caller's environment. R4 M2 (R60): the
  // caller's other GIT_ variables, which git exports to a hook, never reach git. R62: the one call that reads the user's config
  // (for core.excludesFile) runs without the two variables that turn it off.
  const { d, tools } = toolsRepo(), git = noting(), other = join(d, "elsewhere");
  const env = { PATH: git.PATH, GIT_NO_REPLACE_OBJECTS: "", GIT_GRAFT_FILE: other, GIT_CONFIG_NOSYSTEM: "", GIT_CONFIG_GLOBAL: other, GIT_ATTR_NOSYSTEM: "",
    GIT_DIR: join(other, ".git"), GIT_WORK_TREE: other, GIT_INDEX_FILE: join(other, "index"), GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "core.worktree", GIT_CONFIG_VALUE_0: other };
  const user = { ...HARDENED.env, GIT_CONFIG_NOSYSTEM: null, GIT_CONFIG_GLOBAL: null };
  for (const [name, run] of tools(env)) {
    const r = run(), calls = git.calls();
    assert.notEqual(r.status, null, `${name} did not finish`);
    assert.ok(calls.length, `${name} ran no git: ${r.stderr}`);
    for (const { line, ...seen } of calls) {
      assert.deepEqual(seen, { args: HARDENED.args, env: line === "config -z --get core.excludesFile" ? user : HARDENED.env, others: [] }, `${name}: git ${line}`);
    }
  }
});

test("tools: no git hook runs", () => {
  // R3 L1 (iv), R51: no tool checks out or makes a worktree, so no post-checkout hook is in reach; git status runs the
  // post-index-change hook when it writes the index, and the gate and the red log ran git status. Hooks that write a mark sit in
  // .git/hooks, then in a folder that core.hooksPath names. Before each tool a tracked file's time changes, so that git status
  // would write the index.
  for (const where of ["hooks", "hooksPath"]) {
    const { d, g, tools } = toolsRepo(), dir = where === "hooks" ? join(d, ".git", "hooks") : tmp(), marks = join(tmp(), "ran.txt");
    if (where === "hooksPath") g("config", "core.hooksPath", dir);
    for (const h of ["post-checkout", "post-index-change", "reference-transaction", "post-commit", "pre-auto-gc"]) writeFileSync(join(dir, h), `#!/bin/sh\necho ${h} >> '${marks}'\n`, { mode: 0o755 });
    for (const [i, [name, run]] of tools({}).entries()) {
      const t = new Date(Date.now() - 60e3 * (i + 1)); utimesSync(join(d, "src", "old.ts"), t, t);
      assert.notEqual(run().status, null, name);
      assert.equal(existsSync(marks) ? readFileSync(marks, "utf8") : "", "", `${where}: ${name} ran a hook`);
    }
  }
});

test("redlog: a setup error is refused under TAP as under spec", () => {
  // R3 L6, R57: TAP prints a test's error in its YAML block, as `name: 'SyntaxError'` or `code: 'ERR_MODULE_NOT_FOUND'`, never at
  // a line's start, so a broken import beside a failing assertion was refused under spec but counted under TAP.
  const real = 'test("real", () => assert.equal(3, 4));', cases = {
    syntax: ['test("imports", async () => { await import("./broken.mjs"); });', { "broken.mjs": "export const = ;\n" }],
    reference: ['test("ref", () => { notDefined; });'],
    "missing module": ['test("imports", async () => { await import("./nope.mjs"); });'],
    "missing require": ['import { createRequire } from "node:module";\ntest("req", () => { createRequire(import.meta.url)("./nope.cjs"); });'],
  };
  for (const [name, [body, files]] of Object.entries(cases)) for (const reporter of ["tap", "spec"]) {
    assert.match(judged(`${body}\n${real}`, reporter, {}, files) ?? "counted", /import or setup/, `${name} [${reporter}]`);
  }
  assert.equal(judged(real, "tap"), null);
});

test("redlog: a hook that asserts is judged the same in colour", () => {
  // R3 L4, R57: a describe whose before() or after() hook asserts. In colour, as without, the summary shows no test that failed.
  for (const hook of ["before", "after"]) {
    const body = `import { describe, it, ${hook} } from "node:test";\ndescribe("s", () => { ${hook}(() => assert.equal(1, 2)); it("a", () => {}); });`;
    const coloured = ran(body, "spec", { FORCE_COLOR: "1", NO_COLOR: undefined }), plain = judged(body, "spec", { FORCE_COLOR: undefined, NO_COLOR: "1" });
    assert.match(coloured.out, /\x1b\[3\dm/, "the output is in colour");
    assert.notEqual(plain, null, hook); assert.equal(judge(coloured.out, coloured.code), plain, hook);
  }
});

test("redlog: a coloured setup error is refused in any output", () => {
  // R3 plant (R57): node:test prints no colour code before a setup error, but a plain script may; its coloured setup error is
  // refused as the plain one is.
  for (const line of ["\x1b[31mSyntaxError: bad\x1b[39m", "\x1b[1;31mReferenceError: x is not defined\x1b[0m", "\x1b[31m  Error [ERR_MODULE_NOT_FOUND]: Cannot find module 'z'\x1b[0m"]) {
    assert.match(judge(`${line}\nAssertionError [ERR_ASSERTION]: x\n`, 1), /import or setup/, JSON.stringify(line));
  }
});

test("redlog: a TAP todo directive is read in any letter case", () => {
  // R3 plant (R57): TAP reads a directive in any letter case; node:test prints "# TODO", other producers "# todo".
  const tap = (todo) => `TAP version 13\nnot ok 1 - known gap${todo}\n  ---\n  code: 'ERR_ASSERTION'\n  ...\nnot ok 2 - parse\n  ---\n  code: 'ERR_TEST_FAILURE'\n  ...\n1..2\n# tests 2\n# fail 2\n`;
  for (const todo of [" # TODO", " # todo", " # Todo a reason"]) assert.match(judge(tap(todo), 1), /no assertion failed/, todo);
  assert.equal(judge(tap(""), 1), null);
});

// Fixes after the fix check of round 4 (R59 to R66).
// The base moves to HEAD, so that files committed since are no change.
const rebase = (d, g) => { put(d, "gate.config.json", JSON.stringify({ ...JSON.parse(readFileSync(join(d, "gate.config.json"), "utf8")), base: g("rev-parse", "HEAD").trim() })); commit(d, "2026-03-02T10:00:00Z"); };

test("gate: a signature setting does not hide a stale card", () => {
  // R4 M1 (R59): with log.showSignature set, git log printed "No signature" before the card's commit, so stale read no commit and
  // the gate passed a stale card.
  const s = repo();
  put(s.d, "docs/guide.md", "one\n"); put(s.d, "specs/PX/CARD.md", "# PX\nGuide: `docs/guide.md`.\n"); commit(s.d, "2026-03-01T10:00:00Z");
  put(s.d, "docs/guide.md", "two\n"); commit(s.d, "2026-03-02T10:00:00Z");
  s.g("config", "log.showSignature", "true");
  const r = gate(s.d);
  assert.equal(r.status, 1); assert.deepEqual(r.problems, ["stale card: specs/PX/CARD.md: older than docs/guide.md"]);
});

test("gate: a mode change is a change", () => {
  // R4 M3 (R61): the gate compared blobs only, so `chmod +x` on a production file, or a link replaced by a file that holds its
  // text, was no change.
  const { d, g } = repo();
  put(d, "src/run.sh", "#!/bin/sh\n"); chmodSync(join(d, "src", "run.sh"), 0o755); symlinkSync("old.ts", join(d, "src", "l.ts"));
  commit(d, "2026-03-01T10:00:00Z"); rebase(d, g);
  assert.deepEqual(gate(d).problems, []);
  chmodSync(join(d, "src", "old.ts"), 0o755); chmodSync(join(d, "src", "run.sh"), 0o644);
  rmSync(join(d, "src", "l.ts")); writeFileSync(join(d, "src", "l.ts"), "old.ts");
  assert.deepEqual(gate(d).problems, ["src/l.ts", "src/old.ts", "src/run.sh"].map((p) => noRedLog(d, p)));
});

test("gate: the user's excludes file hides only what it ignores", () => {
  // R4 M4 (R62): the runner reads no global config, so a file that the user's excludes file ignores was a false change. Only
  // that setting is taken from the user's config: their core.ignoreCase must not make .git/info/exclude's src/gen/ hide src/GEN/.
  const { d } = repo(), home = tmp();
  writeFileSync(join(home, ".gitconfig"), "[core]\n\texcludesFile = ~/ignore\n\tignoreCase = true\n"); writeFileSync(join(home, "ignore"), "src/config.local.ts\n");
  writeFileSync(join(d, ".git", "info", "exclude"), "src/gen/\n");
  put(d, "src/config.local.ts", "export const key = 1;\n"); put(d, "src/gen/a.ts", "export const g = 1;\n"); put(d, "src/GEN/x.ts", "export const x = 1;\n");
  assert.deepEqual(gate(d, { HOME: home, XDG_CONFIG_HOME: join(home, ".config") }).problems, [noRedLog(d, "src/GEN/x.ts")]);
});

test("gate: a file that vanishes before it is read is absent", () => {
  // R4 M5 (R63): a file removed between the gate's listing and its hash crashed the gate. A module loaded before the gate removes
  // src/gone.ts at the gate's first look at it: right after a kind check (lstat), or right before an open, whichever comes first.
  const { d } = repo(), target = join(d, "src", "gone.ts"), inject = join(tmp(), "inject.mjs");
  put(d, "src/gone.ts", "export const g = 1;\n");
  writeFileSync(inject, ['import fs from "node:fs"; import { syncBuiltinESMExports } from "node:module";',
    `const target = ${JSON.stringify(target)}, { lstatSync, openSync } = fs; let done = false;`,
    "const first = (p) => !done && String(p) === target && (done = true);",
    "fs.lstatSync = (p, ...a) => { const s = lstatSync(p, ...a); if (first(p)) fs.unlinkSync(p); return s; };",
    "fs.openSync = (p, ...a) => { if (first(p)) fs.unlinkSync(p); return openSync(p, ...a); };", "syncBuiltinESMExports();", ""].join("\n"));
  const r = spawnSync(process.execPath, ["--import", pathToFileURL(inject).href, join(S, "gate.mjs"), "check"], { cwd: d, encoding: "utf8", env: { ...process.env, GATE_ROOT: d } });
  assert.equal(existsSync(target), false, "the gate never looked at src/gone.ts");
  assert.ok(r.stdout, r.stderr.split("\n").find((l) => /^Error\b/.test(l)));
  assert.deepEqual(JSON.parse(r.stdout).problems, []); assert.equal(r.status, 0);
});

test("gate: a SHA-256 repository is read in its own format", () => {
  // R63: the red log and the gate read ids of 40 hex digits only, so in a SHA-256 repository a red log held no blob, and a file
  // changed before its red log passed.
  const { d } = repo(["--object-format=sha256"]);
  put(d, "src/old.ts", "export const a = 2;\n");
  const rec = record(d, "PX-S", "src/old.ts"); assert.equal(rec.status, 0, rec.stderr);
  const [c] = JSON.parse(rec.stdout).covers;
  assert.match(String(c.at_base), /^[0-9a-f]{64}$/); assert.match(String(c.at_record), /^[0-9a-f]{64}$/); assert.notEqual(c.at_base, c.at_record);
  const r = gate(d);
  assert.equal(r.status, 1); assert.equal(r.problems.length, 1, JSON.stringify(r.problems)); assert.match(r.problems[0], /^src\/old\.ts: changed before its red log \(PX-S, /);
});

test("gate: a work tree elsewhere fails the gate", () => {
  // R65 (M7): core.worktree, a local setting, made git list another folder's untracked files, so a new production file in the
  // root was not seen and the gate passed. The gate refuses when git's work tree is not its root.
  const { d, g } = repo(), other = tmp(); mkdirSync(join(other, "specs"));
  put(d, "src/new.ts", "export const b = 2;\n"); g("config", "core.worktree", other);
  const r = gate(d);
  assert.equal(r.status, 1); assert.deepEqual(r.problems, [`git's work tree is ${other}, not the root: core.worktree names another folder`]);
});

test("gate: an emptied production file is a change", () => {
  // R4 M6 (R64): a file of no bytes is a file; emptied or new, it needs a red log as any edit does (empty-file-skipped).
  const { d } = repo(); put(d, "src/old.ts", ""); put(d, "src/new.ts", "");
  assert.deepEqual(gate(d).problems, [noRedLog(d, "src/new.ts"), noRedLog(d, "src/old.ts")]);
});

test("gate: git output over 64 KiB is read whole", () => {
  // R4 M6 (R64): this repository's ls-tree output is over 300 KB, and a 64 KiB buffer crashed the real gate (small-buffer). Here
  // the base holds 1,500 files with long names, so its ls-tree output passes 256 KiB, as the repository's does: git is then still
  // writing when the reader passes 64 KiB (a pipe holds 64 KiB), so the buffer's kill stops it. With 300 files (about 80 KB) git
  // could write it all and exit first, and the gate read the whole output: the plant survived one run (R73).
  const { d, g } = repo();
  for (let i = 0; i < 1500; i++) put(d, `docs/${"n".repeat(200)}-${i}.md`, `${i}\n`);
  commit(d, "2026-03-01T10:00:00Z"); rebase(d, g);
  assert.ok(g("ls-tree", "-r", "-z", baseOf(d)).length > 1 << 18);
  put(d, "src/new.ts", "export const b = 2;\n");
  const r = gate(d);
  assert.equal(r.production_files_changed, 1); assert.deepEqual(r.problems, [noRedLog(d, "src/new.ts")]);
});

// Follow-ups after the last check of round 5 (R67 to R73).
// A clone of d that holds only its newest n commits, as a cloud session's clone holds its newest 50.
function shallow(d, n) {
  const c = join(tmp(), "clone"), g = (...a) => execFileSync("git", a, { cwd: c, encoding: "utf8" });
  execFileSync("git", ["clone", "-q", `--depth=${n}`, pathToFileURL(d).href, c]); g("config", "user.email", "t@t"); g("config", "user.name", "t");
  assert.equal(g("rev-parse", "--is-shallow-repository"), "true\n");
  return c;
}
// A repository whose base is its third commit, with two commits after it: a clone of depth 1 lacks the base, one of depth 3 holds it.
// The last commit also holds a card and a file in test/, so that a clone has the folders specs/ and test/.
function deepRepo() {
  const r = repo(); put(r.d, "docs/a.md", "1\n"); commit(r.d, "2026-03-01T10:00:00Z"); rebase(r.d, r.g);
  put(r.d, "src/new.ts", "export const b = 2;\n"); put(r.d, "specs/PX/CARD.md", "# PX\n"); put(r.d, "test/README.md", "tests\n"); commit(r.d, "2026-03-03T10:00:00Z");
  return r;
}

test("redlog: a base the clone does not hold is refused, not recorded as null", () => {
  // R5 F1 (R67): in a clone cut above the base, every path read as absent at the base, so the red log wrote at_base null, and in
  // the full clone the gate then named an unchanged file "changed before its red log". A clone that holds the base records as the
  // full one does, and a path that the base does not hold is still null.
  const { d } = deepRepo(), cut = shallow(d, 1), r = record(cut, "PX-S", "src/old.ts");
  assert.equal(r.status, 1, r.stdout); assert.equal(existsSync(join(cut, "redlogs", "PX-S.json")), false, "a red log was written");
  assert.match(r.stderr, new RegExp(`^rejected: the base ${baseOf(d)} is not in this repository .*git fetch --unshallow`));
  const covers = (dir) => {
    const rec = spawnSync(process.execPath, [join(S, "redlog.mjs"), "record", "PX-S", "--covers", "src/old.ts", "src/gone.ts", "--", "bash", "-c", failing(dir, "s.test.mjs", 'test("t", () => assert.equal(1, 2));')],
      { cwd: dir, encoding: "utf8", env: { ...process.env, GATE_ROOT: dir } });
    assert.equal(rec.status, 0, rec.stderr); return JSON.parse(rec.stdout).covers;
  };
  const full = covers(d);
  assert.match(full[0].at_base, /^[0-9a-f]{40}$/); assert.equal(full[0].at_record, full[0].at_base); assert.deepEqual(full[1], { path: "src/gone.ts", at_base: null, at_record: null });
  assert.deepEqual(covers(shallow(d, 3)), full);
});

test("gate: a base the clone does not hold fails the gate", () => {
  // R5 F1 (R67): the gate reads the base's tree (row 3). In a clone cut above the base git cannot, and the gate stops with git's
  // error, never a verdict; a clone that holds the base gives the full clone's verdict.
  const { d } = deepRepo(), r = run(shallow(d, 1), "gate.mjs", ["check"]);
  assert.notEqual(r.status, 0); assert.equal(r.stdout, ""); assert.match(r.stderr, /^Error: git ls-tree failed: fatal: not a tree object/m);
  // P001-A.CRUCIAL R5, R6: that clone lacks the crucial check's anchor (the first commit), so the check fails there, naming the fetch.
  const anchor = readFileSync(join(d, "plan", "crucial-anchor.txt"), "utf8").slice(0, 7);
  assert.deepEqual(gate(shallow(d, 3)).problems, [noRedLog(d, "src/new.ts"), `scripts/crucial.mjs check failed (exit 1): shallow clone: the anchor ${anchor} is not here; run git fetch --unshallow`]);
  assert.deepEqual(gate(d).problems, [noRedLog(d, "src/new.ts")]);
});

test("tools: a failing git call reports git's fatal line, not a hint", async () => {
  // R5 F2 (R68): GIT_GRAFT_FILE makes git print a deprecation hint before its error, and the runner reported the hint's first
  // line, which names nothing. The runner turns that advice off, and reports git's first fatal: or error: line, else its first.
  const { d } = repo(), { git } = await import(pathToFileURL(join(S, "hardened-git.mjs")).href);
  assert.throws(() => git(["rev-list", "-1", "HEAD", "--", "/dev/null"], { cwd: d }), { message: /^git rev-list failed: fatal: \/dev\/null: '\/dev\/null' is outside repository/ });
  // A git first on PATH that prints its lines and fails: the gate stops at its first call, with the line that names the failure.
  const bin = tmp();
  for (const [text, line] of [["hint: a hint\\nwarning: a warning\\nerror: the cause\\nfatal: the end\\n", "error: the cause"], ["hint: a hint\\nfatal: the cause\\n", "fatal: the cause"], ["usage: git x\\n\\n   or: git y\\n", "usage: git x"]]) {
    writeFileSync(join(bin, "git"), `#!/bin/sh\nprintf '${text}' >&2\nexit 128\n`, { mode: 0o755 });
    const r = spawnSync(process.execPath, [join(S, "gate.mjs"), "check"], { cwd: d, encoding: "utf8", env: { ...process.env, GATE_ROOT: d, PATH: `${bin}:${process.env.PATH}` } });
    assert.notEqual(r.status, 0); assert.match(r.stderr, new RegExp(`^Error: git \\S+ failed: ${line}$`, "m"), line);
  }
});

test("gate: with core.fileMode false, chmod +x alone is no change and the index's 100755 is a change", () => {
  // R5 F3 (R69): the gate read a file's mode from the file even where core.fileMode is false (git sets it on a file system without
  // exec bits), so there every production file read as 100755, a change, and a mode git takes from the index went unseen. There a
  // file's mode is the index's, as git takes it: a tracked file's (100644 or 100755), else 100644; a link is 120000.
  const { d, g } = repo();
  put(d, "src/b.ts", "export const b = 1;\n"); put(d, "src/c.ts", "export const c = 1;\n"); symlinkSync("old.ts", join(d, "src", "l.ts")); symlinkSync("old.ts", join(d, "src", "k.ts"));
  commit(d, "2026-03-01T10:00:00Z"); rebase(d, g);
  chmodSync(join(d, "src", "old.ts"), 0o755);  // as a file system without exec bits shows a file
  g("config", "--unset", "core.fileMode"); assert.deepEqual(gate(d).problems, [noRedLog(d, "src/old.ts")], "unset, core.fileMode is true");
  g("config", "core.fileMode", "false");
  g("update-index", "--chmod=+x", "src/b.ts");  // git commits src/b.ts as 100755
  g("rm", "-q", "--cached", "src/c.ts"); chmodSync(join(d, "src", "c.ts"), 0o755);  // untracked: git would add it as 100644, as at the base
  rmSync(join(d, "src", "l.ts")); writeFileSync(join(d, "src", "l.ts"), "old.ts");  // a file that holds the link's text is 100644; src/k.ts stays a link
  assert.deepEqual(gate(d).problems, ["src/b.ts", "src/l.ts"].map((p) => noRedLog(d, p)));
  // An unmerged path takes the mode of stage 2 (ours, here the base's 100755), not of stage 1 (the merge base's 100644).
  const m = repo();
  put(m.d, "src/m.ts", "one\n"); commit(m.d, "2026-03-01T10:00:00Z"); m.g("checkout", "-qb", "side"); put(m.d, "src/m.ts", "side\n"); commit(m.d, "2026-03-02T10:00:00Z");
  m.g("checkout", "-q", "-"); put(m.d, "src/m.ts", "ours\n"); chmodSync(join(m.d, "src", "m.ts"), 0o755); commit(m.d, "2026-03-03T10:00:00Z"); rebase(m.d, m.g);
  assert.equal(spawnSync("git", ["merge", "-q", "side"], { cwd: m.d }).status, 1, "the merge conflicts");
  m.g("checkout", "--ours", "src/m.ts"); m.g("config", "core.fileMode", "false"); chmodSync(join(m.d, "src", "m.ts"), 0o644);
  assert.match(m.g("ls-files", "-s", "src/m.ts"), /^100644 \S+ 1\t.*\n100755 \S+ 2\t.*\n100644 \S+ 3\t/);
  assert.deepEqual(gate(m.d).problems, []);
});

test("gate: a production file whose name is not UTF-8 is read", () => {
  // R5 F4 (R70): the gate decoded git's -z output as UTF-8, so a Latin-1 name read as another name, which is absent: a new or
  // edited src/caf\xe9.ts was no change. Paths are bytes; a name is decoded only to be printed, and a UTF-8 name, in a production
  // folder or in a red log, is matched as before.
  const { d, g } = repo(), latin = (p) => Buffer.concat([Buffer.from(`${d}/`), Buffer.from(p, "latin1")]);
  put(d, "gate.config.json", JSON.stringify({ ...JSON.parse(readFileSync(join(d, "gate.config.json"), "utf8")), production: ["src/", "ü/"], exempt: ["src/é.ts"] }));
  writeFileSync(latin("src/caf\xe9.ts"), "export const c = 1;\n"); commit(d, "2026-03-01T10:00:00Z"); rebase(d, g);
  assert.deepEqual(gate(d).problems, []);
  writeFileSync(latin("src/caf\xe9.ts"), "export const c = 2;\n"); put(d, "ü/a.ts", "export const u = 1;\n"); put(d, "src/é.ts", "export const e = 1;\n");
  assert.equal(record(d, "PX-U", "src/naïve.ts").status, 0); put(d, "src/naïve.ts", "export const n = 1;\n");
  const r = gate(d);
  assert.equal(r.production_files_changed, 4); assert.deepEqual(r.problems, [noRedLog(d, "src/caf\ufffd.ts"), noRedLog(d, "ü/a.ts")]);
});

test("redlog: a covered link that did not change is not changed before its red log", () => {
  // R5 F5 (R71): the red log hashed the file a link points to, while the base holds the link's text, so a red log that covered an
  // unchanged production link failed the gate. It reads a path as the gate does, through the runner's one reader.
  const { d, g } = repo(); symlinkSync("old.ts", join(d, "src", "l.ts")); commit(d, "2026-03-01T10:00:00Z"); rebase(d, g);
  const rec = record(d, "PX-K", "src/l.ts"); assert.equal(rec.status, 0, rec.stderr);
  const [c] = JSON.parse(rec.stdout).covers; assert.match(String(c.at_base), /^[0-9a-f]{40}$/); assert.equal(c.at_record, c.at_base);
  assert.deepEqual(gate(d).problems, []);
});

// R73 (N7): killing tests for the five plants of the round-5 check that lived.
test("gate: a file only its group may execute is 100644", () => {
  // p1: git records 100755 only for a file its owner may execute; a group or other exec bit alone is no change.
  const { d } = repo(); chmodSync(join(d, "src", "old.ts"), 0o655);
  assert.deepEqual(gate(d).problems, []);
});

test("gate: a folder replaced by a file is read, not a crash", () => {
  // p3: the index lists src/dir/a.ts, but src/dir is now a file, so its open fails with ENOTDIR: src/dir/a.ts is absent, as a
  // deleted file is, and src/dir is a new file.
  const { d, g } = repo(); put(d, "src/dir/a.ts", "export const a = 1;\n"); commit(d, "2026-03-01T10:00:00Z"); rebase(d, g);
  rmSync(join(d, "src", "dir"), { recursive: true }); put(d, "src/dir", "export const f = 1;\n");
  assert.deepEqual(gate(d).problems, [noRedLog(d, "src/dir")]);
});

test("gate: an ignore rule only in the default XDG ignore file still hides its file", () => {
  // p5: with no core.excludesFile in the user's config, git reads $XDG_CONFIG_HOME/git/ignore; the gate then passes no excludes
  // file, so git still reads that one.
  const { d } = repo(), home = tmp(); put(home, ".config/git/ignore", "src/local.ts\n");
  put(d, "src/local.ts", "export const l = 1;\n"); put(d, "src/new.ts", "export const b = 2;\n");
  assert.deepEqual(gate(d, { HOME: home, XDG_CONFIG_HOME: join(home, ".config") }).problems, [noRedLog(d, "src/new.ts")]);
});

test("gate: a binary production file is hashed from its bytes", () => {
  // p7: a file read as UTF-8 text turns each byte that is not UTF-8 into U+FFFD, so an unchanged binary file would read as
  // changed: against the base, in a red log and in mutation evidence. Every hash is made from the bytes as they are.
  const { d, g } = libRepo("a"), bytes = Buffer.from(Array.from({ length: 256 }, (_, i) => i)), hash = (p) => execFileSync("git", ["hash-object", "--", p], { cwd: d, encoding: "utf8" }).trim();
  writeFileSync(join(d, "src", "logo.bin"), bytes); writeFileSync(join(d, "test", "fixture.bin"), bytes);
  listed(d, "PX.a", "lib/a.mjs", [], { blobs: Object.fromEntries(["lib/a.mjs", "test/lib.test.mjs", "test/fixture.bin"].map((p) => [p, hash(p)])) }, { binds: ["test/fixture.bin"] });
  commit(d, "2026-03-01T10:00:00Z"); rebase(d, g);
  const rec = record(d, "PX-B", "src/logo.bin"); assert.equal(rec.status, 0, rec.stderr);
  const [c] = JSON.parse(rec.stdout).covers; assert.equal(c.at_base, hash("src/logo.bin")); assert.equal(c.at_record, c.at_base);
  assert.deepEqual(gate(d).problems, []);
});

// P001-A.CRUCIAL R5: the gate runs node scripts/crucial.mjs check, as it runs the card check. Any end but exit 0 (a failure, a
// crash, a signal, a missing script) fails the gate, and each line the check wrote to stderr, but a warning line, is a problem
// of its own; a check that wrote none is one problem naming its end. A "warning: " line is shown under crucial_warnings and
// fails nothing. The JSON line is read here without gate()'s shape check, so that each test fails first on its own point.
const gateRun = (d) => { const r = run(d, "gate.mjs", ["check"]); assert.ok(r.stdout, r.stderr); return { status: r.status, ...JSON.parse(r.stdout) }; };
const crucialFailed = (end, line) => `scripts/crucial.mjs check failed (exit ${end}): ${line}`;

test("gate: a crucial-check failure fails the gate", () => {
  const { d } = repo();
  // An entry that matches no tracked file is a warning: the gate passes and shows it.
  put(d, "plan/crucial-paths.txt", `${readFileSync(join(d, "plan", "crucial-paths.txt"), "utf8")}docs/none.md\n`); commit(d, "2026-03-01T10:00:00Z");
  const warning = "warning: plan/crucial-paths.txt line 4: docs/none.md matches no tracked file";
  let r = gateRun(d);
  assert.equal(r.status, 0, r.problems.join("\n")); assert.deepEqual(r.problems, []); assert.deepEqual(r.crucial_warnings, [warning]);
  // The check runs from the root the gate judges, not from the caller's folder (T007 review C1).
  const away = spawnSync(process.execPath, [join(S, "gate.mjs"), "check"], { cwd: tmp(), encoding: "utf8", env: { ...process.env, GATE_ROOT: d } });
  assert.equal(away.status, 0, away.stdout + away.stderr); assert.deepEqual(JSON.parse(away.stdout).crucial_warnings, [warning]);
  // A task line with no builder tag and a [hands] line that names a listed path: each failure is a problem of its own, and the
  // warning stays a warning.
  put(d, "specs/PX/tasks.md", "- [ ] T001 Write `src/a.ts`\n- [ ] T002 [hands] Write `scripts/b.mjs`\n"); commit(d, "2026-03-02T10:00:00Z");
  r = gateRun(d);
  assert.equal(r.status, 1); assert.equal(r.gate_ok, false);
  assert.deepEqual(r.problems, [crucialFailed(1, "specs/PX/tasks.md:1: carries 0 builder tags, not one"), crucialFailed(1, "specs/PX/tasks.md:2: [hands] names scripts/b.mjs, which matches scripts/")]);
  assert.deepEqual(r.crucial_warnings, [warning]);
  assert.deepEqual(gate(d).crucial_warnings, [warning]);
});

// X51 (T007 review E1, E3): the check judges commits. Before the commit, a change on a crucial path is a warning and the gate
// passes; once a hands commit holds it, the gate fails, naming the commit.
test("gate: a change on a crucial path is a warning until it is committed, and a hands commit of it fails the gate", () => {
  const { d } = repo(), A = "plan/crucial-anchor.txt";
  const pending = (p, e) => `warning: ${p} is not committed and matches ${e}; it is judged once committed`;
  put(d, "scripts/x.mjs", "x\n"); put(d, A, `${"0".repeat(40)}\n`); execFileSync("git", ["add", "-A"], { cwd: d });
  let r = gateRun(d);
  assert.equal(r.status, 0, r.problems.join("\n")); assert.deepEqual(r.problems, []);
  assert.deepEqual(r.crucial_warnings, [pending(A, A), pending("scripts/x.mjs", "scripts/")]);
  execFileSync("git", ["checkout", "HEAD", "--", A], { cwd: d });
  execFileSync("git", ["commit", "-qm", "x\n\nCo-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"], { cwd: d, env: on("2026-03-01T10:00:00Z") });
  const x = execFileSync("git", ["rev-parse", "HEAD"], { cwd: d, encoding: "utf8" }).slice(0, 7);
  r = gateRun(d);
  assert.equal(r.status, 1); assert.equal(r.gate_ok, false);
  assert.deepEqual(r.problems, [crucialFailed(1, `${x}: scripts/x.mjs matches scripts/ (a hands commit)`)]); assert.deepEqual(r.crucial_warnings, []);
});

test("gate: a crucial-check crash fails the gate", () => {
  const { d } = repo(), script = join(d, "scripts", "crucial.mjs");
  // The check crashes as it loads: its task-line reader is gone. The crash's lines are the problems.
  renameSync(join(d, "scripts", "task-lines.mjs"), join(d, "task-lines.mjs"));
  let r = gateRun(d);
  assert.equal(r.status, 1); assert.equal(r.gate_ok, false); assert.deepEqual(r.crucial_warnings, []);
  assert.ok(r.problems.every((p) => p.startsWith(crucialFailed(1, ""))), r.problems.join("\n"));
  assert.ok(r.problems.some((p) => /^scripts\/crucial\.mjs check failed \(exit 1\): Error \[ERR_MODULE_NOT_FOUND\]: Cannot find module '.*\/task-lines\.mjs'/.test(p)), r.problems.join("\n"));
  // A check that warns, then throws: the throw fails the gate, and the warning stays a warning.
  writeFileSync(script, 'console.error("warning: plan/crucial-paths.txt line 9: x matches no tracked file");\nthrow new Error("the check broke");\n');
  r = gateRun(d);
  assert.equal(r.status, 1); assert.ok(r.problems.includes(crucialFailed(1, "Error: the check broke")), r.problems.join("\n"));
  assert.ok(r.problems.every((p) => !p.includes("warning:")), r.problems.join("\n"));
  assert.deepEqual(r.crucial_warnings, ["warning: plan/crucial-paths.txt line 9: x matches no tracked file"]);
  // An exit other than 0 or 1 and a signal, with no message: one problem naming the end.
  for (const [code, end] of [["process.exit(7);\n", 7], ['process.kill(process.pid, "SIGKILL");\n', "SIGKILL"]]) {
    writeFileSync(script, code);
    r = gateRun(d);
    assert.equal(r.status, 1, String(end)); assert.deepEqual(r.problems, [crucialFailed(end, "no message")]); assert.deepEqual(r.crucial_warnings, []);
  }
});

test("gate: a missing crucial script fails the gate", () => {
  const { d } = repo();
  rmSync(join(d, "scripts", "crucial.mjs"));
  const r = gateRun(d);
  assert.equal(r.status, 1); assert.equal(r.gate_ok, false); assert.deepEqual(r.crucial_warnings, []);
  assert.ok(r.problems.every((p) => p.startsWith(crucialFailed(1, ""))), r.problems.join("\n"));
  assert.ok(r.problems.some((p) => /^scripts\/crucial\.mjs check failed \(exit 1\): Error: Cannot find module '.*\/scripts\/crucial\.mjs'$/.test(p)), r.problems.join("\n"));
});
