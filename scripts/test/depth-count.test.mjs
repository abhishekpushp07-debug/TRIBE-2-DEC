// D-246: a pocket is counted by a program, from the tests its lane names and the output of one run of the joined tree.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const TOOL = join(import.meta.dirname, "..", "..", "plan", "tools", "depth.py");
const root = mkdtempSync(join(tmpdir(), "depth-count-"));
after(() => {
  rmSync(root, { recursive: true });
});

/** @param {string} path @param {string} text */
function put(path, text) {
  mkdirSync(join(root, path, ".."), { recursive: true });
  writeFileSync(join(root, path), text);
}
/** @param {...string} args */
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
/** @param {...string} args */
const depth = (...args) =>
  spawnSync("python3", ["plan/tools/depth.py", ...args], { cwd: root, encoding: "utf8" });
/** The pockets marked done, each with its commit. */
const marked = () =>
  readFileSync(join(root, "plan/depth/pockets.csv"), "utf8")
    .split("\n")
    .filter((line) => line.includes(",done,"))
    .map((line) => line.replace(/,.*,/, " "));

const ids = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `VD-900.0${n}`);
cpSync(TOOL, join(root, "plan/tools/depth.py"), { recursive: true });
put("plan/depth/parameters.csv", "no,parameter\n1,Start\n");
put("plan/depth/checks.csv", "id,parameter,points,true_when,measured,reach\n");
put(
  "plan/depth/pockets.csv",
  "id,what,proof,checks,needs,where,risk,reuses,status,commit\n" +
    ids.map((id) => `${id},w,p,,,x,normal,,todo,`).join("\n") +
    "\n",
);
put("a.test.mjs", "");
put("A.kt", "");
put("bench.csv", "row,value,verdict\nfast,12,ok\nslow,90,no\n");
put(
  "plan/depth/proofs/one.csv",
  `id,file,test,open
VD-900.01,a.test.mjs,"a door opens, once",
VD-900.01,a.test.mjs,a door closes,
VD-900.02,a.test.mjs,a door closes,
VD-900.02,a.test.mjs,a door that fails,
VD-900.03,a.test.mjs,a door closes,the phone part: needs a phone
VD-900.04,bench.csv,fast,
VD-900.05,bench.csv,slow,
VD-900.06,A.kt,a key turns,
VD-900.07,a.test.mjs,green here and red there,
`,
);
put(
  "logs/one.log",
  "✔ a door opens, once (1.5ms)\n  ✔ a door closes (2ms)\n✖ a door that fails (3ms)\n✔ green here and red there (1ms)\n﹣ skipped one (1ms) # SKIP\n",
);
put("logs/two.log", "✖ green here and red there (1ms)\n");
put(
  "logs/TEST-A.xml",
  '<testsuite><testcase name="a key turns" classname="A"/><testcase name="b" classname="A"><failure/></testcase></testsuite>',
);
git("init", "-q");
git("add", ".");
git("-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-qm", "x");

test("only pockets whose every named test passed in the run, with nothing open, are counted", () => {
  const run = depth("count", "logs/one.log", "logs/two.log", "logs/TEST-A.xml");
  assert.equal(run.status, 0, run.stderr);
  const head = git("rev-parse", "HEAD");
  assert.deepEqual(marked(), [`VD-900.01 ${head}`, `VD-900.04 ${head}`, `VD-900.06 ${head}`]);
  assert.match(run.stdout, /3 pockets counted, 3 of them new/);
  assert.match(run.stdout, /VD-900\.02 .*a door that fails/);
  assert.match(run.stdout, /VD-900\.03 .*the phone part: needs a phone/);
});

test("a second run counts nothing twice, and a run without a pocket's test takes nothing back", () => {
  const before = readFileSync(join(root, "plan/depth/pockets.csv"), "utf8");
  const run = depth("count", "logs/two.log");
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /1 pockets counted, 0 of them new/);
  assert.equal(readFileSync(join(root, "plan/depth/pockets.csv"), "utf8"), before);
});

test("a builder's sheet says under each pocket which tests show it and what is still open", () => {
  const sheet = depth("unit", "VD-900").stdout.split("\n");
  const under = (/** @type {string} */ id) => {
    const from = sheet.findIndex((line) => line.startsWith(id)) + 1;
    return sheet.slice(
      from,
      sheet.findIndex((line, i) => i >= from && !line.startsWith("    ")),
    );
  };
  assert.deepEqual(under("VD-900.02").slice(-2), [
    "    shown: a.test.mjs: a door closes",
    "    shown: a.test.mjs: a door that fails",
  ]);
  assert.deepEqual(under("VD-900.03").slice(-1), ["    open: the phone part: needs a phone"]);
  assert.equal(under("VD-900.08").length, 2);
});

test("the rules of a book unit that a pocket names are printed, and an unknown one is named", () => {
  put("plan/depth/books.json", '{"T15": {"title": "Reports", "rules": ["one", "two"]}}');
  const run = depth("book", "T15", "Z99");
  assert.equal(run.stdout, "T15 Reports\nrules:\n- one\n- two\n\nZ99 has no rules here\n\n");
});

test("the plan's check names a proof of an unknown pocket, of no file, and one that says nothing", () => {
  put(
    "plan/depth/proofs/two.csv",
    "id,file,test,open\nVD-999.01,a.test.mjs,x,\nVD-900.08,gone.mjs,x,\nVD-900.08,,,\n",
  );
  const run = depth("check");
  assert.equal(run.status, 1);
  assert.match(run.stdout, /two\.csv: unknown pocket VD-999\.01/);
  assert.match(run.stdout, /two\.csv: VD-900\.08 names gone\.mjs, which is not there/);
  assert.match(run.stdout, /two\.csv: VD-900\.08 names no test and nothing open/);
});
