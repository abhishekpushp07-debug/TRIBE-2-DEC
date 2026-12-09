// @ts-check
// P001-A.PROG version 4: the percent from plan/progress.csv, with checks 1 to 4 read from Node's JUnit XML (D-165 to D-167, D-191).
// Every test builds a throwaway git repository with two small guide phases, so the checks run against real commits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const SCRIPT = join(import.meta.dirname, "..", "progress.py");
const AT = "2026-12-08T14:00:00+05:30";
// Built, so that this file holds none of the markers that R7 and scripts/suite-check.mjs refuse in a test file.
const SKIP = "sk" + "ip", TODO = "to" + "do", ONLY = "on" + "ly", EXPECT_FAILURE = "expect" + "Failure";

/** The caller's environment without git's, the test runner's and colour variables, so that no child reaches another repository. */
const baseEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GIT_|NODE_TEST_CONTEXT$|FORCE_COLOR$|NO_COLOR$)/.test(k)));
/** @param {string} dir @param {string[]} args @param {Record<string, string>} [env] */
const py = (dir, args, env = {}) => {
  const r = spawnSync("python3", [SCRIPT, "--root", dir, ...args], { encoding: "utf8", env: { ...baseEnv(), PROGRESS_NOW: AT, ...env } });
  return { code: r.status, out: r.stdout + r.stderr };
};
/** @param {string} dir @param {string[]} args @returns {Promise<{ code: number | null, out: string, end: number }>} */
const pyAsync = (dir, args) => new Promise((resolve) => {
  const p = spawn("python3", [SCRIPT, "--root", dir, ...args], { env: { ...baseEnv(), PROGRESS_NOW: AT } });
  let out = "";
  p.stdout.on("data", (d) => { out += d; });
  p.stderr.on("data", (d) => { out += d; });
  p.on("close", (code) => resolve({ code, out, end: Date.now() }));
});
/** @param {string} dir @param {...string} args */
const git = (dir, ...args) => {
  const r = spawnSync("git", ["-C", dir, "-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid", "-c", "commit.gpgsign=false", ...args],
    { encoding: "utf8", env: baseEnv() });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};
/** @param {string} dir @param {string} path @param {string} text */
const put = (dir, path, text) => { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), text); };
/** @param {string} dir @param {string} path */
const read = (dir, path) => existsSync(join(dir, path)) ? readFileSync(join(dir, path), "utf8") : "";
/** @param {string} dir */
const commit = (dir) => { git(dir, "add", "-A"); git(dir, "commit", "-q", "--allow-empty", "-m", "fixture"); return git(dir, "rev-parse", "HEAD"); };
/** @param {string} dir */
const ledger = (dir) => read(dir, "plan/progress.csv");
/** @param {string} dir @param {string} id */
const row = (dir, id) => ledger(dir).split("\n").find((l) => l.startsWith(id + ",")) ?? "";
/** @param {string} out */
const first = (out) => out.split("\n")[0];
/** The status line, its counts with thousands separators. @param {string} pct @param {number} done @param {number} total */
const line = (pct, done, total, at = "14:00") =>
  `PROGRESS ${pct}%  (${done.toLocaleString("en-US")} / ${total.toLocaleString("en-US")} pockets)   scripts/progress.py at ${at} IST`;
/** The lines of the newest entry in PROGRESS.md. @param {string} md */
const top = (md) => (md.split("```text\n")[1] ?? "").split("\n```")[0]?.split("\n") ?? [];
/** @param {() => boolean} ok */
const waitFor = async (ok) => { for (let i = 0; i < 1200 && !ok(); i++) await new Promise((r) => setTimeout(r, 50)); };

const P001 = "# P001 · Fixture one\n\n## Pockets\n- **A.** **Read the facts** (Part 4):\n  - a sub-bullet is not a pocket\n"
  + "- **B.** **Map the template:**\n- **C.** Resource budget. More words.\n\n## Done means proven\n- **D.** not a pocket\n";
const P002 = "# P002 · Fixture two\n\n### C13 · Statements\n- **1A.** **Read and restate.**\n- **1B.** **Build or adopt.** Record it.\n\n"
  + "### C14 · Limits\n- **2A.** **Converge.** Full suite.\n\n## Done means proven\nNothing.\n";
const PROVE = ["Benchmark run", "Design gate", "Independent review", "Device regression"];
/** @param {string} phase @param {string[]} pockets */
const rows = (phase, pockets) => [...pockets, ...PROVE.map((t, i) => `${phase}-B.${i + 1},${t}`)].map((r) => `${r},todo,`);
const LEDGER = ["id,title,status,commit", ...rows("P001", ["P001-A.A,Read the facts", "P001-A.B,Map the template", "P001-A.C,Resource budget"]),
  ...rows("P002", ["P002-A.1A,C13: Read and restate", "P002-A.1B,C13: Build or adopt", "P002-A.2A,C14: Converge"])].join("\n") + "\n";

/** A test in a fresh fixture repository, removed afterwards whatever happens. @param {string} name @param {(dir: string) => void | Promise<void>} body */
const repoTest = (name, body) => test(name, async () => {
  const dir = mkdtempSync(join(tmpdir(), "progress-"));
  try {
    put(dir, "memory/product/TRIBE-BUILD-GUIDE/phases/P001.md", P001);
    put(dir, "memory/product/TRIBE-BUILD-GUIDE/phases/P002.md", P002);
    put(dir, "plan/progress.csv", LEDGER);
    put(dir, ".gitignore", "node_modules/\nscratch/\n");
    git(dir, "init", "-q", "-b", "main");
    commit(dir);
    await body(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** The usual command: the spec reporter for people, the JUnit XML into the pocket's folder. @param {string} id @param {string} [file] */
const cmd = (id, file = `scripts/test/${id}.test.mjs`) =>
  `node --test --test-reporter=spec --test-reporter-destination=stdout --test-reporter=junit --test-reporter-destination=evidence/${id}/tests/node.xml ${file}`;
/**
 * A code pocket: its spec (a list of files, then the list of its tests), its test file, a recorded run, one commit.
 * @param {string} dir @param {string} id @param {{ names?: string[], listed?: string[], head?: string, body?: string }} [o]
 */
const pocket = (dir, id, o = {}) => {
  const names = o.names ?? [`R1 ${id} works`];
  put(dir, `specs/${id}/spec.md`, `# ${id}\n\n## Files\n\n- \`scripts/test/${id}.test.mjs\`\n\n## Tests\n\n${(o.listed ?? names).map((n) => `- \`${n}\``).join("\n")}\n`);
  put(dir, `scripts/test/${id}.test.mjs`, `import { test } from "node:test";\nimport assert from "node:assert/strict";\n${o.head ?? ""}\n`
    + names.map((n) => `test(${JSON.stringify(n)}, async (t) => { ${o.body ?? "assert.ok(true);"} });\n`).join(""));
  const rec = py(dir, ["record", id, "--", cmd(id)]);
  return { rec, sha: commit(dir) };
};
/** @param {string} dir @param {string} id @param {Parameters<typeof pocket>[2]} [o] */
const done = (dir, id, o) => { pocket(dir, id, o); return py(dir, ["mark", id, "done"]); };

repoTest("R1 the ledger is id,title,status,commit and a pocket's spec and evidence are found from its id", (dir) => {
  let r = py(dir, ["status"]);
  assert.equal(r.code, 0, r.out);
  assert.equal(first(r.out), line("0.00", 0, 14));
  const { sha } = pocket(dir, "P001-A.A");
  r = py(dir, ["mark", "P001-A.A", "done"]);
  assert.equal(r.code, 0, r.out);
  assert.equal(row(dir, "P001-A.A"), `P001-A.A,Read the facts,done,${sha}`);
  assert.equal(first(py(dir, ["status"]).out), line("7.14", 1, 14));
  put(dir, "plan/progress.csv", ledger(dir).replace("id,title,status,commit", "id,phase,title,status,commit,evidence"));
  r = py(dir, ["status"]);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /id,title,status,commit/);
});

repoTest("R2 a ledger that would shrink the total, repeats or bends an id, or holds an unknown status or phase is refused, and add grows it", (dir) => {
  const csv = ledger(dir);
  for (const { text, why } of [{ text: csv + '"P001-A.Z\n",A bent id,todo,\n', why: /bad 'P001-A\.Z\\n'/ },
    { text: csv.replace(/^P002-A\.1B,.*\n/m, ""), why: /missing 'P002-A\.1B'/ }, { text: csv.replace(/^P001-B\.2,.*\n/m, ""), why: /missing 'P001-B\.2'/ },
    { text: csv + "P001-A.A,Read the facts again,todo,\n", why: /repeated 'P001-A\.A'/ },
    { text: csv.replace("Resource budget,todo", "Resource budget,finished"), why: /bad 'P001-A\.C'/ },
    { text: csv + "P009-A.X,No such phase,todo,\n", why: /bad 'P009-A\.X'/ }, { text: csv + "P001-A.Y,A row,with,five,fields\n", why: /id,title,status,commit/ }]) {
    put(dir, "plan/progress.csv", text);
    const r = py(dir, ["status"]);
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, why);
  }
  put(dir, "plan/progress.csv", csv);
  const r = py(dir, ["add", "P001-A.S4", "--title", "Move the   old\nfolders"]);
  assert.equal(r.code, 0, r.out);
  assert.equal(row(dir, "P001-A.S4"), "P001-A.S4,Move the old folders,todo,");
  assert.equal(first(py(dir, ["status"]).out), line("0.00", 0, 15));
  for (const id of ["P001-A.S4", "P009-A.X", "P001-A.Z\n", "P001-a.q"]) assert.equal(py(dir, ["add", id, "--title", "x"]).code, 2, JSON.stringify(id));
  assert.equal(ledger(dir).trim().split("\n").length, 16);
});

repoTest("R3 the percent counts only checked done pockets and is floored to two decimals, in status and status --json", (dir) => {
  for (const id of ["P001-A.A", "P001-A.B"]) { const m = done(dir, id); assert.equal(m.code, 0, m.out); }
  put(dir, "plan/progress.csv", ledger(dir).replace("P001-A.C,Resource budget,todo,", "P001-A.C,Resource budget,done,"));
  const r = py(dir, ["status"]);
  assert.equal(r.code, 1, r.out);
  assert.equal(first(r.out), line("14.28", 2, 14), "2/14 is 14.2857…%: shown as 14.28, never 14.29");
  assert.match(r.out, /^P001-A\.C: check 1/m);
  const j = JSON.parse(py(dir, ["status", "--json"]).out);
  assert.deepEqual([j.percent, j.done, j.total, Object.keys(j.failing)], ["14.28", 2, 14, ["P001-A.C"]]);
  put(dir, "plan/progress.csv", ledger(dir) + Array.from({ length: 1000 }, (_, i) => `P001-A.X${i},Added,todo,\n`).join(""));
  assert.equal(first(py(dir, ["status"]).out), line("0.19", 2, 1014), "2 of 1,014 pockets");
});

repoTest("R4 the kind is computed: code needs its tests, run its linked output, doc only its commit", (dir) => {
  // doc: P001-A.C keeps its document in its spec folder, P001-A.A in its evidence folder; a ledger title of Converge does not make
  // a guide pocket a run pocket
  put(dir, "plan/progress.csv", ledger(dir).replace("Resource budget", "Converge"));
  put(dir, "specs/P001-A.C/budget.md", "# Budget\n");
  put(dir, "evidence/P001-A.A/facts.md", "# Facts\n");
  commit(dir);
  let r = py(dir, ["mark", "P001-A.C", "done"]);
  assert.equal(r.code, 0, r.out);
  r = py(dir, ["mark", "P001-A.A", "done"]);
  assert.equal(r.code, 0, r.out);
  // run: a prove pocket, a guide Converge pocket renamed in the ledger, and an added Converge pocket need their output linked
  assert.equal(py(dir, ["add", "P002-A.S5", "--title", "C14: Converge"]).code, 0);
  put(dir, "plan/progress.csv", ledger(dir).replace("P002-A.2A,C14: Converge", "P002-A.2A,C14: Notes"));
  for (const { id, sheet } of [{ id: "P001-B.1", sheet: "gates/P001-B.md" }, { id: "P002-A.2A", sheet: "reports/P002-A.md" },
    { id: "P002-A.S5", sheet: "gates/P002-A.md" }]) {
    put(dir, `evidence/${id}/output.txt`, "raw output\n");
    commit(dir);
    r = py(dir, ["mark", id, "done"]);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /must be committed and named in reports\/P00\d-[AB]\.md or gates\/P00\d-[AB]\.md/);
    put(dir, sheet, `- ${id}: evidence/${id}/output.txt\n`);
    commit(dir);
    r = py(dir, ["mark", id, "done"]);
    assert.equal(r.code, 0, r.out);
  }
  // code: a commit that changed scripts/ with the pocket's evidence, or a red log of the pocket, means it needs its tests
  put(dir, "evidence/P001-A.B/notes.txt", "notes\n");
  put(dir, "scripts/tool.mjs", "export {};\n");
  commit(dir);
  put(dir, "evidence/redlogs/P002-A.1A.r1.json", "{}\n");
  commit(dir);
  put(dir, "specs/P002-A.1A/notes.md", "notes\n");
  commit(dir);
  for (const id of ["P001-A.B", "P002-A.1A"]) {
    r = py(dir, ["mark", id, "done"]);
    assert.equal(r.code, 1, r.out);
    assert.ok(r.out.includes(`${id}: check 1: `) && r.out.includes(`changed evidence/${id}/tests/\n`), r.out);
  }
  assert.equal(first(py(dir, ["status"]).out), line("33.33", 5, 15));
  rmSync(join(dir, "evidence/P001-B.1"), { recursive: true });
  commit(dir);
  assert.match(py(dir, ["status"]).out, /^P001-B\.1: check 2: evidence\/P001-B\.1\/ must be committed/m, "the linked output is gone at HEAD");
  r = py(dir, ["update"]);
  assert.match(r.out, /^Jaanch: 0 random done pockets dobara test kiye: 0\/0 pass · wapas doing: P001-B\.1$/m, "only code pockets are re-run");
});

repoTest("R5 check 1: a commit outside HEAD's history, a ref name, a short hash or one off the proof path does not count, and a shallow clone is refused", (dir) => {
  const { sha } = pocket(dir, "P001-A.A");
  git(dir, "checkout", "-q", "-b", "side");
  put(dir, "evidence/P001-A.A/tests/extra.txt", "side\n");
  const side = commit(dir);
  git(dir, "checkout", "-q", "main");
  put(dir, "specs/P001-A.A/notes.md", "notes\n");
  put(dir, "evidence/P001-A.A/notes.txt", "notes\n");
  put(dir, "scripts/test/P001-A.A.helper.mjs", "export {};\n");
  const off = commit(dir);
  const csv = ledger(dir);
  for (const bad of [side, "main", sha.slice(0, 12), off, "0".repeat(40)]) {
    put(dir, "plan/progress.csv", csv.replace("P001-A.A,Read the facts,todo,", `P001-A.A,Read the facts,done,${bad}`));
    const r = py(dir, ["status"]);
    assert.equal(r.code, 1, `${bad}: ${r.out}`);
    assert.match(r.out, /^P001-A\.A: check 1/m, bad);
    assert.equal(first(r.out), line("0.00", 0, 14), bad);
  }
  put(dir, "plan/progress.csv", csv.replace("P001-A.A,Read the facts,todo,", `P001-A.A,Read the facts,done,${sha}`));
  assert.equal(first(py(dir, ["status"]).out), line("7.14", 1, 14));
  commit(dir);
  // a proof commit that came in through a merge whose result equals main's own copy is in the full history; main's commit also
  // changes another file, or both sides would make the same commit and nothing would be merged
  git(dir, "checkout", "-q", "-b", "twin");
  put(dir, "evidence/P001-A.A/tests/twin.txt", "twin\n");
  const twin = commit(dir);
  git(dir, "checkout", "-q", "main");
  put(dir, "evidence/P001-A.A/tests/twin.txt", "twin\n");
  put(dir, "notes.md", "main's own copy\n");
  commit(dir);
  git(dir, "merge", "-q", "--no-ff", "-m", "merge twin", "twin");
  assert.equal(git(dir, "rev-list", "--count", "--merges", "HEAD"), "1", "a merge was made");
  put(dir, "plan/progress.csv", csv.replace("P001-A.A,Read the facts,todo,", `P001-A.A,Read the facts,done,${twin}`));
  assert.equal(first(py(dir, ["status"]).out), line("7.14", 1, 14), "the merged commit counts");
  git(dir, "clone", "-q", "--depth", "1", `file://${dir}`, join(dir, "scratch/shallow"));
  const r = py(join(dir, "scratch/shallow"), ["status"]);
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /shallow/);
});

repoTest("R6 check 2: only a run whose XML passed counts; a failure without an assertion, a skip, a todo or a cancel does not", (dir) => {
  assert.equal(done(dir, "P001-A.A").code, 0);
  const xml = "evidence/P001-A.A/tests/node.xml", good = read(dir, xml);
  /** @param {string} inner */
  const one = (inner) => `<?xml version="1.0" encoding="utf-8"?>\n<testsuites>\n<testcase name="R1 P001-A.A works">${inner}</testcase>\n</testsuites>\n`;
  for (const { text, why } of [{ text: one('<failure type="testCodeFailure">AssertionError [ERR_ASSERTION]: 1 !== 2</failure>'),
    why: /check 2: evidence\/P001-A\.A\/tests\/node\.xml failed on an assertion: `R1 P001-A\.A works`/ },
  { text: one('<failure type="testCodeFailure">TypeError: x is not a function</failure>'), why: /`R1 P001-A\.A works` failed without an assertion \(testCodeFailure\)/ },
  { text: one('<failure type="cancelledByParent">test did not finish before its parent and was cancelled</failure>'), why: /without an assertion \(cancelledByParent\)/ },
  { text: one('<skipped type="skipped" message="true"/>'), why: /`R1 P001-A\.A works` was skipped or left to do/ },
  { text: one('<skipped type="todo" message="true"/>'), why: /`R1 P001-A\.A works` was skipped or left to do/ },
  { text: "<testsuites>\n</testsuites>\n", why: /it holds no test case/ }, { text: "ℹ tests 1\nℹ pass 1\n", why: /it is not JUnit XML/ }]) {
    put(dir, xml, text);
    commit(dir);
    const r = py(dir, ["status"]);
    assert.equal(r.code, 1, r.out);
    assert.equal(first(r.out), line("0.00", 0, 14));
    assert.match(r.out, why);
  }
  put(dir, xml, good);
  commit(dir);
  assert.equal(first(py(dir, ["status"]).out), line("7.14", 1, 14));
});

repoTest("R6 check 2: run.txt must hold a whitelisted command, its start time and exit code 0, with its XML committed", (dir) => {
  assert.equal(done(dir, "P001-A.A").code, 0);
  const run = "evidence/P001-A.A/tests/run.txt", good = read(dir, run);
  assert.equal(good, `$ ${cmd("P001-A.A")}\nstarted 2026-12-08 14:00 IST\nexit code: 0\n`);
  for (const bad of [good.replace(/^\$ .*$/m, "$ true"), good.replace("evidence/P001-A.A/tests/node.xml", "evidence/P001-A.B/tests/node.xml"),
    good.replace(/^(\$ .*)$/m, "$1\nnode --test scripts/test/P001-A.A.test.mjs"), good.replace(/^started .*\n/m, ""), good.replace("exit code: 0", "exit code: 1")]) {
    put(dir, run, bad);
    commit(dir);
    const r = py(dir, ["status"]);
    assert.match(r.out, /^P001-A\.A: check 2/m, bad);
    assert.equal(first(r.out), line("0.00", 0, 14), bad);
  }
  put(dir, run, good);
  git(dir, "rm", "-q", "--cached", "evidence/P001-A.A/tests/node.xml");
  git(dir, "commit", "-q", "-am", "the XML is gone at HEAD and stays on disk, uncommitted");
  assert.match(py(dir, ["status"]).out, /^P001-A\.A: check 2: evidence\/P001-A\.A\/tests\/node\.xml is refused: it is missing$/m);
  commit(dir);
  assert.equal(first(py(dir, ["status"]).out), line("7.14", 1, 14));
});

repoTest("R7 check 3: every listed test is a passed test case by exact name, in committed test files with no skip, todo, only or expectFailure marker", (dir) => {
  let r = done(dir, "P001-A.A", { names: ["R1 P001-A.A works", "R2 short and longer"], listed: ["R1 P001-A.A works", "R2 short"] });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /check 3: `R2 short` is not a passed test case/);
  // every list item counts, whatever its bullet; a test that has subtests is not a test case
  pocket(dir, "P001-A.B", { names: ["R1 parent"], body: 'await t.test("R1 child", () => {});' });
  put(dir, "specs/P001-A.B/spec.md", read(dir, "specs/P001-A.B/spec.md") + "* `R2 nobody wrote this`\n3. and `R3 nor this` or `R4 nor that`\n");
  commit(dir);
  r = py(dir, ["mark", "P001-A.B", "done"]);
  assert.equal(r.code, 1, r.out);
  for (const name of ["R1 parent", "R2 nobody wrote this", "R3 nor this", "R4 nor that"]) assert.ok(r.out.includes(`check 3: \`${name}\` is not a passed test case`), r.out);
  r = done(dir, "P001-A.C", { listed: [] });
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /check 3: specs\/P001-A\.C\/spec\.md names no test/);
  // a name with XML's special characters counts by its exact text; a later marker, or a deleted test file, undoes the pocket
  r = done(dir, "P002-A.1A", { names: ['R1 escapes <xml> & "quotes"'] });
  assert.equal(r.code, 0, r.out);
  const file = "scripts/test/P002-A.1A.test.mjs", good = read(dir, file);
  for (const edit of [good.replace("async (t) =>", `{ timeout: 1000, ${SKIP}: true }, async (t) =>`), good.replace("async (t) => {", `async (t) => { t.${SKIP}();`),
    good.replace("async (t) =>", `{ ${EXPECT_FAILURE}: true }, async (t) =>`), good.replace("\ntest(", `\ntest.${ONLY}(`),
    good.replace("\ntest(", `\ntest.${TODO}(`)]) {
    put(dir, file, edit);
    commit(dir);
    r = py(dir, ["status"]);
    assert.match(r.out, /^P002-A\.1A: check 3: scripts\/test\/P002-A\.1A\.test\.mjs holds a skip, todo, only or expectFailure marker$/m, edit);
    assert.equal(first(r.out), line("0.00", 0, 14));
  }
  rmSync(join(dir, file));
  commit(dir);
  assert.match(py(dir, ["status"]).out, /^P002-A\.1A: check 3: scripts\/test\/P002-A\.1A\.test\.mjs is not committed$/m);
});

repoTest("R8 mark sets done only when the checks pass, with the newest proof commit, and other statuses as given", (dir) => {
  let r = py(dir, ["mark", "P001-A.A", "done"]);
  assert.equal(r.code, 1, r.out);
  assert.equal(row(dir, "P001-A.A"), "P001-A.A,Read the facts,todo,");
  const red = pocket(dir, "P001-A.A", { body: "assert.equal(1, 2);" });
  assert.equal(red.rec.code, 1, red.rec.out);
  r = py(dir, ["mark", "P001-A.A", "done"]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /check 2: .*failed on an assertion/);
  assert.equal(row(dir, "P001-A.A"), "P001-A.A,Read the facts,todo,");
  const { sha } = pocket(dir, "P001-A.A");
  put(dir, "README.md", "a later commit, off the proof path\n");
  commit(dir);
  r = py(dir, ["mark", "P001-A.A", "done"]);
  assert.equal(r.code, 0, r.out);
  assert.equal(row(dir, "P001-A.A"), `P001-A.A,Read the facts,done,${sha}`);
  for (const status of ["doing", "blocked", "todo"]) {
    r = py(dir, ["mark", "P001-A.A", status]);
    assert.equal(r.code, 0, r.out);
    assert.equal(row(dir, "P001-A.A"), `P001-A.A,Read the facts,${status},${sha}`, "the commit is kept");
  }
  assert.equal(py(dir, ["mark", "P001-A.A", "finished"]).code, 2);
  assert.equal(py(dir, ["mark", "P009-A.Q", "doing"]).code, 2);
});

repoTest("R9 record refuses a forged command or an unknown pocket and runs nothing", (dir) => {
  const t = "scripts/test/x.test.mjs";
  put(dir, t, 'import { test } from "node:test";\ntest("R1 x", () => {});\n');
  commit(dir);
  for (const forged of ["", `node --test ${t}\nnode --test ${t}`, `node --test ${t} || touch pwned`, `node --test ${t}; touch pwned`,
    `node --test ${t} | touch pwned`, `node --test ${t} > pwned`, `node --test ${t} & touch pwned`, `$(touch pwned) --test ${t}`,
    `\`touch pwned\` --test ${t}`, "node -e 1", `node --test --eval 1 ${t}`, `node --test --test-reporter=dot ${t}`,
    "cd scripts && node --test test/x.test.mjs", `node --test --import ./pwned.mjs ${t}`, `NODE_OPTIONS=--require=./pwned.cjs node --test ${t}`,
    `PATH=fakebin:$PATH node --test ${t}`, `fakebin/node --test ${t}`, "node --test /tmp/x.test.mjs", "node --test ../x.test.mjs",
    `node --test --test-reporter=./pwned.mjs ${t}`, `node --test --test-${ONLY} ${t}`, `node --test --test-name-pattern=R1 ${t}`,
    `node --test --test-reporter=junit --test-reporter-destination=evidence/P001-A.B/tests/x.xml ${t}`,
    `node --test --test-reporter=junit --test-reporter-destination=/tmp/x.xml ${t}`, `node --test '${t}`]) {
    const r = py(dir, ["record", "P001-A.A", "--", forged]);
    assert.equal(r.code, 2, `${JSON.stringify(forged)}: ${r.out}`);
  }
  assert.equal(py(dir, ["record", "P001-A.Q", "--", cmd("P001-A.Q", t)]).code, 2, "a pocket that is not in the ledger");
  assert.equal(existsSync(join(dir, "pwned")), false, "nothing ran");
  assert.equal(existsSync(join(dir, "evidence")), false, "nothing was written");
  const ok = py(dir, ["record", "P001-A.A", "--", cmd("P001-A.A", t)]);
  assert.equal(ok.code, 0, ok.out);
});

repoTest("R9 record saves the XML and run.txt, gives the command only PATH and a fresh HOME, and refuses secrets", (dir) => {
  put(dir, "scripts/test/env.test.mjs", 'import { test } from "node:test";\nimport { writeFileSync } from "node:fs";\n'
    + 'test("R1 env", () => { writeFileSync("scratch/env.json", JSON.stringify(process.env)); });\n');
  put(dir, "scratch/.keep", "");
  commit(dir);
  put(dir, "evidence/P001-A.A/tests/old.xml", "a stale run\n");
  const command = "PATH=/opt/node24/bin:$PATH " + cmd("P001-A.A", "scripts/test/env.test.mjs");
  const r = py(dir, ["record", "P001-A.A", "--", command], { FIXTURE_DEPLOY_TOKEN: "x".repeat(16), NODE_OPTIONS: "--no-deprecation", FORCE_COLOR: "1" });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /✔ R1 env/, "the spec reporter's output is shown");
  const env = JSON.parse(read(dir, "scratch/env.json") || "{}");
  // a count, so that a failure never prints the names of this machine's variables
  assert.equal(Object.keys(env).filter((k) => !["HOME", "PATH", "NODE_TEST_CONTEXT", "NODE_TEST_WORKER_ID", "PWD", "SHLVL", "_"].includes(k)).length, 0,
    "only PATH and a fresh HOME reach the command");
  assert.ok(env.PATH && env.HOME, "PATH and HOME are set");
  assert.notEqual(env.HOME, process.env.HOME);
  assert.equal(existsSync(env.HOME), false, "the temporary HOME is gone afterwards");
  assert.deepEqual(readdirSync(join(dir, "evidence/P001-A.A/tests")).sort(), ["node.xml", "run.txt"], "record starts from an empty folder");
  assert.equal(read(dir, "evidence/P001-A.A/tests/run.txt"), `$ ${command}\nstarted 2026-12-08 14:00 IST\nexit code: 0\n`);
  assert.match(read(dir, "evidence/P001-A.A/tests/node.xml"), /<testcase name="R1 env"/);
  // a planted secret in a test's name reaches the XML, with or without the spec reporter: nothing is saved, and the value is never printed
  put(dir, "scripts/test/leak.test.mjs", `import { test } from "node:test";\ntest(${JSON.stringify("R1 api" + "_key=" + "Q".repeat(20))}, () => {});\n`);
  commit(dir);
  for (const leak of [cmd("P001-A.B", "scripts/test/leak.test.mjs"), cmd("P001-A.B", "scripts/test/leak.test.mjs").replace(/ --test-reporter=spec \S+/, "")]) {
    const bad = py(dir, ["record", "P001-A.B", "--", leak]);
    assert.equal(bad.code, 4, bad.out);
    assert.doesNotMatch(bad.out, /QQQQQQQQ/);
    assert.deepEqual(readdirSync(join(dir, "evidence/P001-A.B/tests")), [], "nothing is saved");
  }
  // a scanner that cannot start counts as a hit: the command finds node through its PATH prefix, the scanner finds none
  const noNode = (process.env.PATH ?? "").split(":").filter((d) => !existsSync(join(d, "node"))).join(":");
  const blind = py(dir, ["record", "P001-A.C", "--", command.replaceAll("P001-A.A", "P001-A.C")], { PATH: noNode });
  assert.equal(blind.code, 4, blind.out);
  assert.deepEqual(readdirSync(join(dir, "evidence/P001-A.C/tests")), [], "the run's XML is removed");
  // so does a scanner that starts and fails: node refuses an unknown option in NODE_OPTIONS (exit 9), which the command does not get
  const broken = py(dir, ["record", "P001-A.C", "--", command.replaceAll("P001-A.A", "P001-A.C")], { NODE_OPTIONS: "--no-such-option" });
  assert.equal(broken.code, 4, broken.out);
  assert.deepEqual(readdirSync(join(dir, "evidence/P001-A.C/tests")), [], "the run's XML is removed");
});

repoTest("R9 record kills the whole process group at its timeout", (dir) => {
  const nap = `29${process.pid % 1000}.5`;
  put(dir, "scripts/test/slow.test.mjs", 'import { test } from "node:test";\nimport { spawn } from "node:child_process";\n'
    + `test("R1 waits", () => new Promise(() => { spawn("sleep", ["${nap}"], { stdio: "ignore" }); }));\n`);
  commit(dir);
  try {
    const r = py(dir, ["record", "P001-A.A", "--timeout", "5", "--", cmd("P001-A.A", "scripts/test/slow.test.mjs")]);
    assert.equal(spawnSync("pgrep", ["-f", `sleep ${nap}`]).status, 1, "no process of the run is left");
    assert.equal(r.code, 124, r.out);
    assert.match(read(dir, "evidence/P001-A.A/tests/run.txt"), /\nexit code: 124\n$/);
  } finally {
    spawnSync("pkill", ["-f", `sleep ${nap}`]);
  }
});

repoTest("R10 update re-runs 3 random done code pockets at HEAD and moves failures and failing checks back to doing", (dir) => {
  const ids = ["P001-A.A", "P001-A.B", "P001-A.C", "P002-A.1A", "P002-A.1B"], picks = join(dir, "scratch/picks.txt");
  mkdirSync(join(dir, "scratch"));
  for (const id of ids) {
    const m = done(dir, id, { head: 'import { appendFileSync } from "node:fs";', body: `appendFileSync(${JSON.stringify(picks)}, "${id} "); assert.ok(true);` });
    assert.equal(m.code, 0, m.out);
  }
  // the 3 are chosen at random: six updates do not all re-run the same 3 of the 5 (by chance they would once in 100,000 runs)
  rmSync(picks);
  for (let i = 0; i < 6; i++) assert.equal(py(dir, ["update"]).code, 0);
  assert.ok(new Set(read(dir, "scratch/picks.txt").split(" ").filter(Boolean)).size > 3, read(dir, "scratch/picks.txt"));
  // P002-A.1B loses its XML at HEAD (check 2); the other four fail at HEAD but pass in the working tree
  rmSync(join(dir, "evidence/P002-A.1B/tests/node.xml"));
  const good = ids.map((id) => read(dir, `scripts/test/${id}.test.mjs`));
  ids.slice(0, 4).forEach((id, i) => put(dir, `scripts/test/${id}.test.mjs`, (good[i] ?? "").replace("assert.ok(true);", "assert.equal(1, 2);")));
  commit(dir);
  ids.slice(0, 4).forEach((id, i) => put(dir, `scripts/test/${id}.test.mjs`, good[i] ?? ""));
  const r = py(dir, ["update", "--now", "x", "--next", "y"]);
  assert.equal(r.code, 0, r.out);
  assert.equal(first(r.out), line("7.14", 1, 14));
  assert.match(r.out, /^Jaanch: 3 random done pockets dobara test kiye: 0\/3 pass · wapas doing: (P00\d-A\.\w+, ){3}P002-A\.1B$/m);
  assert.equal(ids.filter((id) => row(dir, id).includes(",doing,")).length, 4, ledger(dir));
});

repoTest("R10 the re-check runs in a fresh worktree of HEAD with node_modules linked, and removes it", (dir) => {
  put(dir, "node_modules/fixture-dep/index.js", "export const one = 1;\n");
  put(dir, "scratch/add.mjs", "export const add = (a, b) => a + b;\n");
  let m = done(dir, "P001-A.A", { head: 'import { one } from "fixture-dep";', body: "assert.equal(one, 1);" });
  assert.equal(m.code, 0, m.out);
  m = done(dir, "P001-A.B", { head: 'import { add } from "../../scratch/add.mjs";', body: "assert.equal(add(1, 2), 3);" });
  assert.equal(m.code, 0, m.out);
  const r = py(dir, ["update"]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^Jaanch: 2 random done pockets dobara test kiye: 1\/2 pass · wapas doing: P001-A\.B$/m, "scratch/ is not committed");
  assert.match(row(dir, "P001-A.A"), /,done,/);
  assert.equal(git(dir, "worktree", "list", "--porcelain").split("\n").filter((l) => l.startsWith("worktree ")).length, 1, "the worktrees are removed");
  assert.ok(existsSync(join(dir, "node_modules/fixture-dep/index.js")), "the linked node_modules is kept");
});

repoTest("R10 the re-check applies checks 2 and 3 to the re-run: a runtime skip or a hand-written XML moves the pocket back", (dir) => {
  // P002-A.1A: a later commit makes its test skip itself at run time, which no marker shows
  let m = done(dir, "P002-A.1A");
  assert.equal(m.code, 0, m.out);
  const file = "scripts/test/P002-A.1A.test.mjs";
  put(dir, file, read(dir, file).replace("assert.ok(true);", 'const how = "sk" + "ip"; t[how]();'));
  commit(dir);
  assert.equal(first(py(dir, ["status"]).out), line("7.14", 1, 14), "checks 1 to 3 at HEAD pass");
  let r = py(dir, ["update"]);
  assert.match(r.out, /^Jaanch: 1 random done pocket dobara test kiye: 0\/1 pass · wapas doing: P002-A\.1A$/m);
  assert.match(r.out, /^P002-A\.1A: re-check: check 2: evidence\/P002-A\.1A\/tests\/node\.xml is refused: `R1 P002-A\.1A works` was skipped or left to do$/m);
  // P001-A.C: run.txt names a passing file without the spec's test, and the XML that claims the test was typed by hand
  put(dir, "specs/P001-A.C/spec.md", "# P001-A.C\n\n## Tests\n\n- `R1 P001-A.C works`\n");
  put(dir, "scripts/test/other.test.mjs", 'import { test } from "node:test";\ntest("R1 other", () => {});\n');
  put(dir, "evidence/P001-A.C/tests/run.txt", `$ ${cmd("P001-A.C", "scripts/test/other.test.mjs")}\nstarted 2026-12-08 14:00 IST\nexit code: 0\n`);
  put(dir, "evidence/P001-A.C/tests/node.xml", '<?xml version="1.0" encoding="utf-8"?>\n<testsuites>\n<testcase name="R1 P001-A.C works"/>\n</testsuites>\n');
  commit(dir);
  m = py(dir, ["mark", "P001-A.C", "done"]);
  assert.equal(m.code, 0, m.out);
  r = py(dir, ["update"]);
  assert.match(r.out, /^Jaanch: 1 random done pocket dobara test kiye: 0\/1 pass · wapas doing: P001-A\.C$/m);
  assert.match(r.out, /^P001-A\.C: re-check: check 3: `R1 P001-A\.C works` is not a passed test case$/m);
});

repoTest("R11 update writes six lines at the top of PROGRESS.md, the status line first, with the change since the last update", (dir) => {
  assert.equal(done(dir, "P001-A.A").code, 0);
  const status = first(py(dir, ["status"]).out);
  let r = py(dir, ["update", "--now", "P001-A.B:\n  map", "--next", "P001-A.C"]);
  assert.equal(r.code, 0, r.out);
  let md = read(dir, "PROGRESS.md");
  assert.deepEqual(top(md), [status, "Pichhle 3 ghante: yeh pehla update hai", "Abhi chal raha: P001-A.B: map", "Atka hua: kuch nahi",
    "Jaanch: 1 random done pocket dobara test kiye: 1/1 pass", "Agla: P001-A.C"]);
  assert.match(md, /^# PROGRESS\n[^]*^## 2026-12-08 14:00 IST$/m);
  // 3 hours 10 minutes later: a pocket added (the total grows), one more done, P001-A.A back to doing, the intro removed by hand
  assert.equal(py(dir, ["add", "P001-A.S4", "--title", "Move the old folders"]).code, 0);
  assert.equal(done(dir, "P001-A.B").code, 0);
  rmSync(join(dir, "evidence/P001-A.A/tests/node.xml"));
  commit(dir);
  put(dir, "PROGRESS.md", md.slice(md.indexOf("## ")));
  r = py(dir, ["update", "--blocked", "OA-02"], { PROGRESS_NOW: "2026-12-08T17:10:00+05:30" });
  assert.equal(r.code, 0, r.out);
  md = read(dir, "PROGRESS.md");
  assert.deepEqual(top(md), [line("6.66", 1, 15, "17:10"),
    "Pichhle 3 ghante 10 min (14:00 IST se): -0.48% (1 pocket): P001-A.B · wapas doing: P001-A.A · total badla: 14 → 15",
    "Abhi chal raha: kuch nahi", "Atka hua: OA-02", "Jaanch: 1 random done pocket dobara test kiye: 1/1 pass · wapas doing: P001-A.A", "Agla: tay nahi"]);
  assert.ok(md.startsWith("## 2026-12-08 17:10 IST\n"), "the newest entry is first");
  assert.equal(md.split("<!-- progress ").length, 2, "only the newest entry keeps its comment");
  assert.deepEqual(r.out.split("\n").slice(0, 6), top(md), "the six lines are printed first");
});

repoTest("R11 update refuses a damaged progress comment before writing anything", (dir) => {
  assert.equal(done(dir, "P001-A.A").code, 0);
  assert.equal(py(dir, ["update"]).code, 0);
  rmSync(join(dir, "evidence/P001-A.A/tests/node.xml"));
  commit(dir);
  const md = read(dir, "PROGRESS.md"), csv = ledger(dir);
  for (const damaged of [md.replace('"bp":714', '"bp":"x"'), md.replace(/"at":"[^"]*"/, '"at":"14:00 IST"'), md.replace('"total":14,', '"total":14,,'),
    md.replace(',"total":14', "")]) {
    put(dir, "PROGRESS.md", damaged);
    const r = py(dir, ["update"]);
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /PROGRESS\.md/);
    assert.equal(ledger(dir), csv, "P001-A.A fails check 2, but stays done");
    assert.equal(read(dir, "PROGRESS.md"), damaged);
  }
});

repoTest("R12 concurrent marks are all kept, a mark waits for the lock in git's common directory, and the ledger keeps its mode", async (dir) => {
  // a linked worktree shares the repository's lock: while another process holds it, mark waits, then reads the ledger afresh
  const wt = join(dir, "scratch/wt");
  git(dir, "worktree", "add", "-q", "--detach", wt, "HEAD");
  const holder = spawn("python3", ["-c", "import fcntl, sys, time\nf = open(sys.argv[1], 'a')\nfcntl.flock(f, fcntl.LOCK_EX)\nprint('locked', flush=True)\ntime.sleep(5)",
    join(dir, ".git/progress.lock")]);
  await new Promise((resolve) => holder.stdout.once("data", resolve));
  let released = 0;
  holder.on("exit", () => { released = Date.now(); });
  const marked = pyAsync(wt, ["mark", "P001-A.A", "doing"]);
  await new Promise((resolve) => setTimeout(resolve, 2000));
  assert.equal(read(wt, "plan/progress.csv"), LEDGER, "nothing is written while the lock is held");
  put(wt, "plan/progress.csv", LEDGER.replace("P001-A.C,Resource budget,todo,", "P001-A.C,Resource budget,blocked,"));
  const r = await marked;
  assert.equal(r.code, 0, r.out);
  assert.ok(released > 0 && released <= r.end, "mark finished after the lock was released");
  assert.match(row(wt, "P001-A.A"), /,doing,$/);
  assert.match(row(wt, "P001-A.C"), /,blocked,$/, "the lock holder's change, made while mark waited, is kept");
  chmodSync(join(dir, "plan/progress.csv"), 0o640);
  const ids = ["P001-A.A", "P001-A.B", "P001-A.C", "P002-A.1A", "P002-A.1B", "P002-A.2A"];
  const results = await Promise.all(ids.map((id) => pyAsync(dir, ["mark", id, "blocked"])));
  assert.deepEqual(results.map((r) => r.code), ids.map(() => 0), results.map((r) => r.out).join(""));
  for (const id of ids) assert.match(row(dir, id), /,blocked,$/);
  assert.equal(statSync(join(dir, "plan/progress.csv")).mode & 0o777, 0o640);
});

repoTest("R12 a mark made while update re-checks is kept, and a pocket that left done is left alone", async (dir) => {
  const started = join(dir, "scratch/rerun-started");
  mkdirSync(join(dir, "scratch"));
  let m = done(dir, "P001-A.A", { head: 'import { writeFileSync } from "node:fs";', body: `writeFileSync(${JSON.stringify(started)}, ""); await new Promise((r) => setTimeout(r, 4000));` });
  assert.equal(m.code, 0, m.out);
  m = done(dir, "P001-A.B");
  assert.equal(m.code, 0, m.out);
  rmSync(join(dir, "evidence/P001-A.B"), { recursive: true });
  commit(dir);
  rmSync(started);
  const update = pyAsync(dir, ["update"]);
  await waitFor(() => existsSync(started));
  const t0 = Date.now();
  const marks = await Promise.all([pyAsync(dir, ["mark", "P001-A.C", "blocked"]), pyAsync(dir, ["mark", "P001-A.B", "blocked"])]);
  const u = await update;
  assert.equal(u.code, 0, u.out);
  for (const mark of marks) {
    assert.equal(mark.code, 0, mark.out);
    assert.ok(mark.end - t0 < 3000, "a mark does not wait for the re-run, which takes 4 seconds");
  }
  assert.match(row(dir, "P001-A.C"), /,blocked,$/, "the mark made during the re-check is kept");
  assert.match(row(dir, "P001-A.B"), /,blocked,/, "P001-A.B fails check 2, but it left done during the re-check, so update leaves it alone");
  assert.match(row(dir, "P001-A.A"), /,done,/);
});
