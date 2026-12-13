// L3 (specs/P001-A.LINT/spec.md R3): one scope, and every tool fails closed. lint.mk computes the own-file list once (lintable
// `git ls-files`, minus skip.txt, minus the planted folder); every tool runs from node_modules/.bin or the venv, never PATH
// or npx; tsc runs on a project generated from that list and its exit status decides. Red before 1a: lint.mk does not exist.
import assert from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { PLANTED, ROOT, complex, git, makeLint, plant, scratch, tempRepo } from "./lint-run.mjs";

const BAD = "scripts/zz/bad.ts";

test("a failing file listed in skip.txt passes; once its line goes, it fails and is named", (t) => {
  const { dir, base } = tempRepo(t, {
    [BAD]: complex(),
    "scripts/lint/skip.txt": `${BAD} P001-A.Z\n`,
  });
  const listed = makeLint(dir, base);
  assert.equal(listed.code, 0, listed.out.slice(0, 3000));
  plant(dir, { "scripts/lint/skip.txt": "" });
  git(dir, "commit", "-q", "-am", "P001-A.Z: the file is fixed");
  const unlisted = makeLint(dir, base);
  assert.notEqual(unlisted.code, 0, "an unlisted failing file passed");
  assert.ok(unlisted.out.includes(BAD), unlisted.out.slice(0, 3000));
});

test("a failing file in the planted folder is left out of the own-file list by name", (t) => {
  const { dir, base } = tempRepo(t, { [`${PLANTED}/zz/bad.ts`]: complex() });
  const r = makeLint(dir, base);
  assert.equal(r.code, 0, r.out.slice(0, 3000));
});

test("a fake tool first on PATH is never called, and a failing file still fails", (t) => {
  const { dir, base } = tempRepo(t, { [BAD]: complex() });
  const fake = scratch(t),
    called = join(fake, "called");
  for (const name of [
    "eslint",
    "prettier",
    "tsc",
    "ruff",
    "mypy",
    "shellcheck",
    "shfmt",
    "jscpd",
    "npx",
  ]) {
    writeFileSync(join(fake, name), `#!/bin/sh\necho ${name} >> "${called}"\nexit 0\n`);
    chmodSync(join(fake, name), 0o755);
  }
  const r = makeLint(dir, base, { ...process.env, PATH: `${fake}:${process.env.PATH}` });
  assert.notEqual(r.code, 0, `the failing file passed:\n${r.out.slice(0, 3000)}`);
  assert.equal(
    existsSync(called) ? readFileSync(called, "utf8") : "",
    "",
    "a tool on PATH was called",
  );
});

test("with tsc removed from node_modules/.bin, make lint exits non-zero", (t) => {
  const { dir, base } = tempRepo(t);
  const modules = join(dir, "node_modules"),
    real = join(ROOT, "node_modules");
  rmSync(modules);
  mkdirSync(join(modules, ".bin"), { recursive: true });
  for (const e of readdirSync(real)) if (e !== ".bin") symlinkSync(join(real, e), join(modules, e));
  for (const e of readdirSync(join(real, ".bin")))
    if (!/^tsc|^tsserver/.test(e)) symlinkSync(join(real, ".bin", e), join(modules, ".bin", e));
  const r = makeLint(dir, base);
  assert.notEqual(r.code, 0, `make lint passed without tsc:\n${r.out.slice(0, 3000)}`);
});

test("a type error in a file a hand-kept include would miss fails, with tsc's own output", (t) => {
  const odd = "db/zz/deep/odd.ts";
  const { dir, base } = tempRepo(t, { [odd]: 'export const n: number = "x";\n' });
  const r = makeLint(dir, base);
  assert.notEqual(r.code, 0, `make lint passed a type error:\n${r.out.slice(0, 3000)}`);
  assert.match(r.out, /error TS2322/);
  assert.ok(r.out.includes(odd), r.out.slice(0, 3000));
});

test("a skip.txt line hides the file it names or a folder line's own folder, never a pattern's matches", (t) => {
  const lines = ["scripts/zz P001-A.Z", "scripts/zz/*.ts P001-A.Z", "zz/"];
  const { dir, base } = tempRepo(t, {
    [BAD]: complex(),
    "scripts/lint/skip.txt": `${lines.join("\n")}\n`,
  });
  const r = makeLint(dir, base);
  assert.notEqual(r.code, 0, `a pattern line hid ${BAD}:\n${r.out.slice(0, 3000)}`);
  assert.ok(r.out.includes(BAD), r.out.slice(0, 3000));
});
