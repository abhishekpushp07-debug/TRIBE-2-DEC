// Shared by L1 to L4 of specs/P001-A.LINT/spec.md: the paths the tests rely on, one runner, the generated boundary cases of
// R1's numbers, and a temporary repository that holds LINT's files from this checkout and the files a test plants, so that
// `make lint` judges only those. The contract these tests set for the build (T004 to T006):
// - the tools live in node_modules/.bin and the gitignored venv `.venv-lint` (R3), linked into a temporary repository;
// - `make -s -f lint.mk lint BASE=<commit>` runs all of lint on the repository it runs in, and names each failing file;
// - `scripts/lint/budget.sh <file>…` checks the files it is given; `scripts/lint/skip.sh` writes `scripts/lint/skip.txt`.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const PLANTED = "scripts/test/lint/planted";
export const VENV = ".venv-lint";
const LINT_FILES = ["lint.mk", "scripts/lint", "package.json", "package-lock.json", ".gitignore"];

// Each path must exist in this checkout; before 1a this assertion is the red, naming the missing file.
export function need(...paths) {
  for (const p of paths) assert.ok(existsSync(join(ROOT, p)), `${p} does not exist yet (P001-A.LINT 1a)`);
}

export function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26, ...opts });
  return { code: r.status, stdout: r.stdout ?? "", out: `${r.stdout ?? ""}${r.stderr ?? ""}${r.error ?? ""}` };
}

export const tool = (name) => join(ROOT, "node_modules/.bin", name);
export const pytool = (name) => join(ROOT, VENV, "bin", name);

// ESLint with LINT's config given by path, as its JSON report.
export function eslint(files, cwd = ROOT) {
  need("scripts/lint/eslint.config.mjs");
  const config = join(ROOT, "scripts/lint/eslint.config.mjs");
  const r = run(tool("eslint"), ["-c", config, "-f", "json", "--no-warn-ignored", ...files], { cwd });
  assert.match(r.stdout, /^\[/, `eslint printed no JSON report:\n${r.out.slice(0, 3000)}`);
  return JSON.parse(r.stdout);
}

// Ruff with LINT's config given by path, as its JSON report.
export function ruff(files, cwd = ROOT) {
  need("scripts/lint/ruff.toml");
  const config = join(ROOT, "scripts/lint/ruff.toml");
  const r = run(pytool("ruff"), ["check", "--no-cache", "--config", config, "--output-format", "json", ...files], { cwd });
  assert.match(r.stdout, /^\[/, `ruff printed no JSON report:\n${r.out.slice(0, 3000)}`);
  return JSON.parse(r.stdout);
}

export function scratch(t, under = tmpdir()) {
  const dir = mkdtempSync(join(under, "lint-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

export function plant(dir, files) {
  for (const [p, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, p)), { recursive: true });
    writeFileSync(join(dir, p), text);
  }
}

export function git(dir, ...args) {
  const id = ["-c", "user.name=lint-test", "-c", "user.email=lint-test@example.invalid", "-c", "commit.gpgsign=false"];
  const r = run("git", [...id, "-c", "core.hooksPath=/dev/null", ...args], { cwd: dir });
  assert.equal(r.code, 0, `git ${args.join(" ")} failed:\n${r.out}`);
  return r.stdout.trim();
}

// A new repository in the OS temp folder on branch tribe: LINT's files from this checkout, the tools linked (never
// committed), then `files` ({ path: text }) in one commit with `subject`. Returns its folder and that commit.
export function tempRepo(t, files = {}, subject = "P001-A.Z: base") {
  need("lint.mk", "scripts/lint/eslint.config.mjs");
  const dir = scratch(t);
  for (const p of LINT_FILES) if (existsSync(join(ROOT, p))) cpSync(join(ROOT, p), join(dir, p), { recursive: true });
  git(dir, "init", "-q", "-b", "tribe");
  writeFileSync(join(dir, ".git/info/exclude"), `/node_modules\n/${VENV}\n`);
  for (const p of ["node_modules", VENV]) symlinkSync(join(ROOT, p), join(dir, p));
  plant(dir, files);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", subject);
  return { dir, base: git(dir, "rev-parse", "HEAD") };
}

export const makeLint = (dir, base, env = process.env) =>
  run("make", ["-s", "-f", "lint.mk", "lint", `BASE=${base}`], { cwd: dir, env });

// R1's numbers and a generator per concern: gen(n) is a file whose measure is exactly n, so n passes and n + 1 fails.
const rows = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("\n");
const nest = (n, open, inner) => `${rows(n, (i) => `${"  ".repeat(i + 1)}${open(i)}`)}\n${"  ".repeat(n + 1)}${inner}`;
const close = (n) => rows(n, (i) => `${"  ".repeat(n - i)}}`);
const MODS = ["fs", "path", "os", "url", "util", "events", "stream", "crypto", "http", "zlib"];
export const TS_NUMBERS = {
  complexity: [8, (n) => `export function f(x: number): number {\n${rows(n - 1, (i) => `  if (x === ${i}) return ${i};`)}\n  return -1;\n}\n`],
  "max-depth": [3, (n) => `export function f(x: number): number {\n${nest(n, (i) => `if (x > ${i}) {`, "return x;")}\n${close(n)}\n  return 0;\n}\n`],
  "max-lines-per-function": [40, (n) => `export function f(): number {\n  let x = 0;\n${rows(n - 4, () => "  x += 1;")}\n  return x;\n}\n`],
  "@typescript-eslint/max-params": [3, (n) => `export function f(${rows(n, (i) => `a${i}: number`).replaceAll("\n", ", ")}): number {\n  return a0;\n}\n`],
  "sonarjs/expression-complexity": [2, (n) => `export const f = (x: number): boolean => ${rows(n + 1, (i) => `x > ${i}`).replaceAll("\n", " && ")};\n`],
  "max-lines": [250, (n) => `${rows(n, (i) => `export const a${i} = ${i};`)}\n`],
  "max-nested-callbacks": [3, (n) => `export const f = ${"[1].map(() => ".repeat(n)}1${")".repeat(n)};\n`],
  "import-x/max-dependencies": [8, (n) => `${rows(n, (i) => `import * as m${i} from "node:${MODS[i]}";`)}\nexport const all = [${rows(n, (i) => `m${i}`).replaceAll("\n", ", ")}];\n`],
};
const pyNest = (n) => `${rows(n, (i) => `${"    ".repeat(i + 1)}if x > ${i}:`)}\n${"    ".repeat(n + 1)}return x`;
export const PY_NUMBERS = {
  C901: [8, (n) => `def f(x: int) -> int:\n${rows(n - 1, (i) => `    if x == ${i}:\n        return ${i}`)}\n    return -1\n`],
  PLR1702: [3, (n) => `def f(x: int) -> int:\n${pyNest(n)}\n    return 0\n`],
  PLR0915: [20, (n) => `def f() -> int:\n    x = 0\n${rows(n - 1, () => "    x += 1")}\n    return x\n`],
  PLR0913: [3, (n) => `def f(${rows(n, (i) => `a${i}: int`).replaceAll("\n", ", ")}) -> int:\n    return a0\n`],
  PLR0916: [3, (n) => `def f(x: int) -> int:\n    if ${rows(n, (i) => `x > ${i}`).replaceAll("\n", " and ")}:\n        return 1\n    return 0\n`],
  PLR0914: [8, (n) => `def f() -> int:\n${rows(n, (i) => `    a${i} = ${i}`)}\n    return ${rows(n, (i) => `a${i}`).replaceAll("\n", " + ")}\n`],
};
