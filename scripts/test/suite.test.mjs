// P001-A.SUITE R1, R2, F1–F3, F5, F6, G2–G4 (Rule 62): scripts/suite.mjs runs a test folder and judges it from node's own test
// events against the known-red list and the expected test names.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const ROOT = join(import.meta.dirname, "..", ".."), SUITE = join(ROOT, "scripts", "suite.mjs");
const HEAD = 'import { test, describe, it, after } from "node:test";\nimport assert from "node:assert/strict";\n';
const pass = (name) => `${HEAD}test(${JSON.stringify(name)}, () => {});\n`;
const fail = (name) => `${HEAD}test(${JSON.stringify(name)}, () => assert.equal(1, 2));\n`;
const red = (name, extra = {}) => ({ file: "t/b.test.mjs", test: name, owner: "P007-A02", reason: "unfinished product work", expect: "1 !== 2", ...extra });
// A throwaway folder with t/<files>, t/known-red.json (a list, or its raw text) and, when given, t/test-names.json; the reporter
// runs there without its build step, and writes the names itself (--write-names) unless the test gives them. env() may set any
// variable, NODE_TEST_CONTEXT too; dir() names the test folder as the reporter is given it.
function run(files, list, { flags, names, tsc, root = {}, env = () => ({}), dir = () => "t" } = {}) {
  const d = mkdtempSync(join(tmpdir(), "suite-")); mkdirSync(join(d, "t"));
  if (tsc) { mkdirSync(join(d, "node_modules", ".bin"), { recursive: true }); writeFileSync(join(d, "node_modules", ".bin", "tsc"), tsc); chmodSync(join(d, "node_modules", ".bin", "tsc"), 0o755); }
  for (const [f, s] of Object.entries(files)) writeFileSync(join(d, "t", f), s);
  for (const [f, s] of Object.entries(root)) writeFileSync(join(d, f), s);
  writeFileSync(join(d, "t", "known-red.json"), typeof list === "string" ? list : JSON.stringify(list));
  if (names) writeFileSync(join(d, "t", "test-names.json"), JSON.stringify(names));
  const e = { ...process.env }; delete e.NODE_TEST_CONTEXT; Object.assign(e, env(d));
  const r = spawnSync(process.execPath, [SUITE, "--dir", dir(d), ...(flags ?? (names ? ["--no-build"] : ["--no-build", "--write-names"]))], { cwd: d, encoding: "utf8", env: e, maxBuffer: 64 << 20 });
  const out = `${r.stdout}${r.stderr}`; let j = {}; try { j = JSON.parse(r.stdout.trim().split("\n").pop()); } catch { /* not JSON: j stays empty */ }
  return { code: r.status, out: JSON.stringify(out.slice(-600)), j, d, raw: out, problems: (j.problems ?? []).join("\n") };
}

test("R1 the reporter builds first: tsc -b on the projects the harness reads; no node_modules or a failed build stops it with exit 2 before any test", () => {
  const files = { "a.test.mjs": pass("a ok") };
  const none = run(files, [], { flags: [] }); assert.equal(none.code, 2, none.out); assert.match(none.raw, /run npm ci/); assert.doesNotMatch(none.raw, /ℹ tests/);
  const broken = run(files, [], { flags: [], tsc: "#!/bin/sh\necho planted build error\nexit 1\n" });
  assert.equal(broken.code, 2, broken.out); assert.match(broken.raw, /build failed[\s\S]*planted build error/); assert.doesNotMatch(broken.raw, /ℹ tests/);
  // Version 3: tsc's other failure code, and a tsc killed by a signal (no exit code), stop it too.
  for (const stub of ["#!/bin/sh\nexit 2\n", "#!/bin/sh\nkill -KILL $$\n"]) {
    const other = run(files, [], { flags: [], tsc: stub }); assert.equal(other.code, 2, `${stub} ${other.out}`); assert.match(other.raw, /build failed/); assert.doesNotMatch(other.raw, /ℹ tests/);
  }
  const built = run(files, [], { flags: ["--write-names"], tsc: '#!/bin/sh\necho "$@" > tsc-args.txt\n' });
  assert.equal(built.code, 0, built.out); assert.equal(readFileSync(join(built.d, "tsc-args.txt"), "utf8").trim(), "-b packages/fixtures apps/api apps/issuer");
});

test("R1 R2 a failure not on the known-red list makes the reporter exit 1 and is named; a clean run exits 0", () => {
  // Version 3: the spec output is printed for people, the counts are right, and the events' temporary folder is removed.
  const ok = run({ "a.test.mjs": pass("a ok") }, [], { env: (d) => { mkdirSync(join(d, "tmp")); return { TMPDIR: join(d, "tmp") }; } });
  assert.equal(ok.code, 0, ok.out); assert.equal(ok.j.suite_ok, true, ok.out); assert.match(ok.raw, /^✔ a ok \(/m, ok.out);
  assert.deepEqual([ok.j.tests, ok.j.pass, ok.j.fail], [1, 1, 0], ok.out); assert.deepEqual(readdirSync(join(ok.d, "tmp")), [], "no temporary folder is left");
  const r = run({ "a.test.mjs": pass("a ok"), "b.test.mjs": fail("b breaks") }, []);
  assert.equal(r.code, 1, r.out); assert.equal(r.j.suite_ok, false); assert.deepEqual(r.j.new_failures, ["t/b.test.mjs › b breaks"]); assert.match(r.problems, /^new failure: t\/b\.test\.mjs › b breaks$/m);
});

test("R2 a listed failure that still fails is accepted; a listed test that passes, or is in another file, makes the reporter exit 1", () => {
  const still = run({ "a.test.mjs": pass("a ok"), "b.test.mjs": fail("b breaks") }, [red("b breaks")]);
  assert.equal(still.code, 0, still.out); assert.equal(still.j.known_red, 1); assert.deepEqual(still.j.new_failures, []);
  assert.deepEqual([still.j.tests, still.j.pass, still.j.fail], [2, 1, 1], still.out);
  const dotted = run({ "b.test.mjs": fail("b breaks") }, [red("b breaks", { file: "./t/b.test.mjs" })]); assert.equal(dotted.code, 0, dotted.out);
  const fixed = run({ "b.test.mjs": pass("b breaks") }, [red("b breaks")]);
  assert.equal(fixed.code, 1, fixed.out); assert.deepEqual(fixed.j.listed_not_failing, ["t/b.test.mjs › b breaks"]); assert.equal(fixed.j.known_red, 1);
  const other = run({ "b.test.mjs": pass("b ok"), "c.test.mjs": fail("b breaks") }, [red("b breaks")]);
  assert.equal(other.code, 1, other.out); assert.deepEqual(other.j.new_failures, ["t/c.test.mjs › b breaks"]); assert.deepEqual(other.j.listed_not_failing, ["t/b.test.mjs › b breaks"]);
});

test("R2 F3 the list is refused when an entry lacks its owner, reason or expected message, or names a whole file", () => {
  const files = { "b.test.mjs": fail("b breaks") };
  for (const bad of [red("b breaks", { owner: "" }), red("b breaks", { reason: undefined }), red("b breaks", { expect: undefined }), red("b breaks", { expect: " " }), red("t/b.test.mjs"), { test: "b breaks", owner: "P007-A02", reason: "x", expect: "x" },
    red("b breaks", { test: undefined }), red("b breaks", { owner: 7 }), red("./t/b.test.mjs")]) {
    const r = run(files, [bad]); assert.equal(r.code, 2, `${JSON.stringify(bad)} ${r.out}`); assert.match(r.out, /known-red/);
  }
  // Version 3: a list that is not JSON, or not an array, is refused too.
  for (const bad of ["[{", "{}"]) { const r = run(files, bad); assert.equal(r.code, 2, `${bad} ${r.out}`); assert.match(r.out, /known-red/); }
});

test("R2 a test file that fails to load is a new failure under its file name, and its listed tests count as not failing", () => {
  const crash = 'import { readFileSync } from "node:fs";\nimport { test } from "node:test";\nreadFileSync("absent.env");\ntest("b breaks", () => {});\n';
  const r = run({ "a.test.mjs": pass("a ok"), "b.test.mjs": crash }, [red("b breaks")]);
  assert.equal(r.code, 1, r.out); assert.deepEqual(r.j.new_failures, ["t/b.test.mjs › t/b.test.mjs"]); assert.deepEqual(r.j.listed_not_failing, ["t/b.test.mjs › b breaks"]);
  // Version 3: node names a file's own failure by the path it was given; given an absolute folder, it is still the file.
  const abs = run({ "a.test.mjs": pass("a ok"), "b.test.mjs": crash }, [red("b breaks")], { dir: (d) => join(d, "t") });
  assert.equal(abs.code, 1, abs.out); assert.deepEqual(abs.j.new_failures, ["t/b.test.mjs › t/b.test.mjs"], abs.out);
});

test("R2 a skipped or todo test, a timed-out test, a failure with a line break in its name, or a run with no tests makes the reporter exit 1", () => {
  const skip = run({ "a.test.mjs": `${pass("a ok")}test.skip("later", () => {});\n` }, []); assert.equal(skip.code, 1, skip.out); assert.match(skip.problems, /^skipped: t\/a\.test\.mjs › later$/m);
  assert.equal(skip.j.pass, 1, skip.out);
  // Version 3: a todo test that fails is a todo, not a new failure (node exits 0 for it).
  const todofail = run({ "a.test.mjs": `${pass("a ok")}test.todo("fails later", () => assert.equal(1, 2));\n` }, []);
  assert.equal(todofail.code, 1, todofail.out); assert.deepEqual(todofail.j.problems, ["todo: t/a.test.mjs › fails later"], todofail.out);
  const todo = run({ "a.test.mjs": `${pass("a ok")}test.todo("some day");\n` }, []); assert.equal(todo.code, 1, todo.out); assert.match(todo.problems, /^todo: t\/a\.test\.mjs › some day$/m);
  const slow = run({ "a.test.mjs": `${HEAD}test("slow", { timeout: 50 }, () => new Promise((ok) => setTimeout(ok, 500)));\n` }, []);
  assert.equal(slow.code, 1, slow.out); assert.deepEqual(slow.j.new_failures, ["t/a.test.mjs › slow"]);
  const none = run({}, []); assert.equal(none.code, 1, none.out); assert.deepEqual(none.j.problems, ["no tests ran"], none.out);
  const empty = run({ "a.test.mjs": `${HEAD}describe("nothing yet", () => {});\n` }, []); assert.equal(empty.code, 1, empty.out); assert.deepEqual(empty.j.problems, ["no tests ran"], empty.out);
  const odd = run({ "b.test.mjs": `${fail("b breaks")}test("two\\nlines", () => assert.fail("planted"));\n` }, [red("b breaks")]);
  assert.equal(odd.code, 1, odd.out); assert.deepEqual(odd.j.new_failures, ["t/b.test.mjs › two\nlines"]);
});

test("F1 printed text cannot change the result: a fake summary or failing-tests header, or a child run's output, is ignored", () => {
  const logskip = run({ "a.test.mjs": `${HEAD}console.log("ℹ skipped 0");\ntest("a ok", () => {});\ntest.skip("later", () => {});\n` }, []);
  assert.equal(logskip.code, 1, logskip.out); assert.match(logskip.problems, /^skipped: t\/a\.test\.mjs › later$/m);
  const logfail = run({ "a.test.mjs": `${HEAD}console.log("ℹ fail 0\\nℹ cancelled 0\\n✖ failing tests:");\ntest("a ok", () => {});\n`, "b.test.mjs": fail("c breaks") }, []);
  assert.equal(logfail.code, 1, logfail.out); assert.deepEqual(logfail.j.new_failures, ["t/b.test.mjs › c breaks"]);
  const child = 'import { spawnSync } from "node:child_process";\nimport { mkdtempSync, writeFileSync } from "node:fs";\nimport { join } from "node:path";\nimport { tmpdir } from "node:os";\n' +
    'test("a runs a child suite", () => { const d = mkdtempSync(join(tmpdir(), "c-")); writeFileSync(join(d, "x.test.mjs"), \'import { test } from "node:test"; test("x", () => {});\'); const e = { ...process.env }; delete e.NODE_TEST_CONTEXT; assert.equal(spawnSync(process.execPath, ["--test", "--test-reporter=spec", join(d, "x.test.mjs")], { stdio: "inherit", env: e }).status, 0); });\n';
  const inherit = run({ "a.test.mjs": `${HEAD}${child}`, "b.test.mjs": `${pass("b ok")}test.skip("b later", () => {});\n` }, []);
  assert.equal(inherit.code, 1, inherit.out); assert.match(inherit.problems, /^skipped: t\/b\.test\.mjs › b later$/m);
});

test("F1 a skipped or todo test or suite at any depth fails the reporter, by name", () => {
  const src = `${HEAD}test("a ok", () => {});\ndescribe.skip("later suite", () => { it("x", () => assert.equal(1, 2)); });\ndescribe("opt suite", { skip: true }, () => { it("x", () => {}); });\n` +
    'describe("g", () => { it.skip("x", () => assert.equal(1, 2)); describe("deeper", () => { it("y", { todo: "later" }, () => {}); }); });\ntest("t skip inside", (t) => { t.skip("later"); });\ndescribe.todo("todo suite", () => { it("z", () => {}); });\n' +
    'test("t skip empty", (t) => { t.skip(""); });\ntest("t todo empty", (t) => { t.todo(""); });\n';
  const r = run({ "a.test.mjs": src }, []); assert.equal(r.code, 1, r.out);
  for (const p of ["skipped: t/a.test.mjs › later suite", "skipped: t/a.test.mjs › opt suite", "skipped: t/a.test.mjs › g › x", "todo: t/a.test.mjs › g › deeper › y", "skipped: t/a.test.mjs › t skip inside", "todo: t/a.test.mjs › todo suite", "skipped: t/a.test.mjs › t skip empty", "todo: t/a.test.mjs › t todo empty"]) assert.ok(r.j.problems.includes(p), `${p} ${r.out}`);
});

test("F1 tests are keyed by file and full path: a same-named failure under another describe or parent test is new", () => {
  const dup = `${HEAD}describe("old part", () => { test("returns the total", () => assert.equal(1, 2)); });\ndescribe("new part", () => { test("returns the total", () => assert.equal("new", "regression")); });\n`;
  const r = run({ "b.test.mjs": dup }, [red("old part › returns the total")]);
  assert.equal(r.code, 1, r.out); assert.deepEqual(r.j.new_failures, ["t/b.test.mjs › new part › returns the total"]);
  const sub = `${fail("b breaks")}test("p", async (t) => { await t.test("b breaks", () => assert.equal(5, 6)); });\n`;
  const s = run({ "b.test.mjs": sub }, [red("b breaks")]); assert.equal(s.code, 1, s.out); assert.ok(s.j.new_failures.includes("t/b.test.mjs › p › b breaks"), s.out);
});

test("F1 a failing parent test or suite hook is a failure by name, even when its children pass", () => {
  const src = `${HEAD}test("parent", async (t) => { await t.test("child ok", () => {}); assert.fail("parent body fails"); });\ndescribe("hooked", () => { after(() => { throw new Error("after hook fails"); }); it("h ok", () => {}); });\n`;
  const r = run({ "b.test.mjs": src }, []); assert.equal(r.code, 1, r.out); assert.deepEqual(r.j.new_failures.sort(), ["t/b.test.mjs › hooked", "t/b.test.mjs › parent"]);
});

test("F1 node's non-zero exit with no known-red failure to explain it fails the reporter", () => {
  // The runner (not the test files) is made to exit 3 after every test passed: nothing in the events explains it.
  const preload = 'if (process.execArgv.includes("--test") && !process.env.NODE_TEST_CONTEXT) process.on("exit", () => { process.exitCode = 3; });\n';
  const r = run({ "a.test.mjs": pass("a ok") }, [], { root: { "exit3.cjs": preload }, env: (d) => ({ NODE_OPTIONS: `--require=${join(d, "exit3.cjs")}` }) });
  assert.equal(r.code, 1, r.out); assert.match(r.problems, /node exited 3/);
});

test("F2 a listed name that did not run fails (a test that calls process.exit(0) hides the rest), and so does a name that is not listed", () => {
  const exit0 = run({ "b.test.mjs": `${HEAD}test("b ok", () => { process.exit(0); });\ntest("c breaks", () => assert.equal(1, 2));\n` }, [], { names: { "t/b.test.mjs": ["b ok", "c breaks"] } });
  assert.equal(exit0.code, 1, exit0.out); assert.match(exit0.problems, /^did not run: t\/b\.test\.mjs › c breaks$/m);
  const added = run({ "a.test.mjs": `${pass("a ok")}test("a new", () => {});\n` }, [], { names: { "t/a.test.mjs": ["a ok"] } });
  assert.equal(added.code, 1, added.out); assert.match(added.problems, /^not in test-names\.json: t\/a\.test\.mjs › a new$/m);
  const same = run({ "a.test.mjs": `${pass("a ok")}test("a new", () => {});\n` }, [], { names: { "t/a.test.mjs": ["a new", "a ok"] } }); assert.equal(same.code, 0, same.out);
  // Version 3: a whole file that is not listed fails by each name; a helper module beside the tests is not a test file.
  const unlisted = run({ "a.test.mjs": pass("a ok"), "b.test.mjs": pass("b ok") }, [], { names: { "t/a.test.mjs": ["a ok"] } });
  assert.equal(unlisted.code, 1, unlisted.out); assert.deepEqual(unlisted.j.problems, ["not in test-names.json: t/b.test.mjs › b ok"], unlisted.out);
  const helper = run({ "a.test.mjs": pass("a ok"), "helper.mjs": "export const x = 1;\n" }, [], { names: { "t/a.test.mjs": ["a ok"] } }); assert.equal(helper.code, 0, helper.out);
  const missing = run({ "a.test.mjs": pass("a ok") }, [], { flags: ["--no-build"] }); assert.equal(missing.code, 2, missing.out); assert.match(missing.raw, /test-names\.json/);
});

test("F2 --write-names writes each file's sorted full names", () => {
  const r = run({ "a.test.mjs": `${HEAD}test("z", () => {});\ndescribe("g", () => { it("y", () => {}); });\ntest("a", () => {});\n`, "b.test.mjs": pass("b1") }, []);
  const f = join(r.d, "t", "test-names.json"); assert.ok(existsSync(f), `--write-names wrote t/test-names.json ${r.out}`); assert.equal(r.code, 0, r.out);
  assert.deepEqual(JSON.parse(readFileSync(f, "utf8")), { "t/a.test.mjs": ["a", "g › y", "z"], "t/b.test.mjs": ["b1"] });
  assert.equal(readFileSync(f, "utf8"), '{\n "t/a.test.mjs": [\n  "a",\n  "g › y",\n  "z"\n ],\n "t/b.test.mjs": [\n  "b1"\n ]\n}\n', "one-space indent, a final line break");
});

test("F3 a known-red entry names its expected failure: the same test failing with another message is new, also beside a same-named failure with the expected message", () => {
  const other = run({ "b.test.mjs": `${HEAD}test("b breaks", () => assert.equal("new", "regression"));\n` }, [red("b breaks")]);
  assert.equal(other.code, 1, other.out); assert.deepEqual(other.j.new_failures, ["t/b.test.mjs › b breaks"]); assert.deepEqual(other.j.listed_not_failing, ["t/b.test.mjs › b breaks"]);
  const dup = run({ "b.test.mjs": `${fail("b breaks")}test("b breaks", () => assert.equal("new", "regression"));\n` }, [red("b breaks")]);
  assert.equal(dup.code, 1, dup.out); assert.deepEqual(dup.j.new_failures, ["t/b.test.mjs › b breaks"]); assert.deepEqual(dup.j.listed_not_failing, []);
});

// S3 (last check of version 3): node gives a test that fails through its before hook the message "failed running before
// hook"; the hook's own text is only in the cause, so the reporter must read the cause.
test("F3 a known-red test that fails through its before hook is judged by the hook's own message, not node's wrapper", () => {
  const body = `${HEAD.replace("after }", "after, before }")}before(() => { throw new Error("preview not running"); });\ntest("b breaks", () => {});\n`;
  const r = run({ "b.test.mjs": body }, [red("b breaks", { expect: "preview not running" })]);
  assert.equal(r.code, 0, r.out); assert.deepEqual(r.j.new_failures, [], r.out); assert.deepEqual(r.j.listed_not_failing, [], r.out);
  const wrapper = run({ "b.test.mjs": body }, [red("b breaks", { expect: "before hook" })]);
  assert.equal(wrapper.code, 1, wrapper.out); assert.deepEqual(wrapper.j.new_failures, ["t/b.test.mjs › b breaks"], wrapper.out);
});

test("F5 every failure is read: of two failures in one file, only the first listed, the second is new", () => {
  const r = run({ "b.test.mjs": `${fail("b breaks")}test("b also breaks", () => assert.equal(3, 4));\n` }, [red("b breaks")]);
  assert.equal(r.code, 1, r.out); assert.deepEqual(r.j.new_failures, ["t/b.test.mjs › b also breaks"]);
});

test("F6 make test runs the harness layer through the reporter: npm run -s test:harness is node scripts/suite.mjs", () => {
  assert.equal(JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).scripts["test:harness"], "node scripts/suite.mjs");
  assert.match(readFileSync(join(ROOT, "Makefile"), "utf8").match(/^test:\n\t(.*)$/m)?.[1] ?? "", /npm run -s test:harness\b/);
});

// G1 to G4 (fix check of c556aa8..f9bf2d0).
const preload = (body) => ({ root: { "pre.cjs": `if (process.execArgv.includes("--test") && !process.env.NODE_TEST_CONTEXT) process.on("exit", () => { ${body} });\n` }, env: (d) => ({ NODE_OPTIONS: `--require=${join(d, "pre.cjs")}` }) });

test("G2 a known-red failure explains only node's exit code 1, and only when every failure is known: exit 3, or exit 1 beside a new failure, fails the reporter", () => {
  const three = run({ "b.test.mjs": `${fail("b breaks")}test("ok", () => {});\n` }, [red("b breaks")], preload("process.exitCode = 3;"));
  assert.equal(three.code, 1, three.out); assert.deepEqual(three.j.new_failures, [], three.out); assert.match(three.problems, /node exited 3/);
  const mixed = run({ "b.test.mjs": `${fail("b breaks")}test("b also breaks", () => assert.equal(3, 4));\n` }, [red("b breaks")]);
  assert.equal(mixed.code, 1, mixed.out); assert.match(mixed.problems, /node exited 1/);
  const known = run({ "b.test.mjs": `${fail("b breaks")}test("ok", () => {});\n` }, [red("b breaks")]); assert.equal(known.code, 0, known.out);
  // Version 3: exit 1 with no failure at all is not explained either.
  const one = run({ "a.test.mjs": pass("a ok") }, [], preload("process.exitCode = 1;")); assert.equal(one.code, 1, one.out); assert.match(one.problems, /node exited 1/);
});

test("G3 a full test path occurs at most once: a repeated path fails even when each failure matches the known-red entry, --write-names writes it once, and a names file listing a path twice is refused", () => {
  const same = run({ "b.test.mjs": `${fail("b breaks")}test("b breaks", () => assert.equal(1, 2));\n` }, [red("b breaks")]);
  assert.equal(same.code, 1, same.out); assert.match(same.problems, /^repeated full path.*: t\/b\.test\.mjs › b breaks$/m);
  assert.deepEqual(JSON.parse(readFileSync(join(same.d, "t", "test-names.json"), "utf8")), { "t/b.test.mjs": ["b breaks"] });
  const joined = run({ "b.test.mjs": `${HEAD}describe("old", () => { it("t", () => assert.equal(1, 2)); });\ntest("old › t", () => assert.equal(1, 2));\n` }, [red("old › t")]);
  assert.equal(joined.code, 1, joined.out); assert.match(joined.problems, /^repeated full path.*: t\/b\.test\.mjs › old › t$/m);
  const suites = run({ "a.test.mjs": `${HEAD}describe("g", () => { it("x", () => {}); });\ndescribe("g", () => { it("y", () => {}); });\n` }, []);
  assert.equal(suites.code, 1, suites.out); assert.match(suites.problems, /^repeated full path.*: t\/a\.test\.mjs › g$/m);
  const twice = run({ "a.test.mjs": pass("a ok") }, [], { names: { "t/a.test.mjs": ["a ok", "a ok"] } });
  assert.equal(twice.code, 2, twice.out); assert.match(twice.raw, /lists? a path twice.*t\/a\.test\.mjs › a ok/);
});

test("G4 a test file deleted while its names are still listed gives \"did not run\" for each of its names", () => {
  const r = run({ "a.test.mjs": pass("a ok") }, [], { names: { "t/a.test.mjs": ["a ok"], "t/gone.test.mjs": ["g › g2", "g1"] } });
  assert.equal(r.code, 1, r.out); assert.deepEqual(r.j.problems, ["did not run: t/gone.test.mjs › g › g2", "did not run: t/gone.test.mjs › g1"]);
});

test("G4 a runner killed by a signal fails the reporter, even when every failure is known-red", () => {
  const r = run({ "b.test.mjs": `${fail("b breaks")}test("ok", () => {});\n` }, [red("b breaks")], preload('process.kill(process.pid, "SIGKILL");'));
  assert.equal(r.code, 1, r.out); assert.match(r.problems, /node exited SIGKILL/);
});

// Version 3 (the defect list of the reporter): an option, the caller's environment and a long output change nothing.
test("V3 --list and --names name other files than the folder's", () => {
  const r = run({ "b.test.mjs": fail("b breaks"), "other-red.json": JSON.stringify([red("b breaks")]), "other-names.json": JSON.stringify({ "t/b.test.mjs": ["b breaks"] }) }, [],
    { flags: ["--no-build", "--list", "t/other-red.json", "--names", "t/other-names.json"] });
  assert.equal(r.code, 0, r.out); assert.equal(r.j.known_red, 1, r.out);
});

test("V3 the reporter runs its own test run when it is started inside another (NODE_TEST_CONTEXT set)", () => {
  const r = run({ "a.test.mjs": pass("a ok") }, [], { env: () => ({ NODE_TEST_CONTEXT: "child-v8" }) });
  assert.equal(r.code, 0, r.out); assert.equal(r.j.tests, 1, r.out);
});

// process.exit() drops what a pipe has not taken yet: the reporter's output and its JSON line must reach a pipe whole.
test("V3 a run that prints more than a mebibyte is read whole and printed whole through a pipe, its JSON line last, and judged as usual", () => {
  const r = run({ "a.test.mjs": `${HEAD}test("loud", () => { process.stdout.write("x".repeat(2 << 20)); });\n` }, []);
  assert.equal(r.code, 0, r.out); assert.ok(r.raw.length > 2 << 20, `${r.raw.length} characters`); assert.equal(r.j.tests, 1, r.out);
});
