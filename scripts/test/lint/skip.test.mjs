// L4 (specs/P001-A.LINT/spec.md R4): one list, and no new JS. In a temporary repository, each rule fails its planted case and
// passes the allowed one. The no-growth and new-file rules are 1b's (T013), so their tests are todo until then. Red before
// 1a: there is no list, no generator and no "type": "module".
import assert from "node:assert/strict";
import { readFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { PLANTED, ROOT, git, makeLint, need, plant, run, tempRepo } from "./lint-run.mjs";

const complex = () => readFileSync(join(ROOT, PLANTED, "ts/c-complexity.ts"), "utf8");
const CLEAN = "export const x = 1;\n";
const TEST =
  'import assert from "node:assert/strict";\nimport { test } from "node:test";\n\n' +
  'test("adds", () => {\n  assert.equal(1 + 1, 2);\n});\n';
const NO_GROWTH = { todo: "1b: the no-growth and new-file rules land at T013" };

test('the root package.json has "type": "module"', () => {
  /** @type {unknown} */
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  assert.ok(typeof pkg === "object" && pkg !== null && "type" in pkg, "package.json names no type");
  assert.equal(pkg.type, "module");
});

test("skip.sh writes a folder line for a folder outside the four and a <path> <pocket> line for each failing own file", (t) => {
  need("scripts/lint/skip.sh");
  const { dir, base } = tempRepo(t, {
    "backend/app.py": "import os\n",
    "scripts/zz/bad.ts": complex(),
    "scripts/zz/good.ts": CLEAN,
  });
  const r = run("bash", ["scripts/lint/skip.sh"], { cwd: dir });
  assert.equal(r.code, 0, r.out.slice(0, 3000));
  const list = readFileSync(join(dir, "scripts/lint/skip.txt"), "utf8");
  assert.match(list, /^backend\/?$/m);
  assert.match(list, /^scripts\/zz\/bad\.ts P001-A\.Z$/m);
  assert.doesNotMatch(list, /good\.ts/);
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

test(
  "once BASE has .githooks/, a line added to skip.txt fails and a removed line passes",
  NO_GROWTH,
  (t) => {
    const files = {
      ".githooks/pre-commit": "#!/bin/sh\nexec make -s lint\n",
      "scripts/zz/a.ts": complex(),
      "scripts/zz/b.ts": complex(),
    };
    const { dir, base } = tempRepo(t, {
      ...files,
      "scripts/lint/skip.txt": "scripts/zz/a.ts P001-A.Z\nscripts/zz/b.ts P001-A.Z\n",
    });
    plant(dir, {
      "scripts/lint/skip.txt":
        "scripts/zz/a.ts P001-A.Z\nscripts/zz/b.ts P001-A.Z\nscripts/zz/c.ts P001-A.Z\n",
      "scripts/zz/c.ts": complex(),
    });
    git(dir, "add", "-A");
    git(dir, "commit", "-q", "-m", "P001-A.Z: a grown list");
    const grown = makeLint(dir, base);
    assert.notEqual(grown.code, 0, "a grown skip.txt passed");
    assert.ok(grown.out.includes("skip.txt"), grown.out.slice(0, 3000));
    git(dir, "reset", "-q", "--hard", base);
    plant(dir, { "scripts/zz/b.ts": CLEAN, "scripts/lint/skip.txt": "scripts/zz/a.ts P001-A.Z\n" });
    git(dir, "commit", "-q", "-am", "P001-A.Z: b.ts fixed, its line gone");
    const shrunk = makeLint(dir, base);
    assert.equal(shrunk.code, 0, shrunk.out.slice(0, 3000));
  },
);

test(
  "once BASE has .githooks/, a file added under a listed folder fails with D-170's and D-195's fix text; a rename passes",
  NO_GROWTH,
  (t) => {
    const files = {
      ".githooks/pre-commit": "#!/bin/sh\nexec make -s lint\n",
      "backend/a.py": "import os\n",
    };
    const { dir, base } = tempRepo(t, { ...files, "scripts/lint/skip.txt": "backend/\n" });
    renameSync(join(dir, "backend/a.py"), join(dir, "backend/b.py"));
    git(dir, "add", "-A");
    git(dir, "commit", "-q", "-m", "P001-A.Z: a rename");
    const renamed = makeLint(dir, base);
    assert.equal(renamed.code, 0, renamed.out.slice(0, 3000));
    plant(dir, { "backend/new.py": "import os\n" });
    git(dir, "add", "-A");
    git(dir, "commit", "-q", "-m", "P001-A.Z: a new file under a listed folder");
    const added = makeLint(dir, base);
    assert.notEqual(added.code, 0, "a file added under a listed folder passed");
    assert.match(added.out, /backend\/new\.py/);
    assert.match(added.out, /D-170/);
    assert.match(added.out, /D-195/);
  },
);
