// L4 (specs/P001-A.LINT/spec.md R4): one list, and no new JS. In a temporary repository, each rule fails its planted case and
// passes the allowed one. The no-growth and new-file rules are 1b's: their tests are written first at T012 (tasks.md). Red
// before 1a: there is no list, no generator and no "type": "module".
// T009 (the 1a fix pass): a moved .mjs counts as added; BASE must resolve; an own package.json needs "type": "module"; a
// file type choice 6 does not allow fails; skip.sh writes file lines for a package.json and under plan/.
// T010 (the fix check): "type": "commonjs" fails as no type does; a shebang file of a type no linter reads fails, and
// the marker grep reads it.
// T010 round 3 (the narrow check): node with flags on a .ts, python3.13 and python3 -u on a .py, and an empty file after a
// shebang file pass; the message holds its whole fix.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { ROOT, complex, git, makeLint, need, plant, run } from "./lint-run.mjs";
import { tempRepo } from "./gate-run.mjs";

const CLEAN = "export const x = 1;\n";
const TEST =
  'import assert from "node:assert/strict";\nimport { test } from "node:test";\n\n' +
  'test("adds", () => {\n  assert.equal(1 + 1, 2);\n});\n';
const NO_TYPE = '{ "name": "zz" }\n';

test('the root package.json has "type": "module"', () => {
  /** @type {unknown} */
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  assert.ok(typeof pkg === "object" && pkg !== null && "type" in pkg, "package.json names no type");
  assert.equal(pkg.type, "module");
});

test("skip.sh writes a folder line for a folder outside the four and plan/, and a <path> <pocket> line for each failing own file, a package.json among them", (t) => {
  need("scripts/lint/skip.sh");
  const { dir, base } = tempRepo(t, {
    "backend/app.py": "import os\n",
    "scripts/zz/bad.ts": complex(),
    "scripts/zz/good.ts": CLEAN,
    "packages/zz/package.json": NO_TYPE,
    "plan/tools/x.py": "import os\n",
  });
  const r = run("bash", ["scripts/lint/skip.sh"], { cwd: dir });
  assert.equal(r.code, 0, r.out.slice(0, 3000));
  const list = readFileSync(join(dir, "scripts/lint/skip.txt"), "utf8");
  assert.match(list, /^backend\/?$/m);
  assert.match(list, /^scripts\/zz\/bad\.ts P001-A\.Z$/m);
  assert.doesNotMatch(list, /good\.ts/);
  assert.match(list, /^packages\/zz\/package\.json P001-A\.Z$/m);
  assert.match(list, /^plan\/tools\/x\.py P001-A\.Z$/m);
  assert.doesNotMatch(list, /^plan\/?$/m);
  plant(dir, { "plan/02-decision-register.md": "D-200: initial list\n" });
  git(dir, "add", "plan/02-decision-register.md");
  git(dir, "commit", "-q", "-am", "P001-A.LINT: the list");
  const lint = makeLint(dir, base);
  assert.equal(lint.code, 0, `the list did not make the tree pass:\n${lint.out.slice(0, 3000)}`);
});

for (const ext of ["mjs", "js", "cjs"]) {
  test(`an own .${ext} file added since BASE fails`, (t) => {
    const { dir, base } = tempRepo(t);
    plant(dir, { [`scripts/zz/new.${ext}`]: CLEAN });
    git(dir, "add", "-A");
    git(dir, "commit", "-q", "-m", `P001-A.Z: a new .${ext}`);
    const r = makeLint(dir, base);
    assert.notEqual(r.code, 0, `a new .${ext} passed:\n${r.out.slice(0, 3000)}`);
    assert.ok(r.out.includes(`scripts/zz/new.${ext}`), r.out.slice(0, 3000));
  });
}

test("an own *.test.mjs added since BASE passes", (t) => {
  const { dir, base } = tempRepo(t);
  plant(dir, { "scripts/test/zz.test.mjs": TEST });
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "P001-A.Z: a new test");
  const r = makeLint(dir, base);
  assert.equal(r.code, 0, r.out.slice(0, 3000));
});

test("an own .mjs moved since BASE from a listed folder counts as added and fails", (t) => {
  const { dir, base } = tempRepo(t, {
    "evidence/zz/probe.mjs": CLEAN,
    "scripts/lint/skip.txt": "evidence/\n",
  });
  mkdirSync(join(dir, "scripts/zz"), { recursive: true });
  git(dir, "mv", "evidence/zz/probe.mjs", "scripts/zz/probe.mjs");
  git(dir, "commit", "-q", "-m", "P001-A.Z: the probe moves into scripts/");
  const r = makeLint(dir, base);
  assert.notEqual(r.code, 0, `a moved .mjs passed:\n${r.out.slice(0, 3000)}`);
  assert.match(r.out, /scripts\/zz\/probe\.mjs: new own JavaScript/);
});

test("a BASE git cannot resolve fails, and with no tribe branch BASE never falls back to HEAD", (t) => {
  const { dir } = tempRepo(t);
  const typo = makeLint(dir, "no-such-ref");
  git(dir, "branch", "-m", "tribe", "main");
  const unset = run("make", ["-s", "-f", "lint.mk", "lint"], { cwd: dir });
  const passed = Object.entries({ typo, unset }).filter(
    ([, r]) => r.code === 0 || !r.out.includes("BASE"),
  );
  assert.deepEqual(
    passed.map(([how]) => how),
    [],
  );
});

test('an own package.json without "type": "module", or with "commonjs", fails and is named; with it, or under a skip.txt line, it passes', (t) => {
  const { dir, base } = tempRepo(t, {
    "packages/zz/package.json": NO_TYPE,
    "packages/cj/package.json": '{ "name": "cj", "type": "commonjs" }\n',
    "packages/ok/package.json": '{ "name": "ok", "type": "module" }\n',
  });
  const missing = makeLint(dir, base);
  assert.notEqual(
    missing.code,
    0,
    `a package.json with no type passed:\n${missing.out.slice(0, 3000)}`,
  );
  assert.match(missing.out, /packages\/zz\/package\.json: no "type": "module"/);
  assert.match(missing.out, /packages\/cj\/package\.json: no "type": "module"/);
  assert.doesNotMatch(missing.out, /packages\/ok\/package\.json/);
  plant(dir, {
    "scripts/lint/skip.txt":
      "packages/zz/package.json P001-A.Z\npackages/cj/package.json P001-A.Z\n",
  });
  plant(dir, { "plan/02-decision-register.md": "D-200: initial list\n" });
  git(dir, "add", "plan/02-decision-register.md");
  git(dir, "commit", "-q", "-am", "P001-A.Z: its line");
  const listed = makeLint(dir, base);
  assert.equal(listed.code, 0, listed.out.slice(0, 3000));
});

test("an own .mts, .cts, .cjs, .tsx, .jsx or .pyi fails as a type choice 6 does not allow; a skip.txt line covers it", (t) => {
  const files = ["a.mts", "b.cts", "c.cjs", "d.tsx", "e.jsx", "f.pyi"].map(
    (f) => `scripts/zz/${f}`,
  );
  const { dir, base } = tempRepo(
    t,
    Object.fromEntries(files.map((f) => [f, f.endsWith(".pyi") ? "x: int\n" : CLEAN])),
  );
  const r = makeLint(dir, base);
  assert.notEqual(r.code, 0, r.out.slice(0, 3000));
  const unnamed = files.filter(
    (f) => !r.out.includes(`${f}: a file type D-200 choice 6 does not allow`),
  );
  assert.deepEqual(unnamed, [], r.out.slice(0, 3000));
  plant(dir, { "scripts/lint/skip.txt": files.map((f) => `${f} P001-A.Z\n`).join("") });
  plant(dir, { "plan/02-decision-register.md": "D-200: initial list\n" });
  git(dir, "add", "plan/02-decision-register.md");
  git(dir, "commit", "-q", "-am", "P001-A.Z: their lines");
  const listed = makeLint(dir, base);
  assert.equal(listed.code, 0, listed.out.slice(0, 3000));
});

test("a shebang file of a type no linter reads fails with its whole fix and the marker grep reads it; a sh, python or node shebang on its own type passes, flags and versions too, and an empty file reads no shebang", (t) => {
  const odd = {
    "scripts/zz/hook": "#!/usr/bin/env python3\nimport os  # no\x71a\n",
    "scripts/zz/hook-node":
      "#!/usr/bin/env -S node --experimental-strip-types\nexport const x = 1;\n",
    "scripts/zz/z.zsh": "#!/bin/zsh\necho hi\n",
    "scripts/zz/py.sh": "#!/usr/bin/env python3\nprint(1)\n",
  };
  const fits = {
    "scripts/zz/ok.py": '#!/usr/bin/env python3\n"""A clean script."""\n\nANSWER = 42\n',
    "scripts/zz/ok.ts": "#!/usr/bin/env node\nexport const answer = 42;\n",
    "scripts/zz/ok": "#!/bin/sh\necho ok\n",
    "scripts/zz/ok-flags.ts":
      "#!/usr/bin/env -S node --experimental-strip-types\nexport const flags = 42;\n",
    "scripts/zz/ok313.py": '#!/usr/bin/env python3.13\n"""A clean script."""\n\nVERSION = 313\n',
    "scripts/zz/oku.py": '#!/usr/bin/python3 -u\n"""A clean script."""\n\nUNBUFFERED = 1\n',
    // Empty, and git lists it right after ok-flags.ts: it must not read that file's shebang.
    "scripts/zz/ok.d/.gitkeep": "",
  };
  const { dir, base } = tempRepo(t, { ...odd, ...fits });
  const r = makeLint(dir, base);
  assert.notEqual(r.code, 0, r.out.slice(0, 3000));
  const text =
    "a shebang no linter here reads for this file's type (D-200 choice 6). Fix: give a python3 script .py and a node " +
    "script .ts; write a zsh or other shell script for bash.";
  const unnamed = Object.keys(odd).filter((f) => !r.out.includes(`${f}: ${text}`));
  const named = Object.keys(fits).filter((f) => r.out.includes(`${f}: a shebang`));
  assert.deepEqual({ unnamed, named }, { unnamed: [], named: [] }, r.out.slice(0, 3000));
  assert.match(r.out, /scripts\/zz\/hook:2: an inline exception/, r.out.slice(0, 3000));
});

const skipPath = "scripts/lint/skip.txt";
const original = "scripts/lint/\nevidence/\n";
const listed = { ".githooks/pre-commit": "#!/bin/sh\nexit 0\n", [skipPath]: original + "docs/\n" };

test("once BASE has .githooks/, a line added to skip.txt fails and a removed line passes", (t) => {
  const { dir, base } = tempRepo(t, listed);
  plant(dir, { [skipPath]: original + "scripts/bad.ts P001-A.Z\n" });
  git(dir, "add", skipPath);
  const added = makeLint(dir, base);
  assert.notEqual(added.code, 0, "one new line replaced a deleted one");
  assert.ok(
    added.out.includes(
      "scripts/lint/skip.txt gained a line (D-200). Fix: remove the new line and lint the file.",
    ),
    added.out,
  );
  plant(dir, { [skipPath]: original });
  git(dir, "add", skipPath);
  const removed = makeLint(dir, base);
  assert.equal(removed.code, 0, removed.out);
});

test("once BASE has .githooks/, a file added under a listed folder fails with D-170's and D-195's fix text; a rename passes", (t) => {
  const { dir, base } = tempRepo(t, { ...listed, "evidence/old.ts": CLEAN });
  git(dir, "mv", "evidence/old.ts", "evidence/renamed.ts");
  plant(dir, { "evidence/report.md": "result\n" });
  git(dir, "add", "evidence");
  const renamed = makeLint(dir, base);
  assert.equal(renamed.code, 0, renamed.out);
  const files = {
    "evidence/new.ts": "export const y = 2;\n",
    "evidence/shell": "#!/bin/bash\necho ok\n",
    "docs/package.json": NO_TYPE,
  };
  plant(dir, files);
  git(dir, "add", "evidence", "docs");
  const added = makeLint(dir, base);
  assert.notEqual(added.code, 0, "a new file escaped lint under a listed folder");
  for (const path of Object.keys(files)) {
    const fix =
      "new code under a listed folder (D-170, D-195). Fix: commit the outputs, then delete the one-off tool or move it to scripts/ for a second real user.";
    assert.ok(added.out.includes(`${path}: ${fix}`), added.out);
  }
});
