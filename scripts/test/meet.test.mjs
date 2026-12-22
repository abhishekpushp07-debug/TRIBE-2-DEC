// D-247: what a program solves when two works meet, and what it leaves to a head.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";

const MEET = join(import.meta.dirname, "../../plan/factory/meet.py");
const home = mkdtempSync(join(tmpdir(), "meet-"));
after(() => {
  rmSync(home, { recursive: true });
});
const WHO = { NAME: "T", EMAIL: "t@example.test" };
const env = { ...process.env };
for (const [key, value] of Object.entries(WHO))
  for (const role of ["AUTHOR", "COMMITTER"]) env[`GIT_${role}_${key}`] = value;
/** @param {string[]} args */
const git = (...args) => execFileSync("git", args, { cwd: home, env, encoding: "utf8" });
/** @param {Record<string, string | Uint8Array>} files @param {string} title */
function save(files, title) {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(home, name)), { recursive: true });
    writeFileSync(join(home, name), text);
  }
  git("add", "-A");
  git("commit", "-qm", title);
}
/** @param {string} name */
const now = (name) => readFileSync(join(home, name), "utf8");

const TABLE = "plan/depth/proofs/a.csv";
const WORDS = "packages/contracts/words/problems.json";
const CODES = "packages/policy/src/index.ts";
const SUMS = "apps/android/gradle/verification-metadata.xml";
const CLIENT = "mobile/src/api/client.gen.ts";
/** @param {string[]} names */
const sums = (...names) =>
  names
    .map(
      (n) =>
        `      <component group="g" name="${n}" version="1">\n         ${n}\n      </component>\n`,
    )
    .join("") + "   </components>\n";
/** @param {string} other @param {string} row @param {string} code */
const side = (other, row, code) => ({
  [TABLE]: `id,test\nA,one\n${row}\n`,
  [WORDS]: JSON.stringify({ OLD: { en: "Old" }, [code]: { en: other } }, null, 2) + "\n",
  [CODES]: `export const CODES = [\n  "OLD",\n  "${code}",\n];\n`,
  [SUMS]: sums("old", other),
  [CLIENT]: `// ${other}\n`,
});

test("two works that add to the same lists, tables and generated files are joined, and code is left to a head", () => {
  git("init", "-qb", "ours");
  save(
    { ...side("old", "B,two,open", "OLD"), [SUMS]: sums("old"), "src/code.ts": "const a = 1;\n" },
    "base",
  );
  git("switch", "-qc", "theirs");
  save({ ...side("theirs", "C,three", "THEIRS"), "src/code.ts": "const a = 2;\n" }, "theirs");
  git("switch", "-q", "ours");
  save({ ...side("ours", "B,two,open\nD,four", "OURS"), "src/code.ts": "const a = 3;\n" }, "ours");
  assert.equal(spawnSync("git", ["merge", "-q", "theirs"], { cwd: home, env }).status, 1);

  const said = spawnSync("python3", [MEET], { cwd: home, env, encoding: "utf8" });

  assert.deepEqual([said.status, said.stdout], [3, "src/code.ts\n"], said.stderr);
  assert.equal(git("diff", "--name-only", "--diff-filter=U"), "src/code.ts\n");
  assert.equal(now(TABLE), "id,test\nA,one\nD,four\nC,three\n", "a dropped row stays dropped");
  const codes = [...now(WORDS).matchAll(/^ {2}"([A-Z]+)"/gmu)].map((found) => found[1]);
  assert.deepEqual(codes, ["OLD", "OURS", "THEIRS"]);
  assert.equal(now(CODES), 'export const CODES = [\n  "OLD",\n  "OURS",\n  "THEIRS",\n];\n');
  assert.equal(now(SUMS), sums("old", "ours", "theirs"));
  assert.equal(now(CLIENT), "// ours\n");
  save({ "src/code.ts": "const a = 5;\n" }, "joined");
  assert.equal(spawnSync("python3", [MEET], { cwd: home, env }).status, 0, "nothing is left");
});

/** What the program says when two works write one file. @param {string} name @param {(string | Uint8Array)[]} works @param {string[]} words */
function met(name, [one = "", two = ""], ...words) {
  git("switch", "-qC", "a", "ours");
  save({ [name]: one }, "a");
  git("switch", "-qC", "b", "ours");
  save({ [name]: two }, "b");
  spawnSync("git", ["merge", "-q", "a"], { cwd: home, env });
  const said = spawnSync("python3", [MEET, ...words], { cwd: home, env, encoding: "utf8" });
  const kept = said.status === 0 ? now(name) : said.stdout;
  git("merge", "--abort");
  return [said.status, kept];
}

test("a tool of the factory stays as the base has it, whichever side the base is", () => {
  const tool = "plan/factory/base.sh";
  assert.deepEqual(met(tool, ["echo base\n", "echo machine\n"]), [0, "echo base\n"]);
  assert.deepEqual(met(tool, ["echo machine\n", "echo base\n"], "base"), [0, "echo base\n"]);
});

test("one code with two different sentences is left to a head", () => {
  const works = ["First", "Second"].map((en) => JSON.stringify({ OLD: { en } }, null, 2) + "\n");
  assert.deepEqual(met(WORDS, works), [3, `${WORDS}\n`]);
});

test("a picture that two works change is named for a head", () => {
  const shot = "apps/android/shot.png";
  assert.deepEqual(met(shot, [Buffer.of(0x89, 0, 1), Buffer.of(0x89, 0, 2)]), [3, `${shot}\n`]);
});

test("imports are joined by name, a start file keeps what both add, and a changed line is left to a head", () => {
  const START = "apps/api/src/main.ts";
  /** @param {string} imports @param {string} calls */
  const code = (imports, calls) => `${imports}\nconst a = 1;\n${calls}const b = 2;\n`;
  const USED = 'import { a, gone } from "./a";';
  git("switch", "-qC", "base3", "a~1");
  save({ [START]: code(USED, ""), "src/x.ts": code(USED, ""), "src/y.ts": "let y = 1;\n" }, "0");
  git("switch", "-qC", "one");
  const one = 'import { a, gone, one } from "./a";\nimport { x } from "./x";';
  save(
    { [START]: code(one, "startOne();\n"), "src/x.ts": code(one, ""), "src/y.ts": "let y = 2;\n" },
    "1",
  );
  git("switch", "-qC", "two", "base3");
  const two = 'import { a, two } from "./a";';
  save(
    { [START]: code(two, "startTwo();\n"), "src/x.ts": code(two, ""), "src/y.ts": "let y = 3;\n" },
    "2",
  );
  spawnSync("git", ["merge", "-q", "one"], { cwd: home, env });
  const said = spawnSync("python3", [MEET], { cwd: home, env, encoding: "utf8" });
  assert.deepEqual([said.status, said.stdout], [3, "src/y.ts\n"], said.stderr);
  const both = 'import { a, two, one } from "./a";\nimport { x } from "./x";';
  assert.equal(now("src/x.ts"), code(both, ""));
  assert.equal(now(START), code(both, "startTwo();\nstartOne();\n"));
});

test("the protected tables of the database lint are joined by name, each once, whatever lines hold them", () => {
  git("merge", "--abort");
  const LINT = "db/lint.mjs";
  /** @param {string} rows @param {string} rule */
  const lint = (rows, rule) =>
    `const REQUIRED = Object.freeze([\n${rows}]);\n${rule}const Z = Object.freeze([\n]);\n`;
  git("switch", "-qC", "base4", "ours~1");
  save({ [LINT]: lint('  "app.a", "app.c",\n  "app.gone",\n', "") }, "0");
  git("switch", "-qC", "one");
  save({ [LINT]: lint('  "app.a", "app.b", "app.c",\n', "const one = 1;\n") }, "1");
  git("switch", "-qC", "two", "base4");
  save({ [LINT]: lint('  "app.a", "app.c", "app.d",\n  "app.gone",\n', "const two = 2;\n") }, "2");
  spawnSync("git", ["merge", "-q", "one"], { cwd: home, env });
  assert.equal(spawnSync("python3", [MEET], { cwd: home, env }).status, 0);
  const rows = '  "app.a", "app.b", "app.c", "app.d",\n';
  assert.equal(now(LINT), lint(rows, "const two = 2;\nconst one = 1;\n"));
});
