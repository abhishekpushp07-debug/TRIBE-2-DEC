// L5 (D-200, R5), VD-103 (D-239). Every hook runs in a disposable repository, by one command's own -c option.
import assert from "node:assert/strict";
import {
  chmodSync,
  cpSync,
  existsSync,
  lstatSync,
  readFileSync,
  readlinkSync,
  symlinkSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { ROOT, git, makeLint, need, plant, run, scratch } from "./lint-run.mjs";
import { tempRepo } from "./gate-run.mjs";

const FIX = "Lint tools out of date. Fix: run `make lint-tools`.";
const REGISTER = "plan/02-decision-register.md";
const CONFIG = "scripts/lint/eslint.config.mjs";
const CI = ".github/workflows/lint.yml";
const PRE = ".githooks/pre-commit";
const TIE =
  "Lint policy changed (D-200). Fix: record the decision in plan/02-decision-register.md.";
const SWITCH = "Lint gate weakened (D-200). Fix: restore noInlineConfig and remove gate switches.";
/** @typedef {import("node:test").TestContext} Context */

/** @param {Context} t */
function fixture(t) {
  need(PRE);
  const { dir } = tempRepo(t, {
    Makefile: "include lint.mk\n",
    [REGISTER]: "D-200\n",
    "scripts/lint/skip.txt": "scripts/lint/\nevidence/\n",
  });
  cpSync(join(ROOT, ".githooks"), join(dir, ".githooks"), { recursive: true });
  cpSync(join(ROOT, "scripts/secret-scan.sh"), join(dir, "scripts/secret-scan.sh"));
  git(dir, "add", ".githooks", "scripts/secret-scan.sh");
  git(dir, "commit", "-qm", "install hooks");
  git(dir, "config", "user.name", "lint-test");
  git(dir, "config", "user.email", "lint-test@example.invalid");
  return { dir, base: git(dir, "rev-parse", "HEAD") };
}

/** @param {string} cwd @param {string} goal @param {NodeJS.ProcessEnv} [env] */
const make = (cwd, goal, env = process.env) => run("make", ["-s", goal], { cwd, env });
/** @param {import("./lint-run.mjs").Run} result @param {string} message */
function refused(result, message) {
  assert.notEqual(result.code, 0, message);
  assert.ok(result.out.includes(message), result.out.slice(0, 2000));
}
/** @param {import("./lint-run.mjs").Run} result */
function passes(result) {
  assert.equal(result.code, 0, result.out.slice(0, 2000));
}

/** Commits what is staged with the hook on for this one command, as plan/builder-checklist.md says; no config is written.
 * @param {string} cwd */
function commit(cwd) {
  const on = [
    "-c",
    "core.hooksPath=.githooks",
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@t.invalid",
  ];
  return run("git", [...on, "commit", "-qm", "try"], { cwd });
}
/** @param {string} cwd */
const hookPath = (cwd) => run("git", ["config", "--get", "core.hooksPath"], { cwd }).code;

test("VD-103: the hook refuses a staged secret and a staged TypeScript failure, and leaves the rest to make lint", (t) => {
  const { dir } = fixture(t);
  const linked = join(scratch(t), "linked");
  git(dir, "worktree", "add", "-qb", "linked", linked);
  for (const folder of ["node_modules", ".venv-lint"])
    symlinkSync(join(ROOT, folder), join(linked, folder));
  for (const cwd of [dir, linked]) {
    const head = git(cwd, "rev-parse", "HEAD");
    plant(cwd, { "notes.md": ["key AKIA", "QWERTYUIOPASDFGH\n"].join("") });
    git(cwd, "add", "notes.md");
    refused(commit(cwd), "in: notes.md");
    git(cwd, "rm", "-qf", "notes.md");
    for (const [text, message] of [
      ["export function f(x: any): any {\n  return x;\n}\n", "no-explicit-any"],
      ["export const a   = 1;\n", "scripts/bad.ts"],
    ]) {
      plant(cwd, { "scripts/bad.ts": text ?? "" });
      git(cwd, "add", "scripts/bad.ts");
      refused(commit(cwd), message ?? "");
      git(cwd, "rm", "-qf", "scripts/bad.ts");
    }
    assert.equal(git(cwd, "rev-parse", "HEAD"), head);
    plant(cwd, { "scripts/ok.ts": "export const ok = 1;\n", "scripts/bad.sh": "echo $1\n" });
    git(cwd, "add", "scripts");
    plant(cwd, { "scripts/later.ts": "export const later: any = 1;\n" });
    passes(commit(cwd));
    assert.notEqual(git(cwd, "rev-parse", "HEAD"), head);
    assert.equal(hookPath(cwd), 1, "a hook path was written to the shared config");
  }
});

test("VD-103: the hook judges what is staged, skips a listed file and passes a commit with no code", (t) => {
  const { dir } = fixture(t);
  const bad = "export const a: any = 1;\n";
  plant(dir, { "scripts/half.ts": bad });
  git(dir, "add", "scripts/half.ts");
  plant(dir, { "scripts/half.ts": "export const a = 1;\n" });
  refused(commit(dir), "scripts/half.ts: the staged version differs from the working copy.");
  git(dir, "rm", "-qf", "scripts/half.ts");
  plant(dir, {
    "scripts/lint/skip.txt": "scripts/lint/\nscripts/old.ts P002\n",
    "scripts/old.ts": bad,
  });
  git(dir, "add", "scripts");
  passes(commit(dir));
  plant(dir, { "README.md": "words\n" });
  git(dir, "add", "README.md");
  passes(commit(dir));
});

test("VD-103: lint-tools accepts linked tools of the right versions and writes no git config", (t) => {
  const { dir, base } = fixture(t);
  passes(make(dir, "lint-tools"));
  for (const folder of ["node_modules", ".venv-lint"])
    assert.ok(lstatSync(join(dir, folder)).isSymbolicLink(), folder);
  assert.equal(hookPath(dir), 1);
  passes(makeLint(dir, base));
});

test("VD-103: lint-tools never deletes a linked tool folder, and replaces only one of its own", (t) => {
  const { dir } = fixture(t);
  const target = scratch(t),
    fake = scratch(t);
  plant(target, { sentinel: "keep" });
  for (const folder of ["node_modules", ".venv-lint"]) {
    unlinkSync(join(dir, folder));
    symlinkSync(target, join(dir, folder));
    refused(
      make(dir, "lint-tools"),
      `${folder} is a link and its tools are not the pinned versions.`,
    );
    assert.equal(readlinkSync(join(dir, folder)), target);
    assert.equal(readFileSync(join(target, "sentinel"), "utf8"), "keep");
    unlinkSync(join(dir, folder));
    symlinkSync(join(ROOT, folder), join(dir, folder));
  }
  unlinkSync(join(dir, "node_modules"));
  plant(dir, { "node_modules/eslint/package.json": '{"version":"0.0.1"}' });
  plant(fake, {
    npm: '#!/bin/sh\n[ "$1" = ci ] || exit 9\nrm -r node_modules\nmkdir node_modules\nln -s "$SOURCE"/* "$SOURCE"/.bin node_modules/\necho ci >> installs\n',
  });
  chmodSync(join(fake, "npm"), 0o755);
  const env = {
    ...process.env,
    SOURCE: join(ROOT, "node_modules"),
    PATH: `${fake}:${process.env.PATH ?? ""}`,
  };
  for (let i = 0; i < 2; i++) passes(make(dir, "lint-tools", env));
  assert.equal(readFileSync(join(dir, "installs"), "utf8"), "ci\n");
});

test("L5: preflight stops a missing tool or mismatched packages before lint, whatever the hook path is", (t) => {
  const { dir, base } = fixture(t);
  passes(makeLint(dir, base));
  git(dir, "config", "core.hooksPath", "old");
  passes(makeLint(dir, base));
  plant(dir, {
    "package.json": readFileSync(join(dir, "package.json"), "utf8").replace(
      /"eslint": "[\d.]+"/,
      '"eslint": "0.0.1"',
    ),
  });
  refused(makeLint(dir, base), FIX);
  git(dir, "restore", "package.json");
  unlinkSync(join(dir, "node_modules"));
  refused(makeLint(dir, base), FIX);
});

test("L5: every changed lint path and a lint package require a register entry, other packages do not", (t) => {
  const { dir, base } = fixture(t);
  for (const file of ["lint.mk", PRE, CI, "scripts/lint/ruff.toml"]) {
    const source = existsSync(join(dir, file)) ? readFileSync(join(dir, file), "utf8") : "";
    plant(dir, { [file]: source + "# edit\n" });
    git(dir, "add", file);
    refused(makeLint(dir, base), TIE);
    git(dir, "restore", "--staged", "--worktree", "--source=HEAD", file);
  }
  const pkg = readFileSync(join(dir, "package.json"), "utf8");
  plant(dir, { "package.json": pkg.replace('"playwright":', '"another-package":') });
  git(dir, "add", "package.json");
  passes(makeLint(dir, base));
  plant(dir, { "package.json": pkg.replace('"eslint":', '"eslint": ') });
  git(dir, "add", "package.json");
  refused(makeLint(dir, base), TIE);
  plant(dir, { [REGISTER]: "D-200 amended\n" });
  git(dir, "add", REGISTER);
  passes(makeLint(dir, base));
});

test("L5: a register entry cannot turn off noInlineConfig or permit a gate switch", (t) => {
  const { dir, base } = fixture(t);
  plant(dir, { [REGISTER]: "D-200 amended\n" });
  git(dir, "add", REGISTER);
  for (const [file, line] of [
    [CI, "continue-on-error: true"],
    [PRE, "# ignoreFailures = true"],
    ["lint.mk", "# abortOnError false"],
    ["scripts/lint/ruff.toml", "# baseline = file"],
  ]) {
    assert.ok(file !== undefined && line !== undefined);
    const source = existsSync(join(dir, file)) ? readFileSync(join(dir, file), "utf8") : "";
    plant(dir, { [file]: source + line + "\n" });
    git(dir, "add", file);
    refused(makeLint(dir, base), SWITCH);
    git(dir, "restore", "--staged", "--worktree", "--source=HEAD", file);
  }
  const config = readFileSync(join(dir, CONFIG), "utf8");
  plant(dir, { [CONFIG]: config.replace("noInlineConfig: true", "noInlineConfig: false") });
  git(dir, "add", CONFIG);
  refused(makeLint(dir, base), SWITCH);
});

test("L5: a later config cannot undo noInlineConfig", (t) => {
  const { dir, base } = fixture(t);
  const source = readFileSync(join(dir, CONFIG), "utf8");
  plant(dir, {
    [CONFIG]: source.replace(
      "noInlineConfig: true } },",
      "noInlineConfig: true } }, { linterOptions: { noInlineConfig: false } },",
    ),
    [REGISTER]: "D-200 edited\n",
  });
  git(dir, "add", CONFIG, REGISTER);
  refused(makeLint(dir, base), SWITCH);
});

test("L5: a staged failure cannot hide behind a passing working copy", (t) => {
  const { dir, base } = fixture(t);
  const path = "scripts/bad.sh";
  plant(dir, { [path]: "#!/bin/sh\necho $1\n" });
  git(dir, "add", path);
  plant(dir, { [path]: "#!/bin/sh\necho ok\n" });
  refused(
    makeLint(dir, base),
    "scripts/bad.sh: staged code differs from the working copy. Fix: stage the tested version before committing.",
  );
});

test("L5: a spike can keep its tool on its branch, but neither HEAD nor an explicit CI range accepts it", (t) => {
  const { dir, base } = fixture(t);
  const path = "evidence/tool.py";
  plant(dir, { [path]: "print(1)\n" });
  git(dir, "add", path);
  const fix =
    "evidence/tool.py: new code under a listed folder (D-170, D-195). Fix: commit the outputs, then delete the one-off tool or move it to scripts/ for a second real user.";
  refused(make(dir, "lint"), fix);
  git(dir, "switch", "-qc", "spike");
  git(dir, "commit", "-qm", "spike tool");
  passes(make(dir, "lint"));
  refused(makeLint(dir, base), fix);
  git(dir, "rm", "-q", path);
  passes(makeLint(dir, base));
});
