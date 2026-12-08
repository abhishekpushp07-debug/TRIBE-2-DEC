// P001-A.B (R4): scripts/verify-steps.mjs runs every prerequisite of `make verify` and every `test:` script on its own.
// Each test builds a throwaway git checkout with a small Makefile, a package.json and node test files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const SCRIPT = resolve("scripts/verify-steps.mjs");
const USAGE = /^usage: node scripts\/verify-steps\.mjs --dir <checkout> --out <folder>/m;
// The fixtures skip and mark todo with t.skip() and t.todo(): scripts/suite-check.mjs refuses skip and todo options in
// this repository's own test files, and these strings are fixtures, not tests of this repository.
const PASSING = [
  'import { test } from "node:test";',
  'test("a one", () => {});',
  'test("a two", () => {});',
  'test("a skipped", (t) => { t.skip("fixture"); });',
].join("\n");
const FAILING = [
  'import { test } from "node:test";',
  'import assert from "node:assert/strict";',
  'test("b pass", () => {});',
  'test("b fail", () => { assert.equal(1, 2); });',
  'test("b todo", (t) => { t.todo("fixture"); });',
].join("\n");
// A nested test's diagnostics are printed indented ("  ℹ tests 99" in spec, "    # tests 99" in TAP): never counted.
const DIAGNOSTICS = [
  'import { test } from "node:test";',
  'test("c outer", async (t) => { await t.test("c inner", (t2) => { t2.diagnostic("tests 99"); t2.diagnostic("pass 99"); }); });',
].join("\n");

function git(dir, ...args) {
  const r = spawnSync("git", args, { cwd: dir, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}

// A committed checkout: `rules` are Makefile lines (recipe lines start with a tab); `scripts` go into package.json.
function checkout(rules, scripts = {}, files = {}) {
  const dir = mkdtempSync(join(tmpdir(), "p001b-"));
  writeFileSync(join(dir, "Makefile"), rules.join("\n") + "\n");
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "fixture", private: true, scripts }, null, 1) + "\n");
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text + "\n");
  git(dir, "init", "-q");
  git(dir, "add", "-A");
  git(dir, "-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid", "commit", "-qm", "fixture");
  return dir;
}

const outDir = () => join(mkdtempSync(join(tmpdir(), "p001b-out-")), "out");
const report = (out) => JSON.parse(readFileSync(join(out, "verify-steps.json"), "utf8"));
const step = (rep, name) => rep.steps.find((s) => s.step === name);

// NODE_TEST_CONTEXT is removed so the fixture's own `node --test` runs report as they would outside this test.
function run(...args) {
  assert.ok(existsSync(SCRIPT), "scripts/verify-steps.mjs must exist");
  return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", env: { ...process.env, NODE_TEST_CONTEXT: undefined } });
}

test("R4 every verify target runs in order, a failure does not stop the rest, and each gets a log, an exit code and seconds", () => {
  const dir = checkout([
    "verify: one two three",
    "\t@echo verify-ok",
    "one:",
    "\t@echo one-out; echo one-err >&2; echo one-end",
    "two:",
    "\t@echo two-out; exit 3",
    "three:",
    "\t@echo three-out",
  ]);
  const out = outDir();
  const r = run("--dir", dir, "--out", out);
  assert.equal(r.status, 1, r.stderr);
  const rep = report(out);
  assert.deepEqual(rep.steps.map((s) => [s.step, s.command, s.status, s.exit_code, s.log]), [
    ["one", "make -s one", "passed", 0, "01-one.log"],
    ["two", "make -s two", "failed", 2, "02-two.log"], // make exits 2 when a recipe fails
    ["three", "make -s three", "passed", 0, "03-three.log"],
  ]);
  for (const s of rep.steps) assert.ok(typeof s.seconds === "number" && s.seconds >= 0 && s.seconds < 60, s.step);
  assert.equal(readFileSync(join(out, "01-one.log"), "utf8"), "one-out\none-err\none-end\n");
  assert.match(readFileSync(join(out, "02-two.log"), "utf8"), /^two-out$/m);
  assert.equal(readFileSync(join(out, "03-three.log"), "utf8"), "three-out\n");
  assert.equal(rep.commit, git(dir, "rev-parse", "HEAD"));
  assert.equal(rep.clean, true);
  assert.match(rep.node, /^v\d+\.\d+\.\d+$/);
  const md = readFileSync(join(out, "verify-steps.md"), "utf8");
  assert.ok(md.includes(rep.commit), "the table names the commit");
  assert.match(md, /^\| 02 \| two \| `make -s two` \| failed \| 2 \| [\d.]+ \| {2}\| `02-two\.log` \|$/m);

  writeFileSync(join(dir, "untracked.txt"), "not committed\n");
  const dirty = outDir();
  assert.equal(run("--dir", dir, "--out", dirty).status, 1);
  assert.equal(report(dirty).clean, false);
});

test("R4 test layers run one by one, and node test counts are summed from the spec reporter and from TAP", () => {
  const dir = checkout(["verify: build", "build:", "\t@echo built"], {
    test: "echo the chained script is not a layer; exit 9",
    "test:spec": "node --test --test-reporter=spec a.test.mjs",
    "test:tap": "node --test --test-reporter=tap b.test.mjs",
    "test:both": "node --test --test-reporter=spec a.test.mjs; node --test --test-reporter=tap b.test.mjs",
    lint: "exit 7",
    "test:diagnostics": "node --test --test-reporter=spec c.test.mjs && node --test --test-reporter=tap c.test.mjs",
  }, { "a.test.mjs": PASSING, "b.test.mjs": FAILING, "c.test.mjs": DIAGNOSTICS });
  const out = outDir();
  const r = run("--dir", dir, "--out", out);
  assert.equal(r.status, 1, r.stderr);
  const rep = report(out);
  assert.deepEqual(rep.steps.map((s) => [s.step, s.command, s.status, s.log]), [
    ["build", "make -s build", "passed", "01-build.log"],
    ["test:spec", "npm run -s test:spec", "passed", "02-test-spec.log"],
    ["test:tap", "npm run -s test:tap", "failed", "03-test-tap.log"],
    ["test:both", "npm run -s test:both", "failed", "04-test-both.log"],
    ["test:diagnostics", "npm run -s test:diagnostics", "passed", "05-test-diagnostics.log"],
  ]);
  assert.equal(step(rep, "build").tests, null);
  assert.deepEqual(step(rep, "test:spec").tests, { tests: 3, pass: 2, fail: 0, skipped: 1, todo: 0, cancelled: 0 });
  assert.deepEqual(step(rep, "test:tap").tests, { tests: 3, pass: 1, fail: 1, skipped: 0, todo: 1, cancelled: 0 });
  assert.deepEqual(step(rep, "test:both").tests, { tests: 6, pass: 3, fail: 1, skipped: 1, todo: 1, cancelled: 0 });
  assert.match(readFileSync(join(out, "05-test-diagnostics.log"), "utf8"), /^ +ℹ tests 99$/m);
  assert.deepEqual(step(rep, "test:diagnostics").tests, { tests: 4, pass: 4, fail: 0, skipped: 0, todo: 0, cancelled: 0 });
  assert.match(readFileSync(join(out, "03-test-tap.log"), "utf8"), /^# fail 1$/m);
  const md = readFileSync(join(out, "verify-steps.md"), "utf8");
  assert.match(md, /^\| 04 \| test:both \| `npm run -s test:both` \| failed \| 1 \| [\d.]+ \| 6 tests: 3 pass, 1 fail, 1 skipped, 1 todo, 0 cancelled \| `04-test-both\.log` \|$/m);
});

test("R4 a skipped step is not run and gives its reason, a slow step times out, and Picked up lines are dropped and counted", () => {
  const dir = checkout([
    "verify: root picked slow",
    "root:",
    "\t@touch ran-root",
    "picked:",
    "\t@echo 'Picked up JAVA_TOOL_OPTIONS: -Dfixture=1' >&2; echo kept; echo 'Picked up _JAVA_OPTIONS: -Dfixture=2'",
    "slow:",
    "\t@sleep 3; touch ran-slow",
  ]);
  const out = outDir();
  const started = Date.now();
  const r = run("--dir", dir, "--out", out, "--skip", "root=needs root", "--timeout", "1");
  assert.equal(r.status, 1, r.stderr);
  const rep = report(out);
  assert.equal(rep.timeout_seconds, 1);
  assert.deepEqual(step(rep, "root"), {
    step: "root", command: "make -s root", status: "not run", reason: "needs root",
    exit_code: null, seconds: null, log: null, picked_up_lines: 0, tests: null,
  });
  assert.equal(existsSync(join(dir, "ran-root")), false);
  assert.deepEqual(readdirSync(out).sort(), ["02-picked.log", "03-slow.log", "verify-steps.json", "verify-steps.md"]);
  assert.equal(readFileSync(join(out, "02-picked.log"), "utf8"), "kept\n");
  assert.equal(step(rep, "picked").picked_up_lines, 2);
  assert.equal(step(rep, "picked").status, "passed");
  const slow = step(rep, "slow");
  assert.equal(slow.status, "timed out");
  assert.ok(slow.seconds >= 0.9 && slow.seconds < 2.5, `slow ran ${slow.seconds} s`);
  const md = readFileSync(join(out, "verify-steps.md"), "utf8");
  assert.match(md, /^\| 01 \| root \| `make -s root` \| not run: needs root \| {2}\| {2}\| {2}\| {2}\|$/m);
  assert.match(md, /^\| 03 \| slow \| `make -s slow` \| timed out \| /m);

  // Skipped steps are not failures: with the slow step skipped too, the run exits 0.
  const again = run("--dir", dir, "--out", outDir(), "--skip", "root=needs root", "--skip", "slow=too slow");
  assert.equal(again.status, 0, again.stderr);
  // The slow step's children were stopped with it: `touch ran-slow` never ran.
  spawnSync("sleep", [String(Math.max(0, 4 - (Date.now() - started) / 1000))]);
  assert.equal(existsSync(join(dir, "ran-slow")), false);
});

test("R4 bad flags, a missing --dir or --out, and a Makefile without verify exit 2 with a usage line", () => {
  const good = checkout(["verify: one", "one:", "\t@echo one"]);
  const noVerify = checkout(["build:", "\t@echo built"]);
  const used = outDir();
  mkdirSync(used, { recursive: true });
  writeFileSync(join(used, "old.log"), "an earlier run\n");
  const cases = [
    ["--dir", good, "--out", outDir(), "--bogus"],
    ["--out", outDir()],
    ["--dir", good],
    ["--dir", noVerify, "--out", outDir()],
    ["--dir", join(good, "missing"), "--out", outDir()],
    ["--dir", good, "--out", outDir(), "--skip", "one"],
    ["--dir", good, "--out", outDir(), "--skip", "=a reason"],
    ["--dir", good, "--out", outDir(), "--skip", "nosuch=a typo must not run the real step"],
    ["--dir", good, "--out", outDir(), "--timeout", "0"],
    ["--dir", good, "--out", outDir(), "--timeout", "soon"],
    ["--dir", good, "--out", used],
  ];
  for (const args of cases) {
    const r = run(...args);
    assert.equal(r.status, 2, `${args.join(" ")}: ${r.stderr}`);
    assert.match(r.stderr, USAGE, args.join(" "));
    const out = args[args.indexOf("--out") + 1];
    if (args.includes("--out") && out !== used) assert.equal(existsSync(out), false, `${args.join(" ")} wrote ${out}`);
  }
  assert.deepEqual(readdirSync(used), ["old.log"]);
});
