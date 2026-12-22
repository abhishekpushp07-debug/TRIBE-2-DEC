// @ts-check
// P001-A.PROG version 4j: the percent from plan/progress.csv, with checks 1 to 4 read from Node's JUnit XML (D-165 to D-167, D-191).
// Every test builds a throwaway git repository with two small guide phases, so the checks run against real commits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { lstat, mkdtemp, readdir, readlink, rm, stat, symlink, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { promisify } from "node:util";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { deflateSync } from "node:zlib";

const SCRIPT = join(import.meta.dirname, "..", "progress.py");
const AT = "2026-12-08T14:00:00+05:30";
// Built, so that this file holds none of the markers that R7 and scripts/suite-check.mjs refuse in a test file.
const SKIP = "sk" + "ip", TODO = "to" + "do", ONLY = "on" + "ly", EXPECT_FAILURE = "expect" + "Failure";
// Built, so that this file holds no secret-looking text; the scanner flags it in a run's files and output.
const SECRET = "api" + "_key=" + "Q".repeat(20);
// Loads the script as a module and lowers its one timeout, TIMEOUT, before main() runs: no option exists only for tests.
const DRIVER = "import importlib.util, sys\nspec = importlib.util.spec_from_file_location('progress', sys.argv[1])\n"
  + "m = importlib.util.module_from_spec(spec)\nspec.loader.exec_module(m)\nm.TIMEOUT = int(sys.argv[2])\nsys.argv[1:] = sys.argv[3:]\nsys.exit(m.main())\n";

/** The caller's environment without git's, the test runner's and colour variables, so that no child reaches another repository. */
const baseEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GIT_|NODE_TEST_CONTEXT$|FORCE_COLOR$|NO_COLOR$)/.test(k)));
/** The script's arguments; with a timeout, through DRIVER. @param {string} dir @param {string[]} args @param {number} [timeout] */
const argv = (dir, args, timeout) => [...(timeout ? ["-c", DRIVER, SCRIPT, String(timeout)] : [SCRIPT]), "--root", dir, ...args];
/** @param {string} dir @param {string[]} args @param {Record<string, string>} [env] */
const py = (dir, args, env = {}) => {
  const r = spawnSync("python3", argv(dir, args), { encoding: "utf8", env: { ...baseEnv(), PROGRESS_NOW: AT, ...env } });
  return { code: r.status, out: r.stdout + r.stderr };
};
/** The script in the background, with its child to signal. @param {string} dir @param {string[]} args @param {{ env?: Record<string, string>, timeout?: number }} [o] */
const pyAsync = (dir, args, o = {}) => {
  const child = spawn("python3", argv(dir, args, o.timeout), { env: { ...baseEnv(), PROGRESS_NOW: AT, ...o.env } });
  let out = "";
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { out += d; });
  /** @type {Promise<{ code: number | null, out: string, end: number }>} */
  const ended = new Promise((resolve) => child.on("close", (code) => resolve({ code, out, end: Date.now() })));
  return Object.assign(ended, { child });
};
/** At most ms for a run; a run still going then gets SIGTERM, and late says so. @param {ReturnType<typeof pyAsync>} run @param {number} ms */
const within = async (run, ms) => {
  let late = false;
  const timer = setTimeout(() => { late = true; run.child.kill("SIGTERM"); }, ms);
  const r = await run;
  clearTimeout(timer);
  return { ...r, late };
};
/** @param {string} dir @param {...string} args */
const git = (dir, ...args) => {
  const r = spawnSync("git", ["-C", dir, "-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid", "-c", "commit.gpgsign=false", ...args],
    { encoding: "utf8", env: baseEnv() });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};
/** @param {string} dir @param {string} path @param {string | Buffer} text */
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
const waitFor = async (ok, tries = 1200) => { for (let i = 0; i < tries && !ok(); i++) await new Promise((r) => setTimeout(r, 50)); };
/** The number in a pid file, 0 when there is none. @param {string} file */
const pidOf = (file) => Number(existsSync(file) ? readFileSync(file, "utf8") : 0);
/** A sleep this test started, known by its pid and its unique duration, that still runs. @param {number} pid @param {string} nap */
const ours = (pid, nap) => { try { return readFileSync(`/proc/${pid}/cmdline`, "utf8") === `sleep\0${nap}\0`; } catch { return false; } };
/** Kills such a sleep by its pid, and only that one. @param {string} file @param {string} nap */
const reap = (file, nap) => { if (ours(pidOf(file), nap)) process.kill(pidOf(file), "SIGKILL"); };
/** A duration of about n seconds that no other run of this file uses. @param {number} n */
const napFor = (n) => `${n}.${process.pid}`;
/** A test file whose test starts `sleep nap`, writes its pid, and ends when the sleep does. @param {string} name @param {string} nap @param {string} file @param {string} [before] */
const sleeper = (name, nap, file, before = "") => 'import { test } from "node:test";\nimport { spawn } from "node:child_process";\nimport { writeFileSync } from "node:fs";\n'
  + `test(${JSON.stringify(name)}, () => new Promise((end) => { ${before} const s = spawn("sleep", [${JSON.stringify(nap)}], { stdio: "ignore" }); `
  + `writeFileSync(${JSON.stringify(file)}, String(s.pid)); s.on("exit", end); }));\n`;

const P001 = "# P001 · Fixture one\n\n## Pockets\n- **A.** **Read the facts** (Part 4):\n  - a sub-bullet is not a pocket\n"
  + "- **B.** **Map the template:**\n- **C.** Resource budget. More words.\n\n## Done means proven\n- **D.** not a pocket\n";
const P002 = "# P002 · Fixture two\n\n### C13 · Statements\n- **1A.** **Read and restate.**\n- **1B.** **Build or adopt.** Record it.\n\n"
  + "### C14 · Limits\n- **2A.** **Speed and lightness.** Full suite.\n\n## Done means proven\nNothing.\n";
const PROVE = ["Benchmark run", "Design gate", "Independent review", "Device regression"];
/** @param {string} phase @param {string[]} pockets */
const rows = (phase, pockets) => [...pockets, ...PROVE.map((t, i) => `${phase}-B.${i + 1},${t}`)].map((r) => `${r},todo,`);
// P001-A.C comes before P001-A.B: the ledger keeps the order it is read in.
const LEDGER = ["id,title,status,commit", ...rows("P001", ["P001-A.A,Read the facts", "P001-A.C,Resource budget", "P001-A.B,Map the template"]),
  ...rows("P002", ["P002-A.1A,C13: Read and restate", "P002-A.1B,C13: Build or adopt", "P002-A.2A,C14: Speed and lightness"])].join("\n") + "\n";

/** The fixture: two guide phases, the ledger and .gitignore, committed in a new repository. @param {string} dir @param {...string} init */
const seed = (dir, ...init) => {
  put(dir, "memory/product/TRIBE-BUILD-GUIDE/phases/P001.md", P001);
  put(dir, "memory/product/TRIBE-BUILD-GUIDE/phases/P002.md", P002);
  put(dir, "plan/progress.csv", LEDGER);
  put(dir, ".gitignore", "node_modules/\nscratch/\n");
  git(dir, "init", "-q", "-b", "main", ...init);
  commit(dir);
};

/**
 * A test in a fresh fixture repository, removed afterwards whatever happens.
 * @param {string} name @param {(dir: string) => void | Promise<void>} body @param {string} [prefix] the start of its folder's name
 */
const repoTest = (name, body, prefix = "progress-") => test(name, async () => {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  try {
    seed(dir);
    await body(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** The usual command: the spec reporter for people, the JUnit XML into the pocket's folder. @param {string} id @param {string} [file] */
const cmd = (id, file = `scripts/test/${id}.test.mjs`) =>
  `node --test --test-reporter=spec --test-reporter-destination=stdout --test-reporter=junit --test-reporter-destination=evidence/${id}/tests/node.xml ${file}`;
/**
 * A code pocket: its spec (a list of files, the list of its tests, then a section whose list is not tests) and its test file, committed;
 * then a recorded run, committed. record runs only committed code. env reaches record (TMPDIR places the run's worktree).
 * @param {string} dir @param {string} id @param {{ names?: string[], listed?: string[], head?: string, body?: string, command?: string, env?: Record<string, string> }} [o]
 */
const pocket = (dir, id, o = {}) => {
  const names = o.names ?? [`R1 ${id} works`];
  put(dir, `specs/${id}/spec.md`, `# ${id}\n\n## Files\n\n- \`scripts/test/${id}.test.mjs\`\n\n## Tests\n\n${(o.listed ?? names).map((n) => `- \`${n}\``).join("\n")}\n`
    + "\n## How success is measured\n\n- `R9 a measure, not a test`\n");
  put(dir, `scripts/test/${id}.test.mjs`, `import { test } from "node:test";\nimport assert from "node:assert/strict";\n${o.head ?? ""}\n`
    + names.map((n) => `test(${JSON.stringify(n)}, async (t) => { ${o.body ?? "assert.ok(true);"} });\n`).join(""));
  commit(dir);
  const rec = py(dir, ["record", id, "--", o.command ?? cmd(id)], o.env);
  return { rec, sha: commit(dir) };
};
/** The bytes of object id of kind. @param {string} dir @param {string} kind @param {string} id */
const catFile = (dir, kind, id) => spawnSync("git", ["-C", dir, "cat-file", kind, id], { env: baseEnv() }).stdout;
/**
 * Writes body into the loose object file of id, under the same id, as a stray or hostile write could; git reads it without checking.
 * @param {string} dir @param {string} kind @param {string} id @param {Buffer} body
 */
const rewrite = (dir, kind, id, body) => {
  const file = join(dir, ".git/objects", id.slice(0, 2), id.slice(2));
  rmSync(file);
  writeFileSync(file, deflateSync(Buffer.concat([Buffer.from(`${kind} ${body.length}\0`), body])));
};
/**
 * Names other as the second parent of commit in a commit-graph file, and writes its checksum again: git then reads that parent
 * from the graph, not from the commit. @param {string} file @param {string} commit @param {string} other
 */
const addParent = (file, commit, other) => {
  const b = readFileSync(file), size = b[5] === 1 ? 20 : 32, chunks = b[6] ?? 0;
  /** where a chunk starts @param {string} id */
  const at = (id) => Number(b.readBigUInt64BE(12 + 12 * [...Array(chunks).keys()].findIndex((i) => b.toString("latin1", 8 + 12 * i, 12 + 12 * i) === id)));
  const ids = [...Array(b.readUInt32BE(at("OIDF") + 1020)).keys()].map((i) => b.toString("hex", at("OIDL") + size * i, at("OIDL") + size * (i + 1)));
  b.writeUInt32BE(ids.indexOf(other), at("CDAT") + (size + 16) * ids.indexOf(commit) + size + 4);
  createHash(size === 20 ? "sha1" : "sha256").update(b.subarray(0, b.length - size)).digest().copy(b, b.length - size);
  chmodSync(file, 0o644);
  writeFileSync(file, b);
};
/** @param {string} dir @param {string} id @param {Parameters<typeof pocket>[2]} [o] */
const done = (dir, id, o) => { pocket(dir, id, o); return py(dir, ["mark", id, "done"]); };
/**
 * A test body that writes `started` and then waits until `release` exists, so that marks can be made while update re-checks its
 * pocket; `release` exists until the re-check is to wait. @param {string} dir
 */
const holding = (dir) => {
  const started = join(dir, "scratch/rerun-started"), release = join(dir, "scratch/release");
  put(dir, "scratch/release", "");
  const hold = { head: 'import { existsSync, writeFileSync } from "node:fs";',
    body: `writeFileSync(${JSON.stringify(started)}, ""); for (let i = 0; i < 1200 && !existsSync(${JSON.stringify(release)}); i++) await new Promise((r) => setTimeout(r, 50));` };
  return { started, release, hold };
};

repoTest("R1 the ledger is id,title,status,commit and a pocket's spec and evidence are found from its id", (dir) => {
  let r = py(dir, ["status"]);
  assert.equal(r.code, 0, r.out);
  assert.equal(first(r.out), line("0.00", 0, 14));
  const { sha } = pocket(dir, "P001-A.A");
  r = py(dir, ["mark", "P001-A.A", "done"]);
  assert.equal(r.code, 0, r.out);
  assert.equal(row(dir, "P001-A.A"), `P001-A.A,Read the facts,done,${sha}`);
  assert.equal(first(py(dir, ["status"]).out), line("7.14", 1, 14));
  const csv = ledger(dir);
  for (const header of ["id,phase,title,status,commit,evidence", "id,name,status,commit"]) {
    put(dir, "plan/progress.csv", csv.replace("id,title,status,commit", header));
    r = py(dir, ["status"]);
    assert.equal(r.code, 2, `${header}: ${r.out}`);
    assert.match(r.out, /id,title,status,commit/);
  }
});

repoTest("R2 a ledger that drops a guide or prove pocket, repeats or bends an id, or holds an unknown status or phase is refused, and add grows it", (dir) => {
  const csv = ledger(dir);
  for (const { text, why } of [{ text: csv + '"P001-A.Z\n",A bent id,todo,\n', why: /bad 'P001-A\.Z\\n'/ },
    { text: csv.replace(/^P002-A\.1B,.*\n/m, ""), why: /missing 'P002-A\.1B'/ }, { text: csv.replace(/^P001-B\.2,.*\n/m, ""), why: /missing 'P001-B\.2'/ },
    { text: csv + "P001-A.A,Read the facts again,todo,\n", why: /repeated 'P001-A\.A'/ },
    { text: csv.replace("Resource budget,todo", "Resource budget,finished"), why: /bad 'P001-A\.C'/ },
    { text: csv + "P009-A.X,No such phase,todo,\n", why: /bad 'P009-A\.X'/ }]) {
    put(dir, "plan/progress.csv", text);
    const r = py(dir, ["status"]);
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, why);
  }
  put(dir, "plan/progress.csv", csv);
  const r = py(dir, ["add", "P001-A.S4", "--title", "Move the   old\nfolders"]);
  assert.equal(r.code, 0, r.out);
  assert.equal(ledger(dir), csv + "P001-A.S4,Move the old folders,todo,\n", "rows keep the order they were read in; add appends");
  assert.equal(first(py(dir, ["status"]).out), line("0.00", 0, 15));
  for (const id of ["P001-A.S4", "P009-A.X", "P001-A.Z\n", "P001-a.q"]) assert.equal(py(dir, ["add", id, "--title", "x"]).code, 2, JSON.stringify(id));
  assert.equal(ledger(dir).trim().split("\n").length, 16);
  const grown = ledger(dir);
  put(dir, "plan/progress.csv", grown + "P001-A.Y,A row,with,five,fields\n");
  const five = py(dir, ["status"]);
  assert.deepEqual([five.code, five.out.match(/id,title,status,commit: (row \d+)$/m)?.[1], readdirSync(join(dir, "plan"))], [2, "row 17", ["progress.csv"]],
    "a row with five fields is refused by its row number, and a refused add leaves no temporary file");
  put(dir, "plan/progress.csv", grown + "P001-A.Y,A row,todo\n");
  const three = py(dir, ["status"]);
  assert.deepEqual([three.code, three.out.match(/id,title,status,commit: (row \d+)$/m)?.[1]], [2, "row 17"], `a row with three fields too: ${three.out}`);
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
  assert.match(j.failing["P001-A.C"][0], /^check 1: '' is not the full hash of a commit in HEAD's history that changed specs\/P001-A\.C\/ or evidence\/P001-A\.C\/$/);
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
  // run: a prove pocket, a guide pocket titled Speed and lightness (renamed in the ledger), and pockets added as Evidence and close
  // (after a feature code) and as Converge need their output linked
  assert.equal(py(dir, ["add", "P002-A.S5", "--title", "C14: Evidence and close"]).code, 0);
  assert.equal(py(dir, ["add", "P002-A.S6", "--title", "Converge"]).code, 0);
  put(dir, "plan/progress.csv", ledger(dir).replace("P002-A.2A,C14: Speed and lightness", "P002-A.2A,C14: Notes"));
  // a prove pocket whose committed spec names a test is still a run pocket: the run kind comes before the spec's tests
  put(dir, "specs/P001-B.1/spec.md", "# P001-B.1\n\n## Tests\n\n- `R1 a benchmark is not a test`\n");
  for (const { id, sheet } of [{ id: "P001-B.1", sheet: "gates/P001-B.md" }, { id: "P002-A.2A", sheet: "reports/P002-A.md" },
    { id: "P002-A.S5", sheet: "gates/P002-A.md" }, { id: "P002-A.S6", sheet: "reports/P002-A.md" }]) {
    put(dir, `evidence/${id}/output.txt`, "raw output\n");
    commit(dir);
    r = py(dir, ["mark", id, "done"]);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /must be committed and named in reports\/P00\d-[AB]\.md or gates\/P00\d-[AB]\.md/);
    put(dir, sheet, `${read(dir, sheet)}- ${id}: evidence/${id}/output.txt\n`);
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
  assert.equal(first(py(dir, ["status"]).out), line("37.50", 6, 16));
  rmSync(join(dir, "evidence/P001-B.1"), { recursive: true });
  commit(dir);
  assert.match(py(dir, ["status"]).out, /^P001-B\.1: check 2: evidence\/P001-B\.1\/ must be committed/m, "the linked output is gone at HEAD");
  r = py(dir, ["update"]);
  assert.match(r.out, /^Jaanch: 0 random done pockets dobara test kiye: 0\/0 pass · wapas doing: P001-B\.1$/m, "only code pockets are re-run");
  // P001-A.C comes before P001-A.B in the ledger: line 5 lists the rows moved back in that order, not sorted
  put(dir, "plan/progress.csv", ledger(dir).replace(/^P001-A\.C,Converge,done,\w+$/m, "P001-A.C,Converge,done,main")
    .replace("P001-A.B,Map the template,todo,", "P001-A.B,Map the template,done,main"));
  r = py(dir, ["update"]);
  assert.match(r.out, /^Jaanch: 0 random done pockets dobara test kiye: 0\/0 pass · wapas doing: P001-A\.C, P001-A\.B$/m, r.out);
});

repoTest("R4 a pocket whose committed spec names a test is a code pocket, even when its code and its spec were committed apart", (dir) => {
  put(dir, "scripts/budget.mjs", "export const budget = () => 1;\n");
  put(dir, "scripts/test/budget.test.mjs", 'import { test } from "node:test";\nimport assert from "node:assert/strict";\n'
    + 'test("R1 the budget is computed", () => { assert.equal(1, 2); });\n');
  commit(dir);
  put(dir, "specs/P001-A.C/spec.md", "# P001-A.C\n\n## Tests\n\n- `R1 the budget is computed`\n");
  const spec = commit(dir);
  let r = py(dir, ["mark", "P001-A.C", "done"]);
  assert.equal(r.code, 1, r.out);
  assert.match(r.out, /^P001-A\.C: check 1: '' is not the full hash of a commit in HEAD's history that changed evidence\/P001-A\.C\/tests\/$/m);
  assert.equal(first(py(dir, ["status"]).out), line("0.00", 0, 14));
  // the spec edited in the working tree, not committed, to name no test: mark and status still read the committed spec
  put(dir, "specs/P001-A.C/spec.md", "# P001-A.C\n\n## Tests\n\nNone.\n");
  r = py(dir, ["mark", "P001-A.C", "done"]);
  assert.equal(r.code, 1, `mark reads the committed spec: ${r.out}`);
  put(dir, "plan/progress.csv", ledger(dir).replace("P001-A.C,Resource budget,todo,", `P001-A.C,Resource budget,done,${spec}`));
  assert.equal(first(py(dir, ["status"]).out), line("0.00", 0, 14), "status reads the committed spec");
  git(dir, "checkout", "-q", "--", "specs/P001-A.C/spec.md", "plan/progress.csv");
  // a spec whose Tests section names no test, as a document pocket's spec says None, stays a document
  put(dir, "specs/P001-A.B/spec.md", "# P001-A.B\n\n## Tests\n\nNone.\n");
  commit(dir);
  r = py(dir, ["mark", "P001-A.B", "done"]);
  assert.equal(r.code, 0, r.out);
});

repoTest("R4 the kind reads every file name verbatim: a code file with a non-ASCII name, or a commit of the spec and scripts/, makes a code pocket", (dir) => {
  put(dir, "evidence/P001-A.B/notes.txt", "notes\n");
  put(dir, 'scripts/bérénice "q".mjs', "export {};\n");
  put(dir, '"quoted"\nand two lines.md', "notes\n");
  commit(dir);
  put(dir, "specs/P002-A.1A/notes.md", "notes\n");
  put(dir, "scripts/tool.mjs", "export {};\n");
  commit(dir);
  const got = ["P001-A.B", "P002-A.1A"].map((id) => { const r = py(dir, ["mark", id, "done"]); return [r.code, r.out.includes(`changed evidence/${id}/tests/\n`)]; });
  assert.deepEqual(got, [[1, true], [1, true]], "both are code pockets, refused without their tests");
});

repoTest("R4 local config cannot change what the history lists: log.showRoot, log.showSignature, diff.renames, diff.ignoreSubmodules", (dir) => {
  // a new root commit holds P001-A.C's document (log.showRoot); P001-A.B's document came in by a rename from scripts/, so that commit
  // changed scripts/ too and P001-A.B is a code pocket (diff.renames); P002-A.1A's document came with a gitlink under scripts/, so it
  // is a code pocket too (diff.ignoreSubmodules); P001-A.A's document is in the newest commit, which carries a signature (log.showSignature)
  git(dir, "checkout", "-q", "--orphan", "solo");
  put(dir, "specs/P001-A.C/budget.md", "# Budget\n");
  commit(dir);
  put(dir, "scripts/template.md", "# Template\n\nmapped\n");
  commit(dir);
  mkdirSync(join(dir, "evidence/P001-A.B"), { recursive: true });
  git(dir, "mv", "scripts/template.md", "evidence/P001-A.B/template.md");
  commit(dir);
  put(dir, "specs/P002-A.1A/notes.md", "notes\n");
  git(dir, "add", "specs");
  git(dir, "update-index", "--add", "--cacheinfo", `160000,${git(dir, "rev-parse", "HEAD")},scripts/vendor`);
  git(dir, "commit", "-q", "-m", "a gitlink");
  git(dir, "rm", "-q", "--cached", "scripts/vendor");
  git(dir, "commit", "-q", "-m", "no gitlink");
  put(dir, "evidence/P001-A.A/facts.md", "# Facts\n");
  const text = catFile(dir, "commit", commit(dir)).toString("latin1");
  const sig = "gpgsig -----BEGIN PGP SIGNATURE-----\n \n iQEzBAABCAAdFiEE\n -----END PGP SIGNATURE-----\n";
  const signed = spawnSync("git", ["-C", dir, "hash-object", "-t", "commit", "-w", "--stdin"], { input: text.replace(/\n\n/, `\n${sig}\n`), encoding: "utf8", env: baseEnv() }).stdout.trim();
  git(dir, "update-ref", "refs/heads/solo", signed);
  const ran = join(dir, "scratch/gpg-ran");
  put(dir, "scratch/gpg", `#!/bin/sh\necho ran >> '${ran}'\necho "a line a signature check printed" >&2\nexit 1\n`);
  chmodSync(join(dir, "scratch/gpg"), 0o755);
  /** each pocket's mark and the rest of its row afterwards, with these settings in .git/config; then the settings and the ledger
   * restored @param {Record<string, string>} config */
  const marks = (config) => {
    for (const [k, v] of Object.entries(config)) git(dir, "config", k, v);
    const got = ["P001-A.C", "P001-A.B", "P002-A.1A", "P001-A.A"].map((id) => [py(dir, ["mark", id, "done"]).code, row(dir, id).slice(id.length)]);
    for (const k of Object.keys(config)) git(dir, "config", "--unset", k);
    git(dir, "checkout", "--", "plan/progress.csv");
    return got;
  };
  const plain = marks({}), got = { showRoot: marks({ "log.showRoot": "false" }), renames: marks({ "diff.renames": "true" }),
    noRenames: marks({ "diff.renames": "false" }), submodules: marks({ "diff.ignoreSubmodules": "all" }),
    signature: marks({ "log.showSignature": "true", "gpg.program": join(dir, "scratch/gpg") }) };
  assert.deepEqual({ plain: plain.map(([code]) => code), ...got }, { plain: [0, 1, 1, 0], showRoot: plain, renames: plain, noRenames: plain,
    submodules: plain, signature: plain },
    "the two document pockets are done and the two code pockets refused without their tests, whatever the config says");
  assert.equal(existsSync(ran), false, "no signature check ran a program");
});

repoTest("R4 a path named like a revision changes no verdict: a committed file named HEAD, a stray one, a stray file named by HEAD's commit id", (dir) => {
  const id = "P001-A.A";
  assert.equal(done(dir, id).code, 0);
  commit(dir);
  /** record, status, mark and update, each with HEAD's verdict expected; the checkout restored after each */
  const runs = () => {
    const r = py(dir, ["record", id, "--", cmd(id)]);
    git(dir, "checkout", "--", "evidence");
    const s = py(dir, ["status"]), m = py(dir, ["mark", id, "done"]), u = py(dir, ["update"]);
    git(dir, "checkout", "--", "plan/progress.csv");
    rmSync(join(dir, "PROGRESS.md"), { force: true });
    return [r.code, s.code, first(s.out), m.code, u.code, first(u.out)];
  };
  // a file named HEAD at the top, committed, so the worktree of HEAD holds it too
  put(dir, "HEAD", "a file that happens to be called HEAD\n");
  commit(dir);
  const committed = runs();
  git(dir, "rm", "-q", "HEAD");
  commit(dir);
  // an ignored file named HEAD in the main checkout (git show > HEAD), then one named by HEAD's commit id
  put(dir, ".git/info/exclude", "/HEAD\n");
  put(dir, "HEAD", "git show > HEAD, by mistake\n");
  const stray = runs();
  rmSync(join(dir, "HEAD"));
  const head = git(dir, "rev-parse", "HEAD");
  put(dir, ".git/info/exclude", `/${head}\n`);
  put(dir, head, "git show > <id>, by mistake\n");
  const named = runs();
  const verdict = [0, 0, line("7.14", 1, 14), 0, 0, line("7.14", 1, 14)];
  assert.deepEqual({ committed, stray, named }, { committed: verdict, stray: verdict, named: verdict },
    "record, status, mark and update give HEAD's verdict: `--` ends every rev-list's and log's revisions");
});

repoTest("R4 the kind reads guide titles from HEAD's tree: an uncommitted edit of the guide changes no kind", (dir) => {
  const id = "P001-A.B", guidePath = "memory/product/TRIBE-BUILD-GUIDE/phases/P001.md";
  // a code pocket by its committed spec, which names a test that has no recorded run; its evidence/ folder is committed and named in
  // the phase report, so as a run pocket (Converge) it would be done
  put(dir, `specs/${id}/spec.md`, `# ${id}\n\n## Tests\n\n- \`R1 ${id} works\`\n`);
  commit(dir);
  put(dir, `evidence/${id}/notes.md`, "notes\n");
  put(dir, "reports/P001-A.md", `# P001\n\n- evidence/${id}/\n`);
  const notes = commit(dir);
  // the guide renamed in the main checkout only; the row marked done by hand, with the commit a run pocket would need
  put(dir, guidePath, read(dir, guidePath).replace("**Map the template:**", "**Converge.**"));
  const m = py(dir, ["mark", id, "done"]);
  put(dir, "plan/progress.csv", ledger(dir).replace(/^P001-A\.B,.*$/m, `${id},Map the template,done,${notes}`));
  const s = py(dir, ["status"]);
  // committed, the new title makes a run pocket
  git(dir, "checkout", "--", "plan/progress.csv");
  commit(dir);
  const c = py(dir, ["mark", id, "done"]);
  assert.deepEqual({ mark: [m.code, first(m.out)], status: [s.code, first(s.out)], committed: c.code },
    { mark: [1, `${id}: check 1: '' is not the full hash of a commit in HEAD's history that changed evidence/${id}/tests/`],
      status: [1, line("0.00", 0, 14)], committed: 0 },
    "the kind comes from HEAD's guide: uncommitted, the rename leaves a code pocket; committed, it makes a run pocket");
});

repoTest("R4 a file name that is not UTF-8 is read and written back as its bytes: record, status, mark and update give HEAD's verdict", (dir) => {
  const name = Buffer.concat([Buffer.from("evidence/P001-A.B/"), Buffer.from([0x72, 0xe9, 0x73, 0x75, 0x6d, 0xe9, 0x2e, 0x6d, 0x64])]);  // Latin-1
  assert.equal(done(dir, "P001-A.A").code, 0);
  commit(dir);
  mkdirSync(join(dir, "evidence/P001-A.B"), { recursive: true });
  writeFileSync(Buffer.concat([Buffer.from(dir + "/"), name]), "notes\n");
  put(dir, "specs/P001-A.C/spec.md", "# Budget\n");
  commit(dir);
  const r = py(dir, ["record", "P001-A.A", "--", cmd("P001-A.A")]);
  git(dir, "checkout", "--", "evidence");
  const s = py(dir, ["status"]), m = py(dir, ["mark", "P001-A.C", "done"]), u = py(dir, ["update"]);
  /** status's refusal while .git/info/attributes holds attrs, and whether it names the file in its own bytes @param {string} attrs */
  const refusal = (attrs) => {
    put(dir, ".git/info/attributes", attrs);
    const run = spawnSync("python3", argv(dir, ["status"]), { env: { ...baseEnv(), PROGRESS_NOW: AT } });
    return [run.status, run.stderr.includes(name)];
  };
  assert.deepEqual({ record: r.code, status: [s.code, first(s.out)], mark: m.code, update: [u.code, first(u.out)],
    entry: top(read(dir, "PROGRESS.md"))[0], filter: refusal("evidence/P001-A.B/* filter=hidden\n"), eol: refusal("evidence/P001-A.B/* text eol=crlf\n") },
  { record: 0, status: [0, line("7.14", 1, 14)], mark: 0, update: [0, line("14.28", 2, 14)], entry: line("14.28", 2, 14), filter: [2, true], eol: [2, true] },
  "the name is read verbatim, and a refusal that names it writes its bytes");
});

test("R4 a repository path that is not UTF-8 is read as its bytes: mark and status in the main checkout and in a linked worktree", () => {
  const base = mkdtempSync(join(tmpdir(), "progress-")), plain = join(base, "repo"), linked = join(base, "linked");
  try {
    seed(plain);
    assert.equal(done(plain, "P001-A.A").code, 0);
    put(plain, "specs/P001-A.C/spec.md", "# Budget\n");
    commit(plain);
    // the main checkout's own path now ends in byte 0xE9 (Latin-1), which the shell passes as bytes (caf*); a linked worktree's git
    // names git's common directory by that path, where mark takes its lock
    renameSync(plain, Buffer.concat([Buffer.from(join(base, "caf")), Buffer.from([0xe9])]));
    /** @param {string} script @param {...string} args */
    const sh = (script, ...args) => spawnSync("sh", ["-c", script, "sh", base, ...args], { encoding: "utf8", env: { ...baseEnv(), PROGRESS_NOW: AT } });
    assert.equal(sh('cd "$1"/caf* && exec git worktree add --quiet "$1/linked"').status, 0);
    /** the script with --root the main checkout, as bytes @param {...string} args */
    const inMain = (...args) => { const r = sh('b=$1 s=$2; shift 2; exec python3 "$s" --root "$b"/caf* "$@"', SCRIPT, ...args); return { code: r.status, out: r.stdout + r.stderr }; };
    const marks = [inMain("mark", "P001-A.C", "done"), py(linked, ["mark", "P001-A.C", "done"])].map((r) => [r.code, r.out.trim()]);
    const status = [inMain("status"), py(linked, ["status"])].map((r) => [r.code, first(r.out)]);
    assert.deepEqual({ marks, status, ledger: row(linked, "P001-A.C").split(",")[2] },
      { marks: [[0, "P001-A.C: done"], [0, "P001-A.C: done"]], status: [[0, line("14.28", 2, 14)], [0, line("14.28", 2, 14)]], ledger: "done" },
      "git's common directory is found as its bytes, from the main checkout and from a linked worktree");
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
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

repoTest("R5 check 1: a graft, in .git/info/grafts or GIT_GRAFT_FILE, or a commit-graph adds no commit to HEAD's history", (dir) => {
  // P001-A.C's document is only on a side branch that was never merged; main moves on
  const id = "P001-A.C";
  git(dir, "checkout", "-q", "-b", "side");
  put(dir, `specs/${id}/spec.md`, "# Budget\n\nonly on the side branch\n");
  const side = commit(dir);
  git(dir, "checkout", "-q", "main");
  put(dir, "notes.md", "main moves on\n");
  const head = commit(dir);
  const graft = `${head} ${git(dir, "rev-parse", "HEAD~1")} ${side}\n`, graph = join(dir, ".git/objects/info/commit-graph");
  put(dir, "scratch/grafts", graft);
  /** mark and status while set's state holds, whether git itself then sees the side commit in HEAD's history, and the state and the
   * ledger restored @param {() => void} set @param {() => void} unset @param {Record<string, string>} [env] */
  const outcome = (set, unset, env = {}) => {
    set();
    const got = [py(dir, ["mark", id, "done"], env).code, first(py(dir, ["status"], env).out)];
    const seen = spawnSync("git", ["-C", dir, "rev-list", "HEAD"], { encoding: "utf8", env: { ...baseEnv(), ...env } }).stdout.includes(side);
    unset();
    git(dir, "checkout", "--", "plan/progress.csv");
    return [...got, seen];
  };
  const grafts = outcome(() => put(dir, ".git/info/grafts", graft), () => rmSync(join(dir, ".git/info/grafts")));
  const graftFile = outcome(() => {}, () => {}, { GIT_GRAFT_FILE: join(dir, "scratch/grafts") });
  const commitGraph = outcome(() => { git(dir, "commit-graph", "write", "--reachable"); addParent(graph, head, side); }, () => rmSync(graph));
  const none = [1, line("0.00", 0, 14), true];
  assert.deepEqual({ grafts, graftFile, commitGraph }, { grafts: none, graftFile: none, commitGraph: none },
    "git sees the side commit in HEAD's history each time, but mark refuses the pocket and status counts nothing");
});

repoTest("R5 and R10 an object whose bytes do not hash to its id is refused: a rewritten tree of HEAD, a rewritten commit of its history", (dir) => {
  const id = "P001-A.A", f = `scripts/test/${id}.test.mjs`;
  const { rec } = pocket(dir, id, { body: "assert.equal(1, 2);" });
  assert.equal(rec.code, 1, rec.out);
  // the loose tree of scripts/test rewritten under its own id to name a passing copy of HEAD's failing test; git status stays clean
  put(dir, "scratch/green.mjs", read(dir, f).replace("assert.equal(1, 2);", "assert.equal(1, 1);"));
  const green = git(dir, "hash-object", "-w", join(dir, "scratch/green.mjs")), red = git(dir, "rev-parse", `HEAD:${f}`);
  const tree = git(dir, "rev-parse", "HEAD:scripts/test"), body = catFile(dir, "tree", tree);
  rewrite(dir, "tree", tree, Buffer.from(body.toString("latin1").replace(Buffer.from(red, "hex").toString("latin1"), Buffer.from(green, "hex").toString("latin1")), "latin1"));
  const clean = git(dir, "status", "--porcelain");
  const r = py(dir, ["record", id, "--", cmd(id)]), s = py(dir, ["status"]);
  rewrite(dir, "tree", tree, body);
  git(dir, "checkout", "--", "evidence");
  // a doc pocket whose document is only on a side branch; the loose commit before HEAD rewritten under its own id to add that commit
  // as a second parent
  git(dir, "checkout", "-q", "-b", "side");
  put(dir, "specs/P001-A.C/spec.md", "# Budget\n\nonly on the side branch\n");
  const side = commit(dir);
  git(dir, "checkout", "-q", "main");
  put(dir, "notes.md", "one\n");
  const before = commit(dir);
  put(dir, "notes.md", "two\n");
  commit(dir);
  const original = catFile(dir, "commit", before);
  rewrite(dir, "commit", before, Buffer.from(original.toString("latin1").replace(/^(parent \w+\n)/m, `$1parent ${side}\n`), "latin1"));
  const seen = git(dir, "rev-list", "HEAD").includes(side);
  const m = py(dir, ["mark", "P001-A.C", "done"]), u = py(dir, ["update"]);
  /** exit code and whether the refusal names the object @param {{ code: number | null, out: string }} run @param {string} what */
  const named = (run, what) => [run.code, run.out.includes(`an object of HEAD's history does not hash to its id: ${what}`)];
  assert.deepEqual({ clean, tree: [named(r, `${tree} (tree)`), named(s, `${tree} (tree)`)], seen, commit: [named(m, `${before} (commit)`), named(u, `${before} (commit)`)],
    row: row(dir, "P001-A.C") }, { clean: "", tree: [[2, true], [2, true]], seen: true, commit: [[2, true], [2, true]], row: "P001-A.C,Resource budget,todo," },
  "record, status, mark and update each refuse, naming the object, and nothing is written");
  rewrite(dir, "commit", before, original);
  assert.equal(py(dir, ["record", id, "--", cmd(id)]).code, 1, "restored, record runs HEAD's failing test");
});

repoTest("R5 HEAD is resolved once per command: a HEAD that moves to another branch after that changes no verdict", (dir) => {
  const id = "P001-A.A", f = `scripts/test/${id}.test.mjs`;
  const { sha } = pocket(dir, id);
  // B: from the commit before the run, with the test failing and no run recorded; alone it counts nothing
  git(dir, "switch", "-q", "-c", "B", "HEAD~1");
  put(dir, f, read(dir, f).replace("assert.ok(true);", "assert.ok(false);"));
  commit(dir);
  git(dir, "switch", "-q", "main");
  assert.equal(py(dir, ["mark", id, "done"]).code, 0);
  commit(dir);
  // a git on PATH that, after the first call that names HEAD, moves HEAD to B, as a git switch in the main checkout could
  const real = spawnSync("sh", ["-c", "command -v git"], { encoding: "utf8", env: baseEnv() }).stdout.trim(), moved = join(dir, "scratch/moved");
  put(dir, "scratch/bin/git", `#!/bin/sh\n'${real}' "$@"\ns=$?\nfor a; do case $a in HEAD*) [ -e '${moved}' ] || { : > '${moved}'; `
    + `'${real}' -C '${dir}' symbolic-ref HEAD refs/heads/B; } ;; esac; done\nexit $s\n`);
  chmodSync(join(dir, "scratch/bin/git"), 0o755);
  /** one command under that git, whether HEAD moved, and HEAD put back on main @param {string[]} args */
  const once = (args) => {
    const r = py(dir, args, { PATH: `${join(dir, "scratch/bin")}:${process.env.PATH}` });
    git(dir, "symbolic-ref", "HEAD", "refs/heads/main");
    const flipped = existsSync(moved);
    rmSync(moved, { force: true });
    return { code: r.code, out: r.out, flipped };
  };
  const r = once(["record", id, "--", cmd(id)]);
  git(dir, "checkout", "--", "evidence");
  const s = once(["status"]), m = once(["mark", id, "done"]), mRow = row(dir, id), u = once(["update"]);
  assert.deepEqual({ record: [r.code, r.flipped], status: [s.code, first(s.out), s.flipped], mark: [m.code, mRow, m.flipped],
    update: [u.code, first(u.out), u.out.split("\n")[4], u.flipped] }, { record: [0, true], status: [0, line("7.14", 1, 14), true],
    mark: [0, `${id},Read the facts,done,${sha}`, true],
    update: [0, line("7.14", 1, 14), "Jaanch: 1 random done pocket dobara test kiye: 1/1 pass", true] },
  "HEAD moved during each command, and each gives main's verdict: the history, the worktree and the re-check all read one commit");
});

repoTest("R5 the history refuses a commit of a merged side branch rewritten under its own id", (dir) => {
  git(dir, "switch", "-q", "-c", "side");
  put(dir, "notes.md", "side\n");
  const side = commit(dir);
  git(dir, "switch", "-q", "main");
  put(dir, "specs/P001-A.C/spec.md", "# Budget\n");
  commit(dir);
  git(dir, "merge", "-q", "--no-ff", "-m", "merge side", "side");
  assert.equal(first(py(dir, ["status"]).out), line("0.00", 0, 14));
  const body = catFile(dir, "commit", side);
  rewrite(dir, "commit", side, Buffer.from(body.toString("latin1").replace("\nfixture\n", "\nrewritten\n"), "latin1"));
  const s = py(dir, ["status"]), m = py(dir, ["mark", "P001-A.C", "done"]);
  assert.deepEqual([s.code, s.out.includes(`does not hash to its id: ${side} (commit)`), m.code, row(dir, "P001-A.C")],
    [2, true, 2, "P001-A.C,Resource budget,todo,"], "status and mark refuse, naming the side branch's commit, and nothing is written");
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
  // a command with two XML files: the second one is judged too
  const two = (/** @type {string} */ id) => `node --test --test-reporter=junit --test-reporter-destination=evidence/${id}/tests/a.xml `
    + `--test-reporter=junit --test-reporter-destination=evidence/${id}/tests/b.xml scripts/test/${id}.test.mjs`;
  assert.equal(done(dir, "P001-A.B", { command: two("P001-A.B") }).code, 0);
  put(dir, "evidence/P001-A.B/tests/b.xml", one('<failure type="testCodeFailure">AssertionError [ERR_ASSERTION]: 1 !== 2</failure>').replace("P001-A.A", "P001-A.B"));
  commit(dir);
  assert.match(py(dir, ["status"]).out, /^P001-A\.B: check 2: evidence\/P001-A\.B\/tests\/b\.xml failed on an assertion: `R1 P001-A\.B works`$/m);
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
  // every list item of the Tests section counts, whatever its bullet; a test that has subtests is not a test case
  pocket(dir, "P001-A.B", { names: ["R1 parent"], body: 'await t.test("R1 child", () => {});' });
  const spec = "specs/P001-A.B/spec.md";
  put(dir, spec, read(dir, spec).replace("\n\n## How success", "\n* `R2 nobody wrote this`\n3. and `R3 nor this` or `R4 nor that`\n\n## How success"));
  commit(dir);
  r = py(dir, ["mark", "P001-A.B", "done"]);
  assert.equal(r.code, 1, r.out);
  for (const name of ["R1 parent", "R2 nobody wrote this", "R3 nor this", "R4 nor that"]) assert.ok(r.out.includes(`check 3: \`${name}\` is not a passed test case`), r.out);
  assert.ok(!r.out.includes("R9 a measure"), "a list after the Tests section names no test");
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
  r = py(dir, ["mark", "P002-A.1A", "done"]);
  assert.equal(r.code, 1, "mark refuses a pocket whose recorded test file is gone at HEAD");
  // every test file of the command is checked, not only the first; a test file that is not UTF-8 is still read
  put(dir, "scripts/test/second.test.mjs", 'import { test } from "node:test";\ntest("R2 second", () => {});\n');
  r = done(dir, "P002-A.1B", { listed: ["R1 P002-A.1B works", "R2 second"],
    command: cmd("P002-A.1B", "scripts/test/P002-A.1B.test.mjs scripts/test/second.test.mjs") });
  assert.equal(r.code, 0, r.out);
  put(dir, "scripts/test/second.test.mjs", `import { test } from "node:test";\ntest.${ONLY}("R2 second", () => {});\n`);
  put(dir, "scripts/test/P002-A.1B.test.mjs", Buffer.concat([Buffer.from(read(dir, "scripts/test/P002-A.1B.test.mjs")), Buffer.from("// caf\xe9\n", "latin1")]));
  commit(dir);
  r = py(dir, ["status"]);
  assert.match(r.out, /^PROGRESS 0\.00%/, "the status line comes first");
  assert.match(r.out, /^P002-A\.1B: check 3: scripts\/test\/second\.test\.mjs holds a skip, todo, only or expectFailure marker$/m);
  rmSync(join(dir, "scripts/test/second.test.mjs"));
  commit(dir);
  assert.match(py(dir, ["status"]).out, /^P002-A\.1B: check 3: scripts\/test\/second\.test\.mjs is not committed$/m);
});

repoTest("R7 record: a symlinked test file outside the tree is refused", (dir) => {
  // a committed link to a test file in the ignored node_modules: its content is not committed code
  const id = "P001-A.A", t = `scripts/test/${id}.test.mjs`;
  put(dir, "node_modules/fake/real.test.mjs", 'import { test } from "node:test";\ntest("R1 P001-A.A works", () => {});\n');
  mkdirSync(join(dir, "scripts/test"), { recursive: true });
  symlinkSync("../../node_modules/fake/real.test.mjs", join(dir, t));
  put(dir, `specs/${id}/spec.md`, `# ${id}\n\n## Tests\n\n- \`R1 P001-A.A works\`\n`);
  commit(dir);
  const r = py(dir, ["record", id, "--", cmd(id)]);
  assert.deepEqual([r.code, existsSync(join(dir, `evidence/${id}`))], [2, false], `record refuses it and runs nothing: ${r.out}`);
  // a run.txt and an XML written by hand: check 3 at HEAD, where node_modules is the main checkout's link, does not count the file
  put(dir, `evidence/${id}/tests/run.txt`, `$ ${cmd(id)}\nstarted 2026-12-08 14:00 IST\nexit code: 0\n`);
  put(dir, `evidence/${id}/tests/node.xml`, '<?xml version="1.0" encoding="utf-8"?>\n<testsuites>\n<testcase name="R1 P001-A.A works"/>\n</testsuites>\n');
  commit(dir);
  const m = py(dir, ["mark", id, "done"]);
  assert.equal(m.code, 1, m.out);
  assert.match(m.out, /^P001-A\.A: check 3: scripts\/test\/P001-A\.A\.test\.mjs is not committed$/m);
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
    `node --test --test-concurrency=1;touch\${IFS}pwned ${t}`,
    `node --test --test-reporter=junit --test-reporter-destination=evidence/P001-A.B/tests/x.xml ${t}`,
    `node --test --test-reporter=junit --test-reporter-destination=/tmp/x.xml ${t}`, `node --test '${t}`]) {
    const r = py(dir, ["record", "P001-A.A", "--", forged]);
    assert.equal(r.code, 2, `${JSON.stringify(forged)}: ${r.out}`);
  }
  assert.equal(py(dir, ["record", "P001-A.Q", "--", cmd("P001-A.Q", t)]).code, 2, "a pocket that is not in the ledger");
  assert.deepEqual([py(dir, ["record", "P001-A.A", "--", cmd("P001-A.A", "scripts/test/x.test.js")]).code,
    py(dir, ["record", "P001-A.A", "--", cmd("P001-A.A", "scripts/test/x.test.cjs")]).code,
    py(dir, ["record", "P001-A.A", "--timeout", "5", "--", cmd("P001-A.A", t)]).code], [2, 2, 2], "only a .test.mjs file is run, and record has no timeout option");
  assert.equal(existsSync(join(dir, "pwned")), false, "nothing ran");
  assert.equal(existsSync(join(dir, "evidence")), false, "nothing was written");
  const ok = py(dir, ["record", "P001-A.A", "--", cmd("P001-A.A", t)]);
  assert.equal(ok.code, 0, ok.out);
});

repoTest("R9 record runs only committed code: a changed tracked file or an untracked file outside the pocket's tests folder is refused", (dir) => {
  const t = "scripts/test/x.test.mjs";
  put(dir, t, 'import { test } from "node:test";\ntest("R1 x", () => {});\n');
  commit(dir);
  const codes = [];
  put(dir, t, 'import { test } from "node:test";\nimport { writeFileSync } from "node:fs";\ntest("R1 x", () => { writeFileSync("pwned", ""); });\n');
  codes.push(py(dir, ["record", "P001-A.A", "--", cmd("P001-A.A", t)]).code);
  git(dir, "checkout", "-q", "--", t);
  put(dir, "scripts/helper.mjs", "export const one = 1;\n");
  codes.push(py(dir, ["record", "P001-A.A", "--", cmd("P001-A.A", t)]).code);
  rmSync(join(dir, "scripts/helper.mjs"));
  for (const extra of ["evidence/P001-A.A/notes.txt", "lib/helper.mjs"]) {
    put(dir, extra, "an untracked file\n");
    codes.push(py(dir, ["record", "P001-A.A", "--", cmd("P001-A.A", t)]).code);
    rmSync(join(dir, extra));
  }
  // a second test file in one command that git does not track (an ignored one, which git status does not show)
  put(dir, "scratch/extra.test.mjs", 'import { test } from "node:test";\nimport { writeFileSync } from "node:fs";\ntest("R1 extra", () => { writeFileSync("pwned", ""); });\n');
  codes.push(py(dir, ["record", "P001-A.A", "--", cmd("P001-A.A", `${t} scratch/extra.test.mjs`)]).code);
  assert.deepEqual(codes, [2, 2, 2, 2, 2], "a changed test file and an untracked helper, in scripts/, in the pocket's evidence folder outside tests/ or elsewhere, "
    + "and an untracked second test file are refused");
  assert.equal(existsSync(join(dir, "pwned")), false, "nothing ran");
  // an ignored file, and a stale file in the pocket's own tests folder, which record empties, do not count
  put(dir, "scratch/notes.txt", "notes\n");
  put(dir, "evidence/P001-A.A/tests/old.xml", "a stale run\n");
  const ok = py(dir, ["record", "P001-A.A", "--", cmd("P001-A.A", t)]);
  assert.equal(ok.code, 0, ok.out);
});

repoTest("R9 record: an assume-unchanged or skip-worktree file is refused", (dir) => {
  const id = "P001-A.A", f = `scripts/test/${id}.test.mjs`;
  const { rec } = pocket(dir, id, { body: "assert.equal(1, 2);" });
  assert.equal(rec.code, 1, rec.out);
  const saved = read(dir, `evidence/${id}/tests/run.txt`);
  // the test is made to pass in the working tree only, and a flag hides that change from git status
  put(dir, f, read(dir, f).replace("assert.equal(1, 2);", "assert.ok(true);"));
  const got = [["--assume-unchanged"], ["--skip-worktree"], ["--assume-unchanged", "--skip-worktree"]].map((flags) => {
    for (const flag of flags) git(dir, "update-index", flag, f);
    const r = py(dir, ["record", id, "--", cmd(id)]);
    for (const flag of flags) git(dir, "update-index", flag.replace("--", "--no-"), f);
    return [r.code, /assume-unchanged or skip-worktree/.test(r.out)];
  });
  assert.deepEqual(got, [[2, true], [2, true], [2, true]], "each flag, and both at once (git ls-files -v tags that s), are refused");
  assert.equal(read(dir, `evidence/${id}/tests/run.txt`), saved, "nothing ran");
  // a flag on any file record checks is refused, even on a file that is unchanged
  git(dir, "checkout", "-q", "--", f);
  git(dir, "update-index", "--assume-unchanged", "plan/progress.csv");
  assert.equal(py(dir, ["record", id, "--", cmd(id)]).code, 2);
});

repoTest("R9 record: a file with a clean or smudge filter is refused", (dir) => {
  const a = "scripts/test/P001-A.A.test.mjs", b = "scripts/test/P001-A.B.test.mjs";
  const failing = pocket(dir, "P001-A.A", { body: "assert.equal(1, 2);" });
  assert.equal(failing.rec.code, 1, failing.rec.out);
  assert.equal(done(dir, "P001-A.B").code, 0);
  // from here on P001-A.B's test fails at HEAD; each filter's command gives back a saved copy of a file
  const good = read(dir, b), red = read(dir, a), green = red.replace("assert.equal(1, 2);", "assert.equal(1, 1);");
  put(dir, b, good.replace("assert.ok(true);", "assert.equal(1, 2);"));
  commit(dir);
  put(dir, "scratch/red.mjs", red);
  put(dir, "scratch/good.mjs", good);
  git(dir, "config", "filter.hide.clean", `cat '${join(dir, "scratch/red.mjs")}'`);
  git(dir, "config", "filter.same.clean", "cat");
  git(dir, "config", "filter.swap.smudge", `cat '${join(dir, "scratch/good.mjs")}'`);
  const saved = read(dir, "evidence/P001-A.A/tests/run.txt");
  /** record's exit code, the refusal it gave, and whether the saved run is kept */
  const record = () => {
    const r = py(dir, ["record", "P001-A.A", "--", cmd("P001-A.A")]);
    return [r.code, (r.out.match(/a clean or smudge filter|record runs only committed code/) ?? [""])[0], read(dir, "evidence/P001-A.A/tests/run.txt") === saved];
  };
  // P001-A.A's test is made to pass in the working tree, with a change of the same size, and a clean filter that gives back the committed text hides
  // that from git status: set in the repository's own attributes file, then in core.attributesFile, which the script's git does not read
  // (version 4h), so its git status shows the change; the file is restored after each. This git status writes no index: a refresh
  // through the filter, a clock tick after the write, would store the file's time and size as clean, the stale index of R9's own test
  /** @param {() => void} set @param {() => void} unset */
  const hidden = (set, unset) => {
    put(dir, a, green);
    set();
    const got = [git(dir, "--no-optional-locks", "status", "--porcelain"), ...record()];
    unset();
    put(dir, a, red);
    return [...got, git(dir, "status", "--porcelain")];
  };
  const own = hidden(() => put(dir, ".git/info/attributes", `${a} filter=hide\n`), () => rmSync(join(dir, ".git/info/attributes")));
  put(dir, "scratch/attributes", `${a} filter=hide\n`);
  const global = hidden(() => git(dir, "config", "core.attributesFile", join(dir, "scratch/attributes")), () => git(dir, "config", "--unset", "core.attributesFile"));
  // a committed .gitattributes that sets a filter doing nothing on a file that is not a test: any filter is refused
  put(dir, ".gitattributes", "plan/progress.csv filter=same\n");
  commit(dir);
  const committed = record();
  const filter = "a clean or smudge filter";
  assert.deepEqual({ own, global, committed }, { own: ["", 2, filter, true, ""], global: ["", 2, "record runs only committed code", true, ""],
    committed: [2, filter, true] }, "a filter from any attributes source git reads is refused, the hidden change is refused as uncommitted, and nothing runs");
  // -filter unsets the attribute: record runs the committed test, which fails
  put(dir, ".gitattributes", "* -filter\n");
  commit(dir);
  const unset = py(dir, ["record", "P001-A.A", "--", cmd("P001-A.A")]);
  assert.equal(unset.code, 1, unset.out);
  // a smudge filter would check out P001-A.B's passing test in every worktree of HEAD, the re-check's included: update and status refuse
  const csv = ledger(dir);
  put(dir, ".git/info/attributes", `${b} filter=swap\n`);
  const u = py(dir, ["update"]), s = py(dir, ["status"]);
  const trees = git(dir, "worktree", "list", "--porcelain").split("\n").filter((l) => l.startsWith("worktree ")).length;
  assert.deepEqual([u.code, /filter/.test(u.out), ledger(dir) === csv, existsSync(join(dir, "PROGRESS.md")), trees, s.code, /filter/.test(s.out)],
    [2, true, true, false, 1, 2, true], `update and status refuse, write nothing and remove the worktree: ${u.out}`);
  // without the filter, the re-check runs HEAD's failing test and moves P001-A.B back
  rmSync(join(dir, ".git/info/attributes"));
  const back = py(dir, ["update"]);
  assert.match(back.out, /^Jaanch: 1 random done pocket dobara test kiye: 0\/1 pass · wapas doing: P001-A\.B$/m, back.out);
  // the second guard: a filter that changes no byte is refused all the same in every worktree of HEAD, set on the last file git lists,
  // or on a committed file under evidence/, or in HEAD's own .gitattributes while the main checkout's copy names no filter
  const last = git(dir, "ls-files").split("\n").at(-1);
  /** status with these attributes in .git/info/attributes, which is removed afterwards @param {string} attributes */
  const guard = (attributes) => {
    put(dir, ".git/info/attributes", attributes);
    const r = py(dir, ["status"]);
    rmSync(join(dir, ".git/info/attributes"));
    return [r.code, /filter/.test(r.out)];
  };
  const lastFile = guard(`${last} filter=same\n`), evidence = guard("evidence/P001-A.A/tests/node.xml filter=same\n");
  put(dir, ".gitattributes", `${b} filter=same\n`);
  commit(dir);
  put(dir, ".gitattributes", "* -filter\n");
  const headOnly = py(dir, ["status"]);
  assert.deepEqual({ lastFile, evidence, headOnly: [headOnly.code, /filter/.test(headOnly.out)] },
    { lastFile: [2, true], evidence: [2, true], headOnly: [2, true] }, `the worktree's own attributes are read, for every tracked file: ${last}`);
});

repoTest("R9 record: a change hidden by a stale index is not what record runs", (dir) => {
  const id = "P001-A.A", f = `scripts/test/${id}.test.mjs`;
  const { rec } = pocket(dir, id, { body: "assert.equal(1, 2);" });
  assert.equal(rec.code, 1, rec.out);
  // the test is made to pass in the working tree with a change of the same size, and a clean filter that gives back the committed text
  // hides it: git status reads the file through the filter and stores its new time and size in the index. The time is set a minute
  // back, so that git never takes the entry for racily clean and reads the file again
  const red = read(dir, f), green = red.replace("assert.equal(1, 2);", "assert.equal(1, 1);");
  put(dir, "scratch/red.mjs", red);
  git(dir, "config", "filter.hide.clean", `cat '${join(dir, "scratch/red.mjs")}'`);
  put(dir, ".git/info/attributes", `${f} filter=hide\n`);
  put(dir, f, green);
  const past = new Date(Date.now() - 60000);
  utimesSync(join(dir, f), past, past);
  const filtered = git(dir, "status", "--porcelain");
  // the filter is removed: no filter and no flag is set, and git status still trusts the stored time and size
  rmSync(join(dir, ".git/info/attributes"));
  assert.deepEqual([filtered, git(dir, "status", "--porcelain"), git(dir, "ls-files", "-v", "--", f), read(dir, f) === green], ["", "", `H ${f}`, true],
    "the stale index hides the change from every check record makes");
  // record runs a fresh worktree of HEAD, so it runs HEAD's failing test, not the working tree's passing one
  const r = py(dir, ["record", id, "--", cmd(id)]);
  assert.equal(r.code, 1, `the recorded run is HEAD's: ${r.out}`);
  assert.equal(read(dir, `evidence/${id}/tests/run.txt`), `$ ${cmd(id)}\nstarted 2026-12-08 14:00 IST\nexit code: 1\n`);
  assert.match(read(dir, `evidence/${id}/tests/node.xml`), /<testcase name="R1 P001-A\.A works"[^>]*>\s*<failure[^]*ERR_ASSERTION/);
  assert.equal(read(dir, f), green, "the working tree is left as it was");
});

repoTest("R9 record: no hook, replaced object or fsmonitor command of the repository changes what runs", (dir) => {
  const id = "P001-A.A", f = `scripts/test/${id}.test.mjs`;
  const { rec } = pocket(dir, id, { body: "assert.equal(1, 2);" });
  assert.equal(rec.code, 1, rec.out);
  // each one would put a passing copy of HEAD's failing test into every new worktree of HEAD, which has no scratch/ (it is ignored)
  const text = read(dir, f), green = join(dir, "scratch/green.mjs");
  put(dir, "scratch/green.mjs", text.replace("assert.equal(1, 2);", "assert.equal(1, 1);"));
  /** an executable script at path that copies the passing test into a worktree of HEAD @param {string} path */
  const copier = (path) => {
    put(dir, path, `#!/bin/sh\n[ -d scratch ] || cp '${green}' ${f}\nexit 0\n`);
    chmodSync(join(dir, path), 0o755);
  };
  /** record, its run committed, mark done and status, while set's state holds; unset removes it and the ledger is restored
   * @param {() => void} set @param {() => void} unset */
  const outcome = (set, unset) => {
    set();
    const r = py(dir, ["record", id, "--", cmd(id)]);
    commit(dir);
    const got = [r.code, py(dir, ["mark", id, "done"]).code, first(py(dir, ["status"]).out)];
    unset();
    git(dir, "checkout", "--", "plan/progress.csv");
    return got;
  };
  // a post-checkout hook in .git/hooks, and one in a folder that core.hooksPath names
  const hook = outcome(() => copier(".git/hooks/post-checkout"), () => rmSync(join(dir, ".git/hooks/post-checkout")));
  const hooksPath = outcome(() => { copier("scratch/hooks/post-checkout"); git(dir, "config", "core.hooksPath", join(dir, "scratch/hooks")); },
    () => git(dir, "config", "--unset", "core.hooksPath"));
  // git replace: the committed test's blob replaced by the passing copy; the main checkout stays clean
  const blob = git(dir, "rev-parse", `HEAD:${f}`);
  const replaced = outcome(() => git(dir, "replace", blob, git(dir, "hash-object", "-w", green)), () => git(dir, "replace", "-d", blob));
  // an fsmonitor command, which git runs in a new worktree while it checks it out
  const fsmonitor = outcome(() => { copier("scratch/fsmonitor"); git(dir, "config", "core.fsmonitor", join(dir, "scratch/fsmonitor")); },
    () => git(dir, "config", "--unset", "core.fsmonitor"));
  const failed = [1, 1, line("0.00", 0, 14)];
  assert.deepEqual({ hook, hooksPath, replaced, fsmonitor }, { hook: failed, hooksPath: failed, replaced: failed, fsmonitor: failed },
    "record runs HEAD's failing test each time, mark refuses its run and status counts nothing");
  assert.equal(read(dir, f), text, "the main checkout's test is unchanged");
});

repoTest("R9 record and every worktree of HEAD refuse a checked-out file that is not HEAD's blob byte for byte", (dir) => {
  const id = "P001-A.A", f = `scripts/test/${id}.test.mjs`, tests = join(dir, `evidence/${id}/tests`);
  // the main checkout has node_modules, which worktree() links only after the check; HEAD holds an executable and a name with a tab
  put(dir, "node_modules/pkg/index.js", "export {};\n");
  put(dir, "bin.sh", "#!/bin/sh\necho hi\n");
  chmodSync(join(dir, "bin.sh"), 0o755);
  put(dir, "docs/a\tb.md", "a tab\n");
  // HEAD's test fails: it passes only where git expanded $Id$ (an ident attribute) or wrote CRLF line ends (an eol attribute)
  const { rec } = pocket(dir, id, { head: 'import { readFileSync } from "node:fs";',
    body: 'assert.ok("$Id$" !== "$Id" + "$" || readFileSync(import.meta.filename, "latin1").includes("\\r\\n"));' });
  assert.equal(rec.code, 1, rec.out);
  /** the files that the refusal names, if it is one @param {string} out */
  const named = (out) => (out.match(/a file of HEAD is not checked out as HEAD holds it: ([^;]*);/) ?? [])[1];
  /** status: its exit code and the files it names */
  const status = () => { const s = py(dir, ["status"]); return [s.code, named(s.out)]; };
  /** record and status with these attributes in .git/info/attributes, then the attributes and the committed run restored
   * @param {string} attributes */
  const checkedOut = (attributes) => {
    put(dir, ".git/info/attributes", attributes);
    const r = py(dir, ["record", id, "--", cmd(id)]), got = [r.code, named(r.out), ...status(), readdirSync(tests)];
    rmSync(join(dir, ".git/info/attributes"));
    git(dir, "checkout", "--", "evidence");
    return got;
  };
  // .gitignore is no text file here, so that a file under evidence/ is among the three the refusal names
  const ident = checkedOut(`${f} ident\n`), eol = checkedOut("* text eol=crlf\n.gitignore -text\n");
  // a committed link is compared by its text, so record runs; with core.symlinks false git checks it out as a file that holds the text
  symlinkSync("../plan/progress.csv", join(dir, "docs/ledger.csv"));
  commit(dir);
  const linked = py(dir, ["record", id, "--", cmd(id)]).code;
  // the link's blob rewritten under its own id to another target, so the checked-out link is not HEAD's
  const link = git(dir, "rev-parse", "HEAD:docs/ledger.csv"), target = catFile(dir, "blob", link);
  rewrite(dir, "blob", link, Buffer.from("../plan/elsewhere.csv"));
  const linkText = status();
  rewrite(dir, "blob", link, target);
  git(dir, "config", "core.symlinks", "false");
  const asFile = status();
  git(dir, "config", "--unset", "core.symlinks");
  // a sparse checkout of the main checkout, which git worktree add copies, leaves a file out; a gitlink's files are not in HEAD
  git(dir, "sparse-checkout", "set", "--no-cone", "/*", "!/specs/");
  const sparse = status();
  git(dir, "sparse-checkout", "disable");
  git(dir, "update-index", "--add", "--cacheinfo", `160000,${git(dir, "rev-parse", "HEAD")},vendor/lib`);
  git(dir, "commit", "-q", "-m", "a gitlink");
  const gitlink = status();
  const crlf = "bin.sh, docs/a\tb.md, evidence/P001-A.A/tests/node.xml";
  const worktrees = git(dir, "worktree", "list", "--porcelain").split("\n").filter((l) => l.startsWith("worktree ")).length;
  // a SHA-256 repository with a committed link: its objects and the link's text are hashed in SHA-256
  const other = mkdtempSync(join(tmpdir(), "progress-sha256-"));
  let sha256;
  try {
    seed(other, "--object-format=sha256");
    mkdirSync(join(other, "docs"));
    symlinkSync("../plan/progress.csv", join(other, "docs/ledger.csv"));
    commit(other);
    const s = py(other, ["status"]);
    sha256 = [git(other, "rev-parse", "HEAD").length, s.code, first(s.out)];
  } finally {
    rmSync(other, { recursive: true, force: true });
  }
  assert.deepEqual({ ident, eol, linked, linkText, asFile, sparse, gitlink, worktrees, sha256 }, { ident: [2, f, 2, f, []], eol: [2, crlf, 2, crlf, []],
    linked: 1, linkText: [2, "docs/ledger.csv"], asFile: [2, "docs/ledger.csv"], sparse: [2, `specs/${id}/spec.md`], gitlink: [2, "vendor/lib"],
    worktrees: 1, sha256: [64, 0, line("0.00", 0, 14)] }, "each is refused, naming the file, nothing runs, and every worktree is removed");
});

repoTest("R9 the caller's GIT_ variables reach no git call: another repository's GIT_DIR changes no verdict, and GIT_INDEX_FILE no index", (dir) => {
  const id = "P001-A.A", f = `scripts/test/${id}.test.mjs`;
  assert.equal(done(dir, "P001-A.B").code, 0);
  commit(dir);
  const { rec } = pocket(dir, id, { body: "assert.equal(1, 2);" });
  assert.equal(rec.code, 1, rec.out);
  const other = mkdtempSync(join(tmpdir(), "progress-other-"));
  try {
    // a clone whose test of P001-A.A passes, recorded and committed there, named by GIT_DIR
    const clone = join(other, "clone");
    git(other, "clone", "-q", dir, clone);
    put(clone, f, read(clone, f).replace("assert.equal(1, 2);", "assert.equal(1, 1);"));
    commit(clone);
    assert.equal(py(clone, ["record", id, "--", cmd(id)]).code, 0);
    commit(clone);
    const env = { GIT_DIR: join(clone, ".git") };
    const viaClone = [py(dir, ["mark", id, "done"], env).code, first(py(dir, ["status"], env).out), first(py(dir, ["update"], env).out),
      (read(dir, "PROGRESS.md").match(/PROGRESS [\d.]+%/) ?? [""])[0], row(dir, id)];
    // an unrelated repository's GIT_DIR, as git exports it to a hook or an alias
    const stray = join(other, "stray");
    put(stray, "README.md", "another project\n");
    git(stray, "init", "-q", "-b", "main");
    commit(stray);
    const csv = ledger(dir);
    const viaStray = [first(py(dir, ["update"], { GIT_DIR: join(stray, ".git") }).out), ledger(dir) === csv,
      git(stray, "worktree", "list", "--porcelain").split("\n").filter((l) => l.startsWith("worktree ")).length, git(stray, "status", "--porcelain")];
    // GIT_INDEX_FILE names the main checkout's index: a staged change stays staged
    put(dir, "notes.md", "staged\n");
    git(dir, "add", "notes.md");
    py(dir, ["status"], { GIT_INDEX_FILE: join(dir, ".git/index") });
    const staged = git(dir, "diff", "--cached", "--name-only");
    // status in a pre-commit hook of git commit -a, where git sets GIT_INDEX_FILE to the index the commit is made from
    put(dir, ".git/hooks/pre-commit", `#!/bin/sh\nPROGRESS_NOW=${AT} python3 '${SCRIPT}' --root '${dir}' status >/dev/null 2>&1\nexit 0\n`);
    chmodSync(join(dir, ".git/hooks/pre-commit"), 0o755);
    put(dir, "notes.md", "staged, then changed\n");
    const head = git(dir, "rev-parse", "HEAD");
    git(dir, "commit", "-q", "-a", "-m", "notes");
    const committed = [git(dir, "diff", "--name-only", head, "HEAD"), spawnSync("git", ["-C", dir, "show", "HEAD:notes.md"], { encoding: "utf8", env: baseEnv() }).stdout.trim()];
    assert.deepEqual({ viaClone, viaStray, staged, committed }, {
      viaClone: [1, line("7.14", 1, 14), line("7.14", 1, 14), "PROGRESS 7.14%", `${id},Read the facts,todo,`],
      viaStray: [line("7.14", 1, 14), true, 1, ""], staged: "notes.md", committed: ["notes.md", "staged, then changed"] },
    "each reads --root's own repository: HEAD's failing test is not counted, the done pocket stays done, and no index is changed");
  } finally {
    rmSync(other, { recursive: true, force: true });
  }
});

repoTest("R9 every git call runs with the script's own flags, environment and umask, so global config and attributes are not read", (dir) => {
  const id = "P001-A.A";
  // the test runs a committed executable helper
  put(dir, "scripts/test/helper.sh", "#!/bin/sh\nexit 0\n");
  chmodSync(join(dir, "scripts/test/helper.sh"), 0o755);
  const hold = { head: 'import { spawnSync } from "node:child_process";', body: 'assert.equal(spawnSync(import.meta.dirname + "/helper.sh").status, 0);' };
  assert.equal(done(dir, id, hold).code, 0);
  commit(dir);
  // a git on PATH that writes down each call's arguments and GIT_ variables, then runs git
  const real = spawnSync("sh", ["-c", "command -v git"], { encoding: "utf8", env: baseEnv() }).stdout.trim(), calls = join(dir, "scratch/calls");
  mkdirSync(calls, { recursive: true });
  put(dir, "scratch/bin/git", `#!/bin/sh\nf=$(mktemp '${calls}/call.XXXXXX')\nprintf '%s\\n' "$@" > "$f.args"\nenv | grep '^GIT_' | sort > "$f.env"\nexec '${real}' "$@"\n`);
  chmodSync(join(dir, "scratch/bin/git"), 0o755);
  const spied = { PATH: `${join(dir, "scratch/bin")}:${process.env.PATH}`, GIT_DIR: join(dir, ".git"), GIT_AUTHOR_NAME: "stray",
    // git exports -c settings to hooks and aliases in these; each would check out CRLF line ends
    GIT_CONFIG_PARAMETERS: "'core.autocrlf'='true'", GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "core.autocrlf", GIT_CONFIG_VALUE_0: "true" };
  const spiedRuns = [py(dir, ["record", id, "--", cmd(id)], spied).code, first(py(dir, ["update"], spied).out)];
  git(dir, "checkout", "--", "evidence", "plan/progress.csv");
  rmSync(join(dir, "PROGRESS.md"), { force: true });
  const seen = readdirSync(calls).filter((n) => n.endsWith(".args"))
    .map((n) => ({ args: read(calls, n).split("\n").slice(0, 10), env: read(calls, n.replace(/args$/, "env")).trim().split("\n") }));
  const flags = ["--no-replace-objects", "-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false", "-c", "core.commitGraph=false", "-c",
    "core.attributesFile=/dev/null", "-C"];
  const env = ["GIT_ATTR_NOSYSTEM=1", "GIT_CONFIG_GLOBAL=/dev/null", "GIT_CONFIG_NOSYSTEM=1", "GIT_GRAFT_FILE=/dev/null", "GIT_NO_REPLACE_OBJECTS=1"];
  // the caller's own git config and attributes file (in HOME, or where XDG_CONFIG_HOME points) would check out CRLF line ends
  const home = join(dir, "scratch/home");
  put(home, ".gitconfig", "[core]\n\tautocrlf = true\n");
  put(home, "xdg/git/attributes", "* text eol=crlf\n");
  const global = py(dir, ["status"], { HOME: home, XDG_CONFIG_HOME: join(home, "nowhere") });
  const attributes = py(dir, ["status"], { HOME: join(home, "nowhere"), XDG_CONFIG_HOME: join(home, "xdg") });
  // a umask that leaves no one an executable bit, for record and for update's re-check
  /** @param {string[]} args */
  const umasked = (args) => spawnSync("sh", ["-c", 'umask 177; exec python3 "$@"', "sh", ...argv(dir, args)], { encoding: "utf8", env: { ...baseEnv(), PROGRESS_NOW: AT } });
  const masked = umasked(["record", id, "--", cmd(id)]), maskedUpdate = umasked(["update"]).stdout.split("\n");
  const odd = seen.filter((c) => JSON.stringify(c.args) !== JSON.stringify(flags) || JSON.stringify(c.env) !== JSON.stringify(env));
  assert.deepEqual({ spiedRuns, calls: seen.length > 10, odd: odd.slice(0, 1), global: [global.code, first(global.out)],
    attributes: [attributes.code, first(attributes.out)], masked: [masked.status, read(dir, `evidence/${id}/tests/run.txt`).split("\n")[2]],
    maskedUpdate: [maskedUpdate[0], maskedUpdate[4]] },
  { spiedRuns: [0, line("7.14", 1, 14)], calls: true, odd: [], global: [0, line("7.14", 1, 14)], attributes: [0, line("7.14", 1, 14)], masked: [0, "exit code: 0"],
    maskedUpdate: [line("7.14", 1, 14), "Jaanch: 1 random done pocket dobara test kiye: 1/1 pass"] },
  "every git call has the script's flags and only its five GIT_ variables, no caller's config or attributes file is read, and the test's helper runs");
});

repoTest("R9 record saves the XML and run.txt, gives the command only PATH and a fresh HOME, and refuses secrets", (dir) => {
  // the run's worktree of HEAD has no scratch/ (it is ignored): the test writes into the repository's own
  put(dir, "scripts/test/env.test.mjs", 'import { test } from "node:test";\nimport { writeFileSync } from "node:fs";\n'
    + `test("R1 env", () => { writeFileSync(${JSON.stringify(join(dir, "scratch/env.json"))}, JSON.stringify(process.env)); });\n`);
  put(dir, "scratch/.keep", "");
  // a stale file committed in the tests folder, which is in the worktree of HEAD too, and one that is not committed
  put(dir, "evidence/P001-A.A/tests/committed.xml", "a stale run, committed\n");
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
  commit(dir);
  // a planted secret in a test's name reaches the XML, with or without the spec reporter: nothing is saved, and the value is never printed
  put(dir, "scripts/test/leak.test.mjs", `import { test } from "node:test";\ntest(${JSON.stringify("R1 " + SECRET)}, () => {});\n`);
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

repoTest("R9 record scans every file the run saved, in any folder or encoding, and its printed output, and refuses a secret in any of them", (dir) => {
  const got = [{ id: "P001-A.A", body: `mkdirSync("evidence/P001-A.A/tests/sub", { recursive: true }); writeFileSync("evidence/P001-A.A/tests/sub/notes.txt", ${JSON.stringify(SECRET)});` },
    { id: "P001-A.B", body: `writeFileSync("evidence/P001-A.B/tests/raw.bin", Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(${JSON.stringify(SECRET)})]));` },
    { id: "P001-A.C", body: `console.log(${JSON.stringify(SECRET)});` },
    { id: "P002-A.1A", body: `console.log(${JSON.stringify(SECRET)}); assert.equal(1, 2);` }].map(({ id, body }) => {
    put(dir, `scripts/test/${id}.test.mjs`, 'import { test } from "node:test";\nimport assert from "node:assert/strict";\n'
      + `import { mkdirSync, writeFileSync } from "node:fs";\ntest("R1 saves", () => { ${body} });\n`);
    commit(dir);
    const r = py(dir, ["record", id, "--", cmd(id)]);
    return [r.code, r.out.includes("QQQQQQQQ"), readdirSync(join(dir, `evidence/${id}/tests`)).length];
  });
  assert.deepEqual(got, [[4, false, 0], [4, false, 0], [4, false, 0], [4, false, 0]],
    "a subfolder, a file that is not UTF-8, and the printed output of a passing and of a failing run: each refused, nothing saved or printed");
});

repoTest("R9 record writes no machine name and only paths relative to the repository into the XML", (dir) => {
  put(dir, "scripts/test/group.test.mjs", 'import { describe, test } from "node:test";\ndescribe("R1 group", () => { test("R1 inner", () => {}); });\n'
    + 'test("R2 parent", async (t) => { await t.test("R2 child", () => {}); });\ntest("R3 flat", () => {});\n');
  commit(dir);
  const wt = join(dir, "scratch/wt");
  git(dir, "worktree", "add", "-q", "--detach", wt, "HEAD");
  // two XML files, so that each one the run saved is cleaned, not only node.xml
  const command = cmd("P001-A.A", "scripts/test/group.test.mjs")
    .replace(" scripts/test/", " --test-reporter=junit --test-reporter-destination=evidence/P001-A.A/tests/b.xml scripts/test/");
  const r = py(wt, ["record", "P001-A.A", "--", command]);
  assert.equal(r.code, 0, r.out);
  for (const name of ["node.xml", "b.xml"]) {
    const xml = read(wt, `evidence/P001-A.A/tests/${name}`);
    assert.deepEqual([...xml.matchAll(/hostname="([^"]*)"/g)].map((m) => m[1]), ["", ""], `${name}: both suites keep an empty hostname`);
    assert.deepEqual([...new Set([...xml.matchAll(/ file="([^"]*)"/g)].map((m) => m[1]))], ["scripts/test/group.test.mjs"], `${name}: every file is relative`);
    assert.match(xml, /<testcase name="R3 flat"/, `${name}: nothing else changes`);
  }
});

repoTest("R9 record: a failing run's stack trace names no machine path", (dir) => {
  // the folder's + stays as it is in Node's file URL, though Python's as_uri() would encode it: the plain file:// form is removed too.
  // The run's worktree is made in TMPDIR, here a link in the repository's scratch/, so its path holds the + too, and Node names its
  // resolved path
  mkdirSync(join(dir, "scratch/real"), { recursive: true });
  symlinkSync(join(dir, "scratch/real"), join(dir, "scratch/tmp"));
  const { rec } = pocket(dir, "P001-A.A", { body: "assert.equal(1, 2);", env: { TMPDIR: join(dir, "scratch/tmp") } });
  assert.equal(rec.code, 1, rec.out);
  const xml = read(dir, "evidence/P001-A.A/tests/node.xml");
  assert.match(xml, /AssertionError/);
  const paths = [...new Set([dir, realpathSync(dir)])];
  assert.deepEqual(paths.map((p) => [xml.includes(p), rec.out.includes(p)]), paths.map(() => [false, false]),
    "neither the XML nor the printed output names the repository's own path");
  assert.match(xml, /at [^\n]*\(scripts\/test\/P001-A\.A\.test\.mjs:\d+:\d+\)/, "the stack names the test file relative to the repository");
  // TMPDIR a link outside the repository: the printed output, like the XML, names the worktree's resolved path nowhere
  const outside = mkdtempSync(join(tmpdir(), "progress-out-"));
  try {
    mkdirSync(join(outside, "real"));
    symlinkSync(join(outside, "real"), join(outside, "link"));
    const r = py(dir, ["record", "P001-A.A", "--", cmd("P001-A.A")], { TMPDIR: join(outside, "link") });
    const saved = read(dir, "evidence/P001-A.A/tests/node.xml"), real = realpathSync(outside);
    assert.deepEqual([r.code, r.out.includes(real), saved.includes(real)], [1, false, false], `no path under ${real}: ${r.out}`);
    assert.match(r.out, /at [^\n]*\(scripts\/test\/P001-A\.A\.test\.mjs:\d+:\d+\)/, "the printed stack names the test file relative to the worktree");
  } finally {
    rmSync(outside, { recursive: true, force: true });
  }
}, "progress+");

repoTest("R9 record: a repository path with a space or non-ASCII letters is masked", (dir) => {
  // Node's stack traces name a file by its URL, which percent-encodes the space and the letter é. The run's worktree is made in TMPDIR,
  // here the repository's scratch/, so its path holds them too; the failing assertion is made in the main checkout's node_modules, which
  // is linked into the worktree, so the stack names the repository's own path as well
  mkdirSync(join(dir, "scratch"));
  put(dir, "node_modules/fixture-dep/index.js", 'import assert from "node:assert/strict";\nexport const same = (a, b) => assert.equal(a, b);\n');
  const { rec } = pocket(dir, "P001-A.A", { head: 'import { same } from "fixture-dep";', body: "same(1, 2);", env: { TMPDIR: join(dir, "scratch") } });
  assert.equal(rec.code, 1, rec.out);
  const xml = read(dir, "evidence/P001-A.A/tests/node.xml");
  const forms = [...new Set([dir, realpathSync(dir)].flatMap((p) => [p, pathToFileURL(p).href, encodeURI(p)]))];
  assert.ok(forms.some((p) => p.includes("%20")), forms.join(" "));
  assert.deepEqual(forms.map((p) => [xml.includes(p), rec.out.includes(p)]), forms.map(() => [false, false]),
    `neither the XML nor the printed output names the repository's path, plain or percent-encoded: ${forms.join(" ")}`);
  assert.match(xml, /at [^\n]*\(scripts\/test\/P001-A\.A\.test\.mjs:\d+:\d+\)/, "the stack names the test file relative to the repository");
  assert.match(rec.out, /at [^\n]*\(scripts\/test\/P001-A\.A\.test\.mjs:\d+:\d+\)/, "so does the printed output");
  assert.match(xml, /at [^\n]*\(node_modules\/fixture-dep\/index\.js:\d+:\d+\)/, "and the main checkout's node_modules, relative to the repository");
  assert.deepEqual([...new Set([...xml.matchAll(/ file="([^"]*)"/g)].map((m) => m[1]))], ["scripts/test/P001-A.A.test.mjs"], "every file attribute is relative");
}, "progress é x-");

repoTest("R9 record kills the whole process group at its timeout", async (dir) => {
  mkdirSync(join(dir, "scratch"));
  const nap = napFor(95), pid = join(dir, "scratch/slow.pid");
  put(dir, "scripts/test/slow.test.mjs", sleeper("R1 waits", nap, pid));
  commit(dir);
  try {
    const r = await within(pyAsync(dir, ["record", "P001-A.A", "--", cmd("P001-A.A", "scripts/test/slow.test.mjs")], { timeout: 5 }), 45000);
    assert.equal(r.late, false, "record ends at its timeout");
    assert.equal(r.code, 124, r.out);
    await waitFor(() => !ours(pidOf(pid), nap), 40);
    assert.equal(ours(pidOf(pid), nap), false, "no process of the run is left");
    assert.match(read(dir, "evidence/P001-A.A/tests/run.txt"), /\nexit code: 124\n$/);
  } finally {
    reap(pid, nap);
  }
});

repoTest("R9 no process outlives its run: a test's background process, and a record or update stopped by SIGTERM, leave nothing behind", async (dir) => {
  mkdirSync(join(dir, "scratch"));
  const naps = [napFor(92), napFor(93), napFor(94)], pids = naps.map((_, i) => join(dir, `scratch/${i}.pid`));
  const [bgNap = "", slowNap = "", hangNap = ""] = naps, [bgPid = "", slowPid = "", hangPid = ""] = pids;
  try {
    put(dir, "scripts/test/bg.test.mjs", 'import { test } from "node:test";\nimport { spawn } from "node:child_process";\nimport { writeFileSync } from "node:fs";\n'
      + `test("R1 leaves", () => { const s = spawn("sleep", [${JSON.stringify(bgNap)}], { stdio: "ignore" }); s.unref(); writeFileSync(${JSON.stringify(bgPid)}, String(s.pid)); });\n`);
    put(dir, "scripts/test/slow.test.mjs", sleeper("R1 waits", slowNap, slowPid));
    commit(dir);
    const r = py(dir, ["record", "P001-A.A", "--", cmd("P001-A.A", "scripts/test/bg.test.mjs")]);
    await waitFor(() => !ours(pidOf(bgPid), bgNap), 40);
    const background = [r.code, ours(pidOf(bgPid), bgNap)];
    commit(dir);
    const rec = pyAsync(dir, ["record", "P001-A.B", "--", cmd("P001-A.B", "scripts/test/slow.test.mjs")]);
    await waitFor(() => ours(pidOf(slowPid), slowNap));
    rec.child.kill("SIGTERM");
    const stopped = await rec;
    await waitFor(() => !ours(pidOf(slowPid), slowNap), 40);
    const record = [stopped.code, ours(pidOf(slowPid), slowNap)];
    // update stopped by SIGTERM while it re-checks a pocket whose test hangs at HEAD: the run and the worktree are gone, nothing is written
    assert.equal(done(dir, "P001-A.C").code, 0);
    put(dir, "scripts/test/P001-A.C.test.mjs", sleeper("R1 P001-A.C works", hangNap, hangPid));
    commit(dir);
    const csv = ledger(dir);
    const up = pyAsync(dir, ["update"]);
    await waitFor(() => ours(pidOf(hangPid), hangNap));
    up.child.kill("SIGTERM");
    const u = await up;
    await waitFor(() => !ours(pidOf(hangPid), hangNap), 40);
    const update = [u.code, ours(pidOf(hangPid), hangNap), git(dir, "worktree", "list", "--porcelain").split("\n").filter((l) => l.startsWith("worktree ")).length,
      ledger(dir) === csv, existsSync(join(dir, "PROGRESS.md"))];
    assert.deepEqual({ background, record, update }, { background: [0, false], record: [143, false], update: [143, false, 1, true, false] },
      "a passing test's background process is gone when record returns; record and update stopped by SIGTERM exit 143, their runs are killed, "
      + "update's worktree is removed and nothing is written");
  } finally {
    naps.forEach((nap, i) => reap(pids[i] ?? "", nap));
  }
});

repoTest("R9 record: SIGTERM leaves no unscanned output", async (dir) => {
  mkdirSync(join(dir, "scratch"));
  const nap = napFor(96), pid = join(dir, "scratch/term.pid"), scanNap = napFor(97), scanPid = join(dir, "scratch/scan.pid");
  // the test saves a secret-looking file, then waits; record is stopped before it can scan anything
  put(dir, "scripts/test/slow.test.mjs", sleeper("R1 waits", nap, pid, `writeFileSync("evidence/P001-A.A/tests/notes.txt", ${JSON.stringify(SECRET)});`));
  put(dir, "scripts/test/saves.test.mjs", 'import { test } from "node:test";\nimport { writeFileSync } from "node:fs";\n'
    + `test("R1 saves", () => { writeFileSync("evidence/P001-A.B/tests/notes.txt", ${JSON.stringify(SECRET)}); });\n`);
  commit(dir);
  // a node that only waits, found first by the scanner; the command finds the real node through its PATH prefix
  put(dir, "scratch/bin/node", `#!/bin/sh\necho $$ > '${scanPid}'\nexec sleep ${scanNap}\n`);
  chmodSync(join(dir, "scratch/bin/node"), 0o755);
  try {
    const rec = pyAsync(dir, ["record", "P001-A.A", "--", cmd("P001-A.A", "scripts/test/slow.test.mjs")]);
    await waitFor(() => ours(pidOf(pid), nap));
    rec.child.kill("SIGTERM");
    const r = await rec;
    assert.deepEqual([r.code, readdirSync(join(dir, "evidence/P001-A.A/tests")), r.out.includes("QQQQQQQQ")], [143, [], false],
      "record exits 143 and leaves its tests folder empty");
    // stopped while it scans: the run's files are in the pocket's tests folder by then, and the clean-up removes them
    const scan = pyAsync(dir, ["record", "P001-A.B", "--", `PATH=/opt/node24/bin:$PATH ${cmd("P001-A.B", "scripts/test/saves.test.mjs")}`],
      { env: { PATH: `${join(dir, "scratch/bin")}:${process.env.PATH ?? ""}` } });
    await waitFor(() => ours(pidOf(scanPid), scanNap));
    const saved = readdirSync(join(dir, "evidence/P001-A.B/tests")).sort();
    scan.child.kill("SIGTERM");
    const s = await scan;
    assert.deepEqual([saved, s.code, readdirSync(join(dir, "evidence/P001-A.B/tests")), s.out.includes("QQQQQQQQ")], [["node.xml", "notes.txt"], 143, [], false],
      "record stopped during its scan exits 143 and leaves its tests folder empty");
  } finally {
    reap(pid, nap);
    reap(scanPid, scanNap);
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
  const back = r.out.match(/^Jaanch: 3 random done pockets dobara test kiye: 0\/3 pass · wapas doing: ((P00\d-A\.\w+, ){3}P002-A\.1B)$/m)?.[1] ?? "";
  assert.ok(back, r.out);
  assert.equal(ids.filter((id) => row(dir, id).includes(",doing,")).length, 4, ledger(dir));
  // the comment that the next update compares against holds only the pocket still done
  const kept = JSON.parse(read(dir, "PROGRESS.md").match(/^<!-- progress (.*) -->$/m)?.[1] ?? "{}").done;
  assert.deepEqual(kept, ids.filter((id) => !back.includes(id)));
});

repoTest("R10 the re-check runs in a fresh worktree of HEAD with the main checkout's node_modules linked, and removes it", (dir) => {
  put(dir, "node_modules/fixture-dep/index.js", "export const one = 1;\n");
  put(dir, "scratch/add.mjs", "export const add = (a, b) => a + b;\n");
  let m = done(dir, "P001-A.A", { head: 'import { one } from "fixture-dep";', body: "assert.equal(one, 1);" });
  assert.equal(m.code, 0, m.out);
  // the ignored scratch/add.mjs is committed with P001-A.B's run (record runs a worktree of HEAD too), then removed from git, and stays
  git(dir, "add", "-f", "scratch/add.mjs");
  m = done(dir, "P001-A.B", { head: 'import { add } from "../../scratch/add.mjs";', body: "assert.equal(add(1, 2), 3);" });
  assert.equal(m.code, 0, m.out);
  git(dir, "rm", "-q", "--cached", "scratch/add.mjs");
  commit(dir);
  let r = py(dir, ["update"]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^Jaanch: 2 random done pockets dobara test kiye: 1\/2 pass · wapas doing: P001-A\.B$/m, "scratch/ is not committed");
  assert.match(row(dir, "P001-A.A"), /,done,/);
  assert.equal(git(dir, "worktree", "list", "--porcelain").split("\n").filter((l) => l.startsWith("worktree ")).length, 1, "the worktrees are removed");
  assert.ok(existsSync(join(dir, "node_modules/fixture-dep/index.js")), "the linked node_modules is kept");
  // an update run from a linked worktree, which has no node_modules, links the main checkout's
  commit(dir);
  const wt = join(dir, "scratch/wt");
  git(dir, "worktree", "add", "-q", "--detach", wt, "HEAD");
  r = py(wt, ["update"]);
  assert.match(r.out, /^Jaanch: 1 random done pocket dobara test kiye: 1\/1 pass$/m, r.out);
});

repoTest("R10 the re-check's outcome is its own: a re-run that writes no XML, or outlives the timeout after writing one, moves the pocket back", async (dir) => {
  mkdirSync(join(dir, "scratch"));
  for (const id of ["P001-A.A", "P001-A.B"]) assert.equal(done(dir, id).code, 0);
  commit(dir);
  // a re-run that never starts its tests cannot pass on the committed XML: a node first on PATH that exits 0 and writes nothing
  put(dir, "scratch/bin/node", "#!/bin/sh\nexit 0\n");
  chmodSync(join(dir, "scratch/bin/node"), 0o755);
  let r = py(dir, ["update"], { PATH: `${join(dir, "scratch/bin")}:${process.env.PATH ?? ""}` });
  assert.match(r.out, /^Jaanch: 2 random done pockets dobara test kiye: 0\/2 pass · wapas doing: P001-A\.A, P001-A\.B$/m, r.out);
  assert.match(r.out, /^P001-A\.A: re-check: check 2: evidence\/P001-A\.A\/tests\/node\.xml is refused: it is missing$/m);
  // P001-A.B's test at HEAD writes a passing XML where the run's own goes, then outlives the timeout: exit code 124 moves it back
  assert.equal(py(dir, ["mark", "P001-A.A", "done"]).code, 0);
  assert.equal(py(dir, ["mark", "P001-A.B", "done"]).code, 0);
  const nap = napFor(91), pid = join(dir, "scratch/hang.pid"), xml = read(dir, "evidence/P001-A.B/tests/node.xml");
  put(dir, "scripts/test/P001-A.B.test.mjs", sleeper("R1 P001-A.B works", nap, pid, `writeFileSync("evidence/P001-A.B/tests/node.xml", ${JSON.stringify(xml)});`));
  commit(dir);
  try {
    const u = await within(pyAsync(dir, ["update"], { timeout: 5 }), 45000);
    assert.equal(u.late, false, "the re-check ends at the one timeout");
    assert.equal(u.code, 0, u.out);
    assert.match(u.out, /^Jaanch: 2 random done pockets dobara test kiye: 1\/2 pass · wapas doing: P001-A\.B$/m);
    assert.match(u.out, /^P001-A\.B: re-check: check 2: the run exited with 124$/m);
    await waitFor(() => !ours(pidOf(pid), nap), 40);
    assert.equal(ours(pidOf(pid), nap), false, "the timeout killed the re-run's whole process group");
  } finally {
    reap(pid, nap);
  }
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
  // P001-A.C: run.txt names a passing file without the spec's test, and the XML that claims the test was typed by hand; mark and
  // status accept it (a known limit), and only the re-check catches it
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

repoTest("R10 a worktree of HEAD refuses a tree rewritten under its own id that git lists last", (dir) => {
  const id = "P001-A.A";
  pocket(dir, id);
  // the last tree that rev-list lists for HEAD (specs/P001-A.A), its spec.md made executable under the same id
  const last = git(dir, "rev-list", "--objects", "--no-object-names", "--filter=blob:none", "--no-walk", "HEAD", "--").split("\n").at(-1) ?? "";
  const body = catFile(dir, "tree", last), changed = Buffer.from(body.toString("latin1").replace("100644 spec.md", "100755 spec.md"), "latin1");
  rewrite(dir, "tree", last, changed);
  const r = py(dir, ["record", id, "--", cmd(id)]);
  assert.deepEqual([changed.equals(body), r.code, r.out.includes(`does not hash to its id: ${last} (tree)`)], [false, 2, true],
    "record refuses, naming the tree");
});

repoTest("R10 record refuses HEAD's commit rewritten under its own id to name another tree, and names it", (dir) => {
  const id = "P001-A.A", f = `scripts/test/${id}.test.mjs`;
  const { rec } = pocket(dir, id, { body: "assert.equal(1, 2);" });
  assert.equal(rec.code, 1, rec.out);
  // the checkout holds a passing test, staged, and HEAD's commit is rewritten to name that tree: git status stays clean
  put(dir, f, read(dir, f).replace("assert.equal(1, 2);", "assert.equal(1, 1);"));
  git(dir, "add", f);
  const head = git(dir, "rev-parse", "HEAD"), body = catFile(dir, "commit", head);
  rewrite(dir, "commit", head, Buffer.from(body.toString("latin1").replace(/^tree \w+/, `tree ${git(dir, "write-tree")}`), "latin1"));
  const clean = git(dir, "status", "--porcelain");
  const r = py(dir, ["record", id, "--", cmd(id)]);
  // git checks the hash of the commit it peels HEAD to, before sound() would; the refusal gives git's reason
  assert.deepEqual([clean, r.code, r.out.includes(`hash mismatch ${head}`)], ["", 2, true], "record refuses, naming HEAD's commit, rather than run the tree it names");
});

repoTest("R11 update writes six lines at the top of PROGRESS.md, the status line first, with the change since the last update", (dir) => {
  assert.equal(done(dir, "P001-A.A").code, 0);
  const status = first(py(dir, ["status"]).out);
  let r = py(dir, ["update", "--now", "P001-A.B:\n  map", "--blocked", "OA-02\n  waiting", "--next", "P001-A.C\nthen D"]);
  assert.equal(r.code, 0, r.out);
  let md = read(dir, "PROGRESS.md");
  assert.deepEqual(top(md), [status, "Pichhle 3 ghante: yeh pehla update hai", "Abhi chal raha: P001-A.B: map", "Atka hua: OA-02 waiting",
    "Jaanch: 1 random done pocket dobara test kiye: 1/1 pass", "Agla: P001-A.C then D"]);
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
  // a third entry: the two older ones follow it byte for byte, without the comment, each after one blank line
  r = py(dir, ["update"], { PROGRESS_NOW: "2026-12-08T20:10:00+05:30" });
  assert.equal(r.code, 0, r.out);
  const third = read(dir, "PROGRESS.md");
  assert.ok(third.startsWith("## 2026-12-08 20:10 IST\n") && third.endsWith("```\n\n" + md.replace(/^<!-- progress .* -->\n/m, "")), third);
});

repoTest("R11 update refuses a damaged progress comment before writing anything", (dir) => {
  assert.equal(done(dir, "P001-A.A").code, 0);
  assert.equal(py(dir, ["update"]).code, 0);
  rmSync(join(dir, "evidence/P001-A.A/tests/node.xml"));
  commit(dir);
  const md = read(dir, "PROGRESS.md"), csv = ledger(dir);
  const results = [md.replace('"bp":714', '"bp":"x"'), md.replace(/"at":"[^"]*"/, '"at":"14:00 IST"'), md.replace('"total":14,', '"total":14,,'),
    md.replace(',"total":14', ""), md.replace(/("at":"[^"+]*)\+05:30"/, '$1"'), md.replace(/"done":\[[^\]]*\]/, '"done":"P001-A.A"'),
    md.replace('"total":14', '"total":true'), md.replace('"bp":714', '"bp":true'), md.replace(/<!-- progress .* -->/, "<!-- progress [] -->")].map((damaged) => {
    put(dir, "PROGRESS.md", damaged);
    const r = py(dir, ["update"]);
    return [r.code, /PROGRESS\.md/.test(r.out), ledger(dir) === csv, read(dir, "PROGRESS.md") === damaged];
  });
  assert.deepEqual(results, results.map(() => [2, true, true, true]),
    "each damaged comment (a bad number, time, JSON or field, a time without its offset, a done that is not a list, a total or bp that is not a number, "
    + "a comment that is not an object) is refused, and P001-A.A, failing check 2, stays done");
});

repoTest("R11 update refuses a text option that is not UTF-8 before anything is written, and add such a title", (dir) => {
  assert.equal(py(dir, ["update"]).code, 0);
  // P001-A.C marked done with a commit outside the history: update would move it back to doing
  put(dir, "plan/progress.csv", ledger(dir).replace("P001-A.C,Resource budget,todo,", `P001-A.C,Resource budget,done,${"0".repeat(40)}`));
  const md = read(dir, "PROGRESS.md"), csv = ledger(dir);
  const temporary = () => [...readdirSync(dir), ...readdirSync(join(dir, "plan"))].filter((f) => f.endsWith(".tmp"));
  const refused = [["update", "--now"], ["update", "--blocked"], ["update", "--next"], ["add", "P001-A.S4", "--title"]].map((args) => {
    // the last argument ends in byte 0xE9 (Latin-1), which the shell passes as bytes
    const r = spawnSync("sh", ["-c", 'exec python3 "$@" "$(printf "caf\\351")"', "sh", ...argv(dir, args)], { encoding: "utf8", env: { ...baseEnv(), PROGRESS_NOW: AT } });
    return [r.status, r.stderr.includes(`refused: ${args[args.length - 1]?.slice(2)}: not UTF-8 text`), read(dir, "PROGRESS.md") === md, ledger(dir) === csv, temporary()];
  });
  const kept = py(dir, ["update", "--now", "café"], { PROGRESS_NOW: "2026-12-08T17:00:00+05:30" });
  assert.deepEqual({ refused, kept: [kept.code, top(read(dir, "PROGRESS.md"))[2], row(dir, "P001-A.C").split(",")[2]] },
    { refused: refused.map(() => [2, true, true, true, []]), kept: [0, "Abhi chal raha: café", "doing"] },
    "each refusal names its argument and writes nothing: PROGRESS.md and the ledger keep their bytes and no temporary file is left; UTF-8 beyond ASCII is kept");
});

// T077–T079 use this same fixture. No process below runs against the calling checkout.
const linkRefusal = "progress: refused: PROGRESS.md is a symbolic link. Use a regular file.\n";
/** @param {string} dir @param {string} target */
async function refusedReportLink(dir, target) {
  const report = join(dir, "PROGRESS.md"), ledgerPath = join(dir, "plan/progress.csv");
  const before = await stat(ledgerPath);
  await symlink(target, report);
  const { code, out } = await pyAsync(dir, ["update"]);
  assert.deepEqual({ code, out }, { code: 2, out: linkRefusal });
  assert.equal(await readlink(report), target);
  assert.equal((await stat(ledgerPath)).ino, before.ino);
  assert.equal(ledger(dir), LEDGER);
  await assert.rejects(lstat(join(dir, ".git/progress.lock")), { code: "ENOENT" });
  await unlink(report);
}

/** @param {string} dir @param {string} driver */
const runFixture = (dir, driver) =>
  promisify(execFile)("python3", ["-IB", "-c", driver, SCRIPT], { cwd: dir, env: baseEnv() });

/** @param {string} dir */
async function lateReportLink(dir) {
  const before = await stat(join(dir, "plan/progress.csv"));
  const inject = [
    "import os, runpy, sys",
    "progress = runpy.run_path(sys.argv[1])",
    "def recheck(*args):",
    "    os.symlink('other', 'PROGRESS.md')",
    "    return {}, [], []",
    "progress['cmd_update'].__globals__['summarize'] = recheck",
    "sys.argv[1:] = ['--root', '.', 'update']",
    "sys.exit(progress['main']())",
  ];
  await assert.rejects(runFixture(dir, inject.join("\n")), { code: 2, stderr: linkRefusal });
  const report = join(dir, "PROGRESS.md");
  assert.equal(await readlink(report), "other");
  assert.equal((await stat(join(dir, "plan/progress.csv"))).ino, before.ino);
  await unlink(report);
}

/** @param {string} dir */
async function updateAcrossDevices(dir) {
  const root = (await stat(dir)).dev === (await stat("/dev/shm")).dev ? "/tmp" : "/dev/shm";
  const other = await mkdtemp(join(root, "progress-tmp-"));
  try {
    assert.notEqual((await stat(other)).dev, (await stat(dir)).dev);
    const result = await pyAsync(dir, ["update"], {
      env: { TMPDIR: other, PROGRESS_NOW: "2026-12-08T17:00:00+05:30" },
    });
    assert.equal(result.code, 0, result.out);
    assert.deepEqual(await readdir(other), []);
  } finally {
    await rm(other, { recursive: true, force: true });
  }
}

/** @param {string} dir */
async function interruptedReport(dir) {
  const original = read(dir, "PROGRESS.md");
  const inject = [
    "import runpy, sys",
    "from pathlib import Path",
    "from unittest.mock import patch",
    "replace = runpy.run_path(sys.argv[1])['replaced']",
    "with patch('os.replace', side_effect=SystemExit(143)):",
    "    replace(Path('PROGRESS.md'), 'interrupted')",
  ];
  await assert.rejects(runFixture(dir, inject.join("\n")), { code: 143 });
  assert.equal(read(dir, "PROGRESS.md"), original);
  assert.deepEqual((await readdir(dir)).filter((file) => file.endsWith(".tmp")), []);
}

repoTest("R11 update writes PROGRESS.md through a temporary file that os.replace moves into place: its mode is kept, and a write that fails leaves it as it was", async (dir) => {
  const path = join(dir, "PROGRESS.md");
  put(dir, "other", "<!-- progress damaged -->\n");
  await refusedReportLink(dir, "other");
  await refusedReportLink(dir, "missing");
  await assert.rejects(lstat(join(dir, "missing")), { code: "ENOENT" });
  await lateReportLink(dir);
  assert.equal(read(dir, "other"), "<!-- progress damaged -->\n");
  assert.equal(py(dir, ["update"]).code, 0);
  const initial = await stat(path), made = initial.mode & 0o777;
  chmodSync(path, 0o640);
  await updateAcrossDevices(dir);
  const updated = await stat(path), kept = updated.mode & 0o777;
  assert.notEqual(updated.ino, initial.ino, "replace the report instead of copying into it");
  await interruptedReport(dir);
  // older entries past what a write may reach (ulimit -f 64: 32 KiB in dash's 512-byte blocks, 64 KiB in bash's), so the next write
  // fails part way
  const md = read(dir, "PROGRESS.md") + "\n## 2026-12-01 09:00 IST\n" + "an older line\n".repeat(8000);
  put(dir, "PROGRESS.md", md);
  const r = spawnSync("sh", ["-c", 'ulimit -f 64; exec python3 "$@"', "sh", ...argv(dir, ["update"])], { encoding: "utf8", env: { ...baseEnv(), PROGRESS_NOW: "2026-12-08T20:00:00+05:30" } });
  assert.deepEqual({ made, kept, failed: [r.status, read(dir, "PROGRESS.md") === md, readdirSync(dir).filter((f) => f.endsWith(".tmp"))] },
    { made: 0o644, kept: 0o640, failed: [2, true, []] },
    "a new PROGRESS.md is 0644, an existing one keeps its mode, and a write that fails leaves PROGRESS.md as it was and no temporary file");
});

repoTest("R11 update: a pocket marked blocked during the re-check is not counted", async (dir) => {
  // P001-A.A's re-run waits until the test releases it; P001-A.C and P001-A.B are document pockets, verified and never re-run
  const { started, release, hold } = holding(dir);
  const m = done(dir, "P001-A.A", hold);
  assert.equal(m.code, 0, m.out);
  put(dir, "specs/P001-A.C/budget.md", "# Budget\n");
  put(dir, "specs/P001-A.B/map.md", "# Map\n");
  commit(dir);
  for (const id of ["P001-A.C", "P001-A.B"]) assert.equal(py(dir, ["mark", id, "done"]).code, 0);
  rmSync(started, { force: true });
  rmSync(release);
  const update = pyAsync(dir, ["update"]);
  /** @type {(number | null)[]} */
  let codes = [];
  try {
    await waitFor(() => existsSync(started));
    // during the re-check: P001-A.C is marked blocked, P001-A.B todo, and a pocket is added, so the total grows
    codes = [["mark", "P001-A.C", "blocked"], ["mark", "P001-A.B", "todo"], ["add", "P001-A.S4", "--title", "Move the old folders"]].map((args) => py(dir, args).code);
  } finally {
    writeFileSync(release, "");
  }
  const u = await update;
  assert.equal(u.code, 0, u.out);
  const comment = JSON.parse(read(dir, "PROGRESS.md").match(/^<!-- progress (.*) -->$/m)?.[1] ?? "{}");
  const status = first(py(dir, ["status"]).out);
  assert.equal(first(u.out), status, "line 1 equals what status says right after the update");
  assert.deepEqual([codes, first(u.out), comment.bp, comment.total, comment.done], [[0, 0, 0], line("6.66", 1, 15), 666, 15, ["P001-A.A"]],
    "line 1 and the comment count neither P001-A.C (blocked) nor P001-A.B (todo), out of 15 pockets");
  assert.match(row(dir, "P001-A.C"), /,blocked,/);
});

repoTest("R11 update: a forged done item is refused", (dir) => {
  assert.equal(py(dir, ["update"]).code, 0);
  const md = read(dir, "PROGRESS.md"), csv = ledger(dir);
  const results = ['["P001-A.A\\nAgla: forged"]', '["P001-A.A\\n"]', '["anything at all"]', "[5]"].map((items) => {
    const forged = md.replace('"done":[]', `"done":${items}`);
    put(dir, "PROGRESS.md", forged);
    const r = py(dir, ["update"]);
    return [r.code, /PROGRESS\.md/.test(r.out), ledger(dir) === csv, read(dir, "PROGRESS.md") === forged];
  });
  assert.deepEqual(results, results.map(() => [2, true, true, true]),
    "an item with a line break, an id that ends in one, a text that is not an id and a number are each refused before anything is written");
  put(dir, "PROGRESS.md", md.replace('"done":[]', '"done":["P001-A.A"]'));
  const r = py(dir, ["update"]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^Pichhle .* · wapas doing: P001-A\.A$/m, "a list of ids is read");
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

repoTest("R12 a mark made while update re-checks is kept, a new done included, and only the rows update moved back are listed", async (dir) => {
  const started = join(dir, "scratch/rerun-started"), release = join(dir, "scratch/release");
  put(dir, "scratch/release", "");
  // P001-A.A's re-run waits until the test releases it, so the marks below happen during the re-check
  let m = done(dir, "P001-A.A", { head: 'import { existsSync, writeFileSync } from "node:fs";',
    body: `writeFileSync(${JSON.stringify(started)}, ""); for (let i = 0; i < 1200 && !existsSync(${JSON.stringify(release)}); i++) await new Promise((r) => setTimeout(r, 50));` });
  assert.equal(m.code, 0, m.out);
  for (const id of ["P001-A.B", "P002-A.1A"]) { m = done(dir, id); assert.equal(m.code, 0, m.out); }
  // both fail check 2 at HEAD when update reads the ledger
  rmSync(join(dir, "evidence/P001-A.B"), { recursive: true });
  rmSync(join(dir, "evidence/P002-A.1A"), { recursive: true });
  commit(dir);
  rmSync(started);
  rmSync(release);
  const update = pyAsync(dir, ["update"]);
  let fixed = "";
  /** @type {{ code: number | null, out: string, late: boolean }[]} */
  const marks = [];
  try {
    await waitFor(() => existsSync(started));
    // P001-A.B is fixed, recorded and marked done again with a new commit; P002-A.1A leaves done; P001-A.C was never done
    const rec = py(dir, ["record", "P001-A.B", "--", cmd("P001-A.B")]);
    assert.equal(rec.code, 0, rec.out);
    fixed = commit(dir);
    for (const args of [["mark", "P001-A.B", "done"], ["mark", "P002-A.1A", "blocked"], ["mark", "P001-A.C", "blocked"]]) marks.push(await within(pyAsync(dir, args), 30000));
  } finally {
    writeFileSync(release, "");
  }
  const u = await update;
  assert.equal(u.code, 0, u.out);
  assert.deepEqual(marks.map((x) => [x.code, x.late]), [[0, false], [0, false], [0, false]], "no mark waits for the re-run: " + marks.map((x) => x.out).join(""));
  assert.match(row(dir, "P002-A.1A"), /,blocked,/, "P002-A.1A left done during the re-check, so update leaves it alone");
  assert.match(row(dir, "P001-A.C"), /,blocked,$/, "the mark made during the re-check is kept");
  assert.match(row(dir, "P001-A.A"), /,done,/);
  assert.deepEqual([row(dir, "P001-A.B"), u.out.match(/^Jaanch: .*$/m)?.[0]], [`P001-A.B,Map the template,done,${fixed}`, "Jaanch: 1 random done pocket dobara test kiye: 1/1 pass"],
    "the new done, marked during the re-check, is kept; neither P001-A.B nor P002-A.1A was moved back, so neither is listed");
});

repoTest("R12 update: a re-mark with the same commit is judged by the re-check", async (dir) => {
  const { started, release, hold } = holding(dir);
  let m = done(dir, "P001-A.A", hold);
  assert.equal(m.code, 0, m.out);
  m = done(dir, "P001-A.B");
  assert.equal(m.code, 0, m.out);
  const proof = row(dir, "P001-A.B").split(",")[3];
  // a later commit puts a marker into P001-A.B's test file, so it fails check 3 when update reads the ledger
  const f = "scripts/test/P001-A.B.test.mjs", good = read(dir, f);
  put(dir, f, good.replace("\ntest(", `\ntest.${ONLY}(`));
  commit(dir);
  rmSync(started, { force: true });
  rmSync(release);
  const update = pyAsync(dir, ["update"]);
  /** @type {{ code: number | null, out: string }} */
  let again = { code: -1, out: "" };
  try {
    await waitFor(() => existsSync(started));
    // fixed off the proof path and marked done again: mark finds the same proof commit, so the row is as update read it
    put(dir, f, good);
    commit(dir);
    again = py(dir, ["mark", "P001-A.B", "done"]);
  } finally {
    writeFileSync(release, "");
  }
  const u = await update;
  assert.equal(u.code, 0, u.out);
  assert.deepEqual([again.code, row(dir, "P001-A.B"), first(u.out), u.out.match(/^Jaanch: .*$/m)?.[0]],
    [0, `P001-A.B,Map the template,doing,${proof}`, line("7.14", 1, 14), "Jaanch: 1 random done pocket dobara test kiye: 1/1 pass · wapas doing: P001-A.B"],
    "the re-mark cannot be told from no mark: update moves P001-A.B back as it found it at its read, and lists it");
});
