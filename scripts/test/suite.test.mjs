// P001-A.SUITE R1, R2 (Rule 62): scripts/suite.mjs runs a test folder and judges its failures against the known-red list.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const SUITE = join(import.meta.dirname, "..", "suite.mjs");
const HEAD = 'import { test } from "node:test";\nimport assert from "node:assert/strict";\n';
const pass = (name) => `${HEAD}test(${JSON.stringify(name)}, () => {});\n`;
const fail = (name) => `${HEAD}test(${JSON.stringify(name)}, () => assert.equal(1, 2));\n`;
const red = (name, extra = {}) => ({ file: "t/b.test.mjs", test: name, owner: "P007-A02", reason: "unfinished product work", ...extra });
// A throwaway folder with t/<files> and t/known-red.json; the reporter runs there, by default without its build step.
function run(files, list, { flags = ["--no-build"], tsc } = {}) {
  const d = mkdtempSync(join(tmpdir(), "suite-")); mkdirSync(join(d, "t"));
  if (tsc) { mkdirSync(join(d, "node_modules", ".bin"), { recursive: true }); writeFileSync(join(d, "node_modules", ".bin", "tsc"), tsc); chmodSync(join(d, "node_modules", ".bin", "tsc"), 0o755); }
  for (const [f, s] of Object.entries(files)) writeFileSync(join(d, "t", f), s);
  writeFileSync(join(d, "t", "known-red.json"), JSON.stringify(list));
  const e = { ...process.env }; delete e.NODE_TEST_CONTEXT;
  const r = spawnSync(process.execPath, [SUITE, "--dir", "t", "--list", "t/known-red.json", ...flags], { cwd: d, encoding: "utf8", env: e });
  const out = `${r.stdout}${r.stderr}`; let j = {}; try { j = JSON.parse(r.stdout.trim().split("\n").pop()); } catch { /* not JSON: j stays empty */ }
  return { code: r.status, out: JSON.stringify(out.slice(-600)), j, d, raw: out };
}

test("R1 the reporter builds first: tsc -b on the projects the harness reads; no node_modules or a failed build stops it with exit 2 before any test", () => {
  const files = { "a.test.mjs": pass("a ok") };
  const none = run(files, [], { flags: [] }); assert.equal(none.code, 2, none.out); assert.match(none.raw, /run npm ci/); assert.doesNotMatch(none.raw, /ℹ tests/);
  const broken = run(files, [], { flags: [], tsc: "#!/bin/sh\necho planted build error\nexit 1\n" });
  assert.equal(broken.code, 2, broken.out); assert.match(broken.raw, /build failed[\s\S]*planted build error/); assert.doesNotMatch(broken.raw, /ℹ tests/);
  const built = run(files, [], { flags: [], tsc: '#!/bin/sh\necho "$@" > tsc-args.txt\n' });
  assert.equal(built.code, 0, built.out); assert.equal(readFileSync(join(built.d, "tsc-args.txt"), "utf8").trim(), "-b packages/fixtures apps/api apps/issuer");
});

test("R1 R2 a failure not on the known-red list makes the reporter exit 1 and is named; a clean run exits 0", () => {
  const ok = run({ "a.test.mjs": pass("a ok") }, []); assert.equal(ok.code, 0, ok.out); assert.equal(ok.j.suite_ok, true, ok.out);
  const r = run({ "a.test.mjs": pass("a ok"), "b.test.mjs": fail("b breaks") }, []);
  assert.equal(r.code, 1, r.out); assert.equal(r.j.suite_ok, false); assert.deepEqual(r.j.new_failures, ["t/b.test.mjs › b breaks"]);
});

test("R2 a listed failure that still fails is accepted; a listed test that passes, or is in another file, makes the reporter exit 1", () => {
  const still = run({ "a.test.mjs": pass("a ok"), "b.test.mjs": fail("b breaks") }, [red("b breaks")]);
  assert.equal(still.code, 0, still.out); assert.equal(still.j.known_red, 1); assert.deepEqual(still.j.new_failures, []);
  const fixed = run({ "b.test.mjs": pass("b breaks") }, [red("b breaks")]);
  assert.equal(fixed.code, 1, fixed.out); assert.deepEqual(fixed.j.listed_not_failing, ["t/b.test.mjs › b breaks"]);
  const other = run({ "b.test.mjs": pass("b ok"), "c.test.mjs": fail("b breaks") }, [red("b breaks")]);
  assert.equal(other.code, 1, other.out); assert.deepEqual(other.j.new_failures, ["t/c.test.mjs › b breaks"]); assert.deepEqual(other.j.listed_not_failing, ["t/b.test.mjs › b breaks"]);
});

test("R2 the list is refused when an entry lacks its owner or reason, or names a whole file", () => {
  const files = { "b.test.mjs": fail("b breaks") };
  for (const bad of [red("b breaks", { owner: "" }), red("b breaks", { reason: undefined }), red("t/b.test.mjs"), { test: "b breaks", owner: "P007-A02", reason: "x" }]) {
    const r = run(files, [bad]); assert.equal(r.code, 2, `${JSON.stringify(bad)} ${r.out}`); assert.match(r.out, /known-red/);
  }
});

test("R2 a test file that fails to load is a new failure under its file name, and its listed tests count as not failing", () => {
  const crash = 'import { readFileSync } from "node:fs";\nimport { test } from "node:test";\nreadFileSync("absent.env");\ntest("b breaks", () => {});\n';
  const r = run({ "a.test.mjs": pass("a ok"), "b.test.mjs": crash }, [red("b breaks")]);
  assert.equal(r.code, 1, r.out); assert.deepEqual(r.j.new_failures, ["t/b.test.mjs › t/b.test.mjs"]); assert.deepEqual(r.j.listed_not_failing, ["t/b.test.mjs › b breaks"]);
});

test("R2 a skipped or todo test, a timed-out test, a failure whose name cannot be read, or a run with no tests makes the reporter exit 1", () => {
  const skip = run({ "a.test.mjs": `${pass("a ok")}test.skip("later", () => {});\n` }, []); assert.equal(skip.code, 1, skip.out); assert.match(skip.j.problems.join(";"), /skipped 1/);
  const todo = run({ "a.test.mjs": `${pass("a ok")}test.todo("some day");\n` }, []); assert.equal(todo.code, 1, todo.out); assert.match(todo.j.problems.join(";"), /todo 1/);
  const slow = run({ "a.test.mjs": `${HEAD}test("slow", { timeout: 50 }, () => new Promise((ok) => setTimeout(ok, 500)));\n` }, []);
  assert.equal(slow.code, 1, slow.out); assert.deepEqual(slow.j.new_failures, ["t/a.test.mjs › slow"]);
  const none = run({}, []); assert.equal(none.code, 1, none.out); assert.match(none.j.problems.join(";"), /no tests ran/);
  // A name node cannot print on one line is not read; the run must not pass because another, listed failure was read.
  const odd = run({ "b.test.mjs": `${fail("b breaks")}test("two\\nlines", () => assert.fail("planted"));\n` }, [red("b breaks")]);
  assert.equal(odd.code, 1, odd.out); assert.match(odd.j.problems.join(";"), /could not be read by name/);
});
