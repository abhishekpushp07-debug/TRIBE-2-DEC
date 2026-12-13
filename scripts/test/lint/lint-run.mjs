// Shared by L1 to L4 of specs/P001-A.LINT/spec.md: the paths the tests rely on, one runner, the generated boundary cases of
// R1's numbers, and a temporary repository that holds LINT's files from this checkout and the files a test plants, so that
// `make lint` judges only those. The contract these tests set for the build (T004 to T006):
// - the tools live in node_modules/.bin and the gitignored venv `.venv-lint` (R3), linked into a temporary repository;
// - `make -s -f lint.mk lint BASE=<commit>` runs all of lint on the repository it runs in, and names each failing file;
// - `scripts/lint/budget.sh <file>…` checks the files it is given; `scripts/lint/skip.sh` writes `scripts/lint/skip.txt`.
// This file is test code (D-200 choice 6) and passes LINT's own lint (the head's ruling R-d), so it is typed with JSDoc.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** @typedef {{ code: number | null, stdout: string, out: string }} Run */
/** @typedef {{ ruleId: string | null, message: string, line: number }} Message */
/** @typedef {{ filePath: string, messages: Message[] }} LintResult */
/** @typedef {{ filename: string, code: string, message: string }} RuffFinding */
/** @typedef {import("node:test").TestContext} Context */
/** @typedef {Record<string, [number, (n: number) => string]>} Numbers */
/** @typedef {Record<string, { expect: string[], absent: string[] }>} Expected */

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const PLANTED = "scripts/test/lint/planted";
const VENV = ".venv-lint";
const LINT_FILES = ["lint.mk", "scripts/lint", "package.json", "package-lock.json", ".gitignore"];

/**
 * Each path must exist in this checkout; before 1a this assertion is the red, naming the missing file.
 * @param {...string} paths
 */
export function need(...paths) {
  for (const p of paths)
    assert.ok(existsSync(join(ROOT, p)), `${p} does not exist yet (P001-A.LINT 1a)`);
}

/**
 * A planted fixture's text.
 * @param {string} p its path under the planted folder
 */
export const planted = (p) => readFileSync(join(ROOT, PLANTED, p), "utf8");
/**
 * @param {unknown} value
 * @returns {value is Expected}
 */
const isExpected = (value) => typeof value === "object" && value !== null;
/** planted/expected.json's entries: a key per planted TS or JS case, its rules expected and absent. */
export function expected() {
  /** @type {unknown} */
  const value = JSON.parse(planted("expected.json"));
  assert.ok(isExpected(value), "expected.json is not an object");
  return Object.entries(value);
}
/** @param {string} key an expected.json key */
export const plantedPath = (key) => key.replace(/^zz-synth\/planted\//, `${PLANTED}/ts/`);
/** The planted file that fails complexity, the failing file most cases start from. */
export const complex = () => planted("ts/c-complexity.ts");
/**
 * @param {unknown} n
 * @returns {n is number}
 */
const isNumber = (n) => typeof n === "number";
/**
 * One entry of a planted line list, read field by field: a file under the planted folder, its lines, a rule id and the
 * exact text that rule's message holds there.
 * @param {unknown} v
 */
function fixText(v) {
  assert.ok(typeof v === "object" && v !== null, "an entry is not an object");
  assert.ok("file" in v && typeof v.file === "string", "an entry names no file");
  assert.ok("rule" in v && typeof v.rule === "string", `${v.file}: no rule`);
  assert.ok("text" in v && typeof v.text === "string", `${v.file}: no text`);
  assert.ok("lines" in v && Array.isArray(v.lines), `${v.file}: no lines`);
  const lines = v.lines.filter(isNumber);
  assert.equal(lines.length, v.lines.length, `${v.file}: a line that is not a number`);
  return { file: v.file, lines, rule: v.rule, text: v.text };
}
/**
 * A planted line list (a JSON array), each entry checked.
 * @param {string} p its path under the planted folder
 */
export function fixTexts(p) {
  /** @type {unknown} */
  const value = JSON.parse(planted(p));
  assert.ok(Array.isArray(value), `${p} is not a list`);
  return value.map(fixText);
}

/**
 * @param {string} cmd
 * @param {string[]} args
 * @param {{ cwd?: string, env?: NodeJS.ProcessEnv }} [opts]
 * @returns {Run}
 */
export function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26, ...opts });
  const stdout = r.error ? "" : r.stdout;
  return { code: r.status, stdout, out: `${stdout}${r.error ? r.error.message : r.stderr}` };
}

/** @param {string} name */
export const tool = (name) => join(ROOT, "node_modules/.bin", name);
/** @param {string} name */
export const pytool = (name) => join(ROOT, VENV, "bin", name);

/**
 * A tool's JSON report: an array, whose fields the typedefs above name.
 * @param {unknown} value
 * @returns {value is (LintResult | RuffFinding)[]}
 */
const isList = (value) => Array.isArray(value);

/**
 * @param {Run} r
 * @param {string} name
 */
function report(r, name) {
  assert.match(r.stdout, /^\[/, `${name} printed no JSON report:\n${r.out.slice(0, 3000)}`);
  /** @type {unknown} */
  const value = JSON.parse(r.stdout);
  assert.ok(isList(value), `${name} printed no JSON array`);
  return value;
}

/**
 * ESLint with LINT's config given by path, as its JSON report.
 * @param {string[]} files
 * @param {string} [cwd]
 * @returns {LintResult[]}
 */
export function eslint(files, cwd = ROOT) {
  need("scripts/lint/eslint.config.mjs");
  const config = join(ROOT, "scripts/lint/eslint.config.mjs");
  const args = ["-c", config, "-f", "json", "--no-warn-ignored", ...files];
  return report(run(tool("eslint"), args, { cwd }), "eslint").filter((x) => "filePath" in x);
}

/**
 * Ruff with LINT's config given by path, as its JSON report.
 * @param {string[]} files
 * @param {string} [cwd]
 * @returns {RuffFinding[]}
 */
export function ruff(files, cwd = ROOT) {
  need("scripts/lint/ruff.toml");
  const config = join(ROOT, "scripts/lint/ruff.toml");
  const args = ["check", "--no-cache", "--config", config, "--output-format", "json", ...files];
  return report(run(pytool("ruff"), args, { cwd }), "ruff").filter((x) => "filename" in x);
}

/**
 * @param {Context} t
 * @param {string} [under]
 */
export function scratch(t, under = tmpdir()) {
  const dir = mkdtempSync(join(under, "lint-test-"));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

/**
 * @param {string} dir
 * @param {Record<string, string>} files
 */
export function plant(dir, files) {
  for (const [p, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), text);
  }
}

/**
 * @param {string} dir
 * @param {...string} args
 */
export function git(dir, ...args) {
  const id = ["-c", "user.name=lint-test", "-c", "user.email=lint-test@example.invalid"];
  const r = run(
    "git",
    [...id, "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args],
    {
      cwd: dir,
    },
  );
  assert.equal(r.code, 0, `git ${args.join(" ")} failed:\n${r.out}`);
  return r.stdout.trim();
}

/**
 * A new repository in the OS temp folder on branch tribe: LINT's files from this checkout, the tools linked (never
 * committed), then `files` ({ path: text }) in one commit with `subject`. Returns its folder and that commit.
 * @param {Context} t
 * @param {Record<string, string>} [files]
 * @param {string} [subject]
 */
export function tempRepo(t, files = {}, subject = "P001-A.Z: base") {
  need("lint.mk", "scripts/lint/eslint.config.mjs");
  const dir = scratch(t);
  for (const p of LINT_FILES) {
    if (existsSync(join(ROOT, p))) cpSync(join(ROOT, p), join(dir, p), { recursive: true });
  }
  git(dir, "init", "-q", "-b", "tribe");
  writeFileSync(join(dir, ".git/info/exclude"), `/node_modules\n/${VENV}\n`);
  for (const p of ["node_modules", VENV]) symlinkSync(join(ROOT, p), join(dir, p));
  plant(dir, files);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", subject);
  return { dir, base: git(dir, "rev-parse", "HEAD") };
}

/**
 * @param {string} dir
 * @param {string} base
 * @param {NodeJS.ProcessEnv} [env]
 */
export const makeLint = (dir, base, env = process.env) =>
  run("make", ["-s", "-f", "lint.mk", "lint", `BASE=${base}`], { cwd: dir, env });

// R1's numbers and a generator per concern: gen(n) is a file whose measure is exactly n, so n passes and n + 1 fails.
/**
 * @param {number} n
 * @param {(i: number) => string} f
 */
const rows = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("\n");
/**
 * @param {number} n
 * @param {(i: number) => string} open
 * @param {string} inner
 */
const nest = (n, open, inner) =>
  `${rows(n, (i) => `${"  ".repeat(i + 1)}${open(i)}`)}\n${"  ".repeat(n + 1)}${inner}`;
/** @param {number} n */
const close = (n) => rows(n, (i) => `${"  ".repeat(n - i)}}`);
const MODS = ["fs", "path", "os", "url", "util", "events", "stream", "crypto", "http", "zlib"];
/** @param {number} i */
const mod = (i) => MODS[i] ?? "fs";
/** @type {Numbers} */
export const TS_NUMBERS = {
  complexity: [
    8,
    (n) =>
      `export function f(x: number): number {\n${rows(n - 1, (i) => `  if (x === ${i}) return ${i};`)}\n  return -1;\n}\n`,
  ],
  "max-depth": [
    3,
    (n) =>
      `export function f(x: number): number {\n${nest(n, (i) => `if (x > ${i}) {`, "return x;")}\n${close(n)}\n  return 0;\n}\n`,
  ],
  "max-lines-per-function": [
    40,
    (n) =>
      `export function f(): number {\n  let x = 0;\n${rows(n - 4, () => "  x += 1;")}\n  return x;\n}\n`,
  ],
  "@typescript-eslint/max-params": [
    3,
    (n) =>
      `export function f(${rows(n, (i) => `a${i}: number`).replaceAll("\n", ", ")}): number {\n  return a0;\n}\n`,
  ],
  "sonarjs/expression-complexity": [
    2,
    (n) =>
      `export const f = (x: number): boolean => ${rows(n + 1, (i) => `x > ${i}`).replaceAll("\n", " && ")};\n`,
  ],
  "max-lines": [250, (n) => `${rows(n, (i) => `export const a${i} = ${i};`)}\n`],
  "max-nested-callbacks": [
    3,
    (n) => `export const f = ${"[1].map(() => ".repeat(n)}1${")".repeat(n)};\n`,
  ],
  "import-x/max-dependencies": [
    8,
    (n) =>
      `${rows(n, (i) => `import * as m${i} from "node:${mod(i)}";`)}\nexport const all = [${rows(n, (i) => `m${i}`).replaceAll("\n", ", ")}];\n`,
  ],
};
/**
 * A number's two cases in dir, k = n passing and k = n + 1 failing, in a .ts file, and in a .test.ts as well for
 * max-lines-per-function (R1: tests too; choices 2 and 15 give tests no override).
 * @param {string} dir
 * @param {string} rule
 * @param {[number, (n: number) => string]} number
 */
export function numberCases(dir, rule, [n, gen]) {
  const exts = rule === "max-lines-per-function" ? [".ts", ".test.ts"] : [".ts"];
  const name = rule.replace(/\W/g, "_");
  return exts.flatMap((ext) =>
    [n, n + 1].map((k) => ({
      rule,
      k,
      ext,
      gen,
      fails: k > n,
      path: join(dir, `${name}-${k}${ext}`),
    })),
  );
}
/** @param {number} n */
const pyNest = (n) =>
  `${rows(n, (i) => `${"    ".repeat(i + 1)}if x > ${i}:`)}\n${"    ".repeat(n + 1)}return x`;
/** @type {Numbers} */
export const PY_NUMBERS = {
  C901: [
    8,
    (n) =>
      `def f(x: int) -> int:\n${rows(n - 1, (i) => `    if x == ${i}:\n        return ${i}`)}\n    return -1\n`,
  ],
  PLR1702: [3, (n) => `def f(x: int) -> int:\n${pyNest(n)}\n    return 0\n`],
  PLR0915: [
    20,
    (n) => `def f() -> int:\n    x = 0\n${rows(n - 1, () => "    x += 1")}\n    return x\n`,
  ],
  PLR0913: [
    3,
    (n) => `def f(${rows(n, (i) => `a${i}: int`).replaceAll("\n", ", ")}) -> int:\n    return a0\n`,
  ],
  PLR0916: [
    3,
    (n) =>
      `def f(x: int) -> int:\n    if ${rows(n, (i) => `x > ${i}`).replaceAll("\n", " and ")}:\n        return 1\n    return 0\n`,
  ],
  PLR0914: [
    8,
    (n) =>
      `def f() -> int:\n${rows(n, (i) => `    a${i} = ${i}`)}\n    return ${rows(n, (i) => `a${i}`).replaceAll("\n", " + ")}\n`,
  ],
};
/** @param {number} i */
const variant = (i) =>
  `@dataclass(frozen=True)\nclass V${i}:\n    """Variant ${i}."""\n\n    x: int\n`;
/** @param {number} n */
const each = (n) => Array.from({ length: n }, (_, i) => i);
/**
 * A match over a union of n variants, with an extra import and an extra last arm.
 * @param {number} n
 * @param {string} extraImport
 * @param {string} lastArm
 */
export const matchFile = (n, extraImport, lastArm) =>
  `"""A match over a union of ${n} variants."""\n\nfrom dataclasses import dataclass\n${extraImport}\n\n` +
  `${each(n).map(variant).join("\n\n")}\n\n` +
  `type Shape = ${each(n)
    .map((i) => `V${i}`)
    .join(" | ")}\n\n\ndef show(s: Shape) -> str:\n` +
  `    """Name the variant."""\n    match s:\n${each(n)
    .map((i) => `        case V${i}():\n            return "v${i}"`)
    .join("\n")}\n${lastArm}`;
export const NEVER_ARM = "        case _:\n            assert_never(s)\n";
/** @param {number} n n lines of Python, each one assignment */
export const pyLines = (n) =>
  each(n)
    .map((i) => `a${i} = ${i}\n`)
    .join("");
/**
 * The format width (choice 3): a line of exactly w columns, a call that prettier and ruff format break past their width.
 * @param {number} w
 * @param {"ts" | "py"} lang
 */
export function wide(w, lang) {
  const [head, tail] =
    lang === "ts" ? ["export const a", " = Math.max(1, 2);"] : ["a", " = max(1, 2)"];
  return `${head}${"x".repeat(w - head.length - tail.length)}${tail}\n`;
}
// jscpd -k 50 -l 4: the smallest clone jscpd 5.4.3 reports, measured: 51 tokens in its report over 4 lines (it reports a
// clone of T tokens at -k T - 1 and below), then one a token short of it and one a line short.
const LONG = [0, 1].map((i) => `total += values[${i}] * ${i + 1} + Math.max(values[${i}], ${i});`);
export const CLONES = {
  at: [...LONG, "total += a * b;", "total++;"],
  "a token short": [...LONG, "total += -a;", "total++;"],
  "a line short": [...LONG, "total += a * b * c * d;"],
};
