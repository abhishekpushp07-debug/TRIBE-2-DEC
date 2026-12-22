// L5 (D-200, R5). All hook installs and git config writes are local to disposable repositories.
import assert from "node:assert/strict";
import {
  chmodSync,
  cpSync,
  existsSync,
  lstatSync,
  readFileSync,
  symlinkSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { ROOT, git, makeLint, need, plant, run, scratch } from "./lint-run.mjs";
import { copyStamps, tempRepo } from "./gate-run.mjs";

const FIX = "Fix: run `make lint-tools`, then `git commit`.";
const REGISTER = "plan/02-decision-register.md";
const CONFIG = "scripts/lint/eslint.config.mjs";
const CI = ".github/workflows/lint.yml";
const PRE = ".githooks/pre-commit";
const MERGE = ".githooks/pre-merge-commit";
const TIE =
  "Lint policy changed (D-200). Fix: record the decision in plan/02-decision-register.md.";
const SWITCH = "Lint gate weakened (D-200). Fix: restore noInlineConfig and remove gate switches.";
/** @typedef {import("node:test").TestContext} Context */

/** @param {Context} t */
function fixture(t) {
  need(PRE, MERGE);
  const { dir } = tempRepo(t, {
    Makefile: "include lint.mk\n",
    [REGISTER]: "D-200\n",
    "scripts/lint/skip.txt": "scripts/lint/\nevidence/\n",
  });
  cpSync(join(ROOT, ".githooks"), join(dir, ".githooks"), { recursive: true });
  git(dir, "add", ".githooks");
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

/** @param {string} cwd @param {string} bad */
function tryHooks(cwd, bad) {
  const head = git(cwd, "rev-parse", "HEAD");
  const failure = "scripts/bad.sh:2:";
  plant(cwd, { "scripts/bad.sh": "#!/bin/sh\necho $1\n" });
  git(cwd, "add", "scripts/bad.sh");
  refused(run("git", ["commit", "-qm", "bad"], { cwd }), failure);
  assert.equal(git(cwd, "rev-parse", "HEAD"), head);
  git(cwd, "rm", "-qf", "scripts/bad.sh");
  refused(run("git", ["merge", "--no-ff", "--no-edit", bad], { cwd }), failure);
  assert.equal(git(cwd, "rev-parse", "HEAD"), head);
  git(cwd, "merge", "--abort");
}

test("L5: lint-tools installs both hooks and a failing commit and merge are refused in a clone and its linked worktree", (t) => {
  const { dir } = fixture(t);
  const clone = join(scratch(t), "clone");
  git(dir, "clone", "-q", dir, clone);
  git(clone, "config", "user.name", "lint-test");
  git(clone, "config", "user.email", "lint-test@example.invalid");
  const linked = join(scratch(t), "linked");
  git(clone, "worktree", "add", "-qb", "linked", linked);
  git(clone, "switch", "-qc", "bad");
  plant(clone, { "scripts/bad.sh": "#!/bin/sh\necho $1\n" });
  git(clone, "add", "scripts/bad.sh");
  git(clone, "commit", "-qm", "bad");
  git(clone, "switch", "-q", "tribe");
  for (const cwd of [clone, linked]) {
    for (const folder of ["node_modules", ".venv-lint"])
      symlinkSync(join(ROOT, folder), join(cwd, folder));
    copyStamps(cwd);
    passes(make(cwd, "lint-tools"));
    assert.equal(run("git", ["config", "core.hooksPath"], { cwd }).stdout.trim(), ".githooks");
    passes(make(cwd, "lint"));
    tryHooks(cwd, "bad");
  }
});

test("L5: a stale installation replaces the node_modules link, never its target, then uses the stamps", (t) => {
  const { dir } = fixture(t);
  const target = scratch(t),
    fake = scratch(t);
  plant(target, { sentinel: "keep" });
  unlinkSync(join(dir, "node_modules"));
  symlinkSync(target, join(dir, "node_modules"));
  plant(dir, { ".lint/npm.stamp": "stale" });
  plant(fake, {
    npm: '#!/bin/sh\n[ "$1" = ci ] || exit 9\n[ ! -L node_modules ] || exit 8\nmkdir node_modules\nln -s "$SOURCE"/* "$SOURCE"/.bin node_modules/\necho ci >> .lint/install-count\n',
  });
  chmodSync(join(fake, "npm"), 0o755);
  const env = {
    ...process.env,
    SOURCE: join(ROOT, "node_modules"),
    PATH: `${fake}:${process.env.PATH ?? ""}`,
  };
  passes(make(dir, "lint-tools", env));
  assert.ok(lstatSync(join(dir, "node_modules")).isDirectory());
  assert.equal(readFileSync(join(target, "sentinel"), "utf8"), "keep");
  passes(make(dir, "lint-tools", env));
  assert.equal(readFileSync(join(dir, ".lint/install-count"), "utf8"), "ci\n");
  unlinkSync(join(dir, "node_modules/eslint"));
  plant(dir, { "node_modules/eslint/package.json": '{"version":"0.0.1"}' });
  refused(make(dir, "lint"), FIX);
});

test("L5: preflight stops a wrong hook path, stale stamps, a missing tool or mismatched packages before lint", (t) => {
  const { dir, base } = fixture(t);
  git(dir, "config", "core.hooksPath", "old");
  refused(makeLint(dir, base), FIX);
  git(dir, "config", "core.hooksPath", ".githooks");
  for (const stamp of ["npm.stamp", "pip.stamp"]) {
    plant(dir, { [`.lint/${stamp}`]: "stale\n" });
    refused(makeLint(dir, base), FIX);
    copyStamps(dir);
  }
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
  for (const file of ["lint.mk", PRE, MERGE, CI, "scripts/lint/ruff.toml"]) {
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
