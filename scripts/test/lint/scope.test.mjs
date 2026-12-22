// L3 (specs/P001-A.LINT/spec.md R3): one scope, and every tool fails closed. lint.mk computes the own-file list once (lintable
// `git ls-files`, minus skip.txt, minus the planted folder); every tool runs from node_modules/.bin or the venv, never PATH
// or npx; tsc runs on a project generated from that list and its exit status decides. Red before 1a: lint.mk does not exist.
// T009 (the 1a fix pass): a failing git ls-files stops make; shell by shebang or .bash is linted; no command-line or
// MAKEFLAGS variable empties a list; an own .mjs reaches ESLint, tsc (with checkJs) and prettier; mypy runs --strict.
// T010 (the fix check): a sh or bash shebang with flags, or ending in CRLF, is shell; no OWN_PY, OWN_SH or SHELL from
// outside changes the verdict; mypy fails an explicit Any; a make older than 4.2 stops by its name.
// T010 round 3 (the narrow check): an sh script under a dotted folder is shell; make 4.1 and 4.1.x stop, 4.2 runs.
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
import { PLANTED, ROOT, complex, git, makeLint, plant, run, scratch } from "./lint-run.mjs";
import { tempRepo } from "./gate-run.mjs";

const BAD = "scripts/zz/bad.ts";
const CLEAN_PY = '"""A clean module."""\n\nANSWER = 42\n';
// An unquoted variable (ShellCheck's SC2086) on line 3, and a line of 101 columns (budget.sh's width) on line 4.
const UNQUOTED = `x=\${1:-}\necho $x\necho "${"x".repeat(94)}"\n`;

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
  const { dir, base } = tempRepo(t, { [BAD]: complex(), "scripts/zz/ok.py": CLEAN_PY });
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
  const r = makeLint(dir, base, { ...process.env, PATH: `${fake}:${process.env.PATH ?? ""}` });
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
  assert.ok(r.out.includes("make lint-tools"), r.out);
  assert.notEqual(r.code, 0, `make lint passed without tsc:\n${r.out.slice(0, 3000)}`);
  // If tsc disappears between preflight and the type check, the command itself must still fail.
  symlinkSync(join(real, ".bin/tsc"), join(modules, ".bin/tsc"));
  plant(dir, { "scripts/lint/budget.sh": "#!/bin/bash\nunlink node_modules/.bin/tsc\n" });
  const lost = makeLint(dir, base);
  assert.notEqual(lost.code, 0, lost.out);
  assert.match(lost.out, /node_modules\/\.bin\/tsc: No such file or directory/);
});

test("a type error in a file a hand-kept include would miss fails, with tsc's own output", (t) => {
  const odd = "db/zz/deep/odd.ts";
  const { dir, base } = tempRepo(t, { [odd]: 'export const n: number = "x";\n' });
  const r = makeLint(dir, base);
  assert.notEqual(r.code, 0, `make lint passed a type error:\n${r.out.slice(0, 3000)}`);
  assert.match(r.out, /error TS2322/);
  assert.ok(r.out.includes(odd), r.out.slice(0, 3000));
});

// P002-A.E's ruling Q1 (14 Dec): NestJS's decorators are legacy ones, which tsc reads as TC39 decorators (TS1241, TS1206)
// unless experimentalDecorators is set; erasableSyntaxOnly stays, so a parameter property still fails (TS1294).
const DECORATED = `const seen: string[] = [];

export function route(target: object, key: string | symbol, descriptor: PropertyDescriptor): void {
  seen.push(\`\${typeof target} \${String(key)} \${typeof descriptor.value}\`);
}

export function query(target: object, key: string | symbol | undefined, index: number): void {
  seen.push(\`\${typeof target} \${String(key)} \${String(index)}\`);
}

export class Health {
  @route
  public check(@query name: string): string {
    return \`\${name} \${String(seen.length)}\`;
  }
}
`;
const PARAMETER_PROPERTY = `export class Box {
  public constructor(private readonly x: number) {}

  public get value(): number {
    return this.x;
  }
}
`;

test("an own .ts with legacy method and parameter decorators passes tsc (experimentalDecorators, P002-A.E Q1)", (t) => {
  const decorated = "scripts/zz/health.ts",
    property = "scripts/zz/box.ts";
  const ok = tempRepo(t, { [decorated]: DECORATED });
  const r = makeLint(ok.dir, ok.base);
  assert.doesNotMatch(r.out, /health\.ts\(\d+,\d+\): error TS\d+/, r.out.slice(0, 3000));
  assert.equal(r.code, 0, r.out.slice(0, 3000));
  const bad = tempRepo(t, { [property]: PARAMETER_PROPERTY });
  const p = makeLint(bad.dir, bad.base);
  assert.notEqual(p.code, 0, `make lint passed a parameter property:\n${p.out.slice(0, 3000)}`);
  assert.match(p.out, /scripts\/zz\/box\.ts\(2,\d+\): error TS1294/, p.out.slice(0, 3000));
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

test("when git ls-files fails, make lint fails and says so: an unreadable repository never empties the list", (t) => {
  const { dir, base } = tempRepo(t, { [BAD]: complex() });
  const r = makeLint(dir, base, { ...process.env, GIT_DIR: join(dir, "no-such-git-dir") });
  assert.notEqual(
    r.code,
    0,
    `make lint passed with git unable to list files:\n${r.out.slice(0, 3000)}`,
  );
  assert.match(r.out, /git ls-files failed/);
});

test("an own .bash file, with a shebang or none, and an own file with no extension and a sh or bash shebang, flags, CRLF or a dotted folder too, are linted as shell, width included", (t) => {
  const files = {
    "scripts/zz/a.bash": `#!/usr/bin/env bash\n${UNQUOTED}`,
    "scripts/zz/b.bash": `# no shebang: ShellCheck reads the extension\n${UNQUOTED}`,
    "scripts/zz/tool": `#!/usr/bin/env bash\n${UNQUOTED}`,
    "scripts/zz/tool-sh": `#!/bin/sh\n${UNQUOTED}`,
    "scripts/zz/tool-e": `#!/bin/bash -e\n${UNQUOTED}`,
    "scripts/zz/tool-eu": `#! /bin/sh -eu\n${UNQUOTED}`,
    "scripts/zz/tool-env": `#!/usr/bin/env -S bash -e\n${UNQUOTED}`,
    "scripts/zz/tool-crlf": `#!/bin/bash\r\n${UNQUOTED}`,
    ".githooks/pre-commit": `#!/bin/sh\n${UNQUOTED}`,
  };
  const { dir, base } = tempRepo(t, files);
  const r = makeLint(dir, base);
  assert.notEqual(r.code, 0, `make lint passed unquoted shell:\n${r.out.slice(0, 3000)}`);
  const unnamed = Object.keys(files).filter(
    (f) =>
      !new RegExp(`${f}:3:\\d+: .*SC2086`).test(r.out) ||
      !r.out.includes(`${f}:4: 101 columns > 100`),
  );
  assert.deepEqual(unnamed, [], r.out.slice(0, 3000));
});

test("no OWN, OWN_TS_JS, OWN_PY, OWN_SH or SHELL on the command line, and no OWN in MAKEFLAGS, changes the verdict", (t) => {
  const py = "scripts/zz/bad.py",
    sh = "scripts/zz/bad.sh";
  const { dir, base } = tempRepo(t, {
    [BAD]: complex(),
    [py]: '"""An unused import."""\n\nimport os\n',
    [sh]: "#!/usr/bin/env bash\necho $1\n",
  });
  const make = ["-s", "-f", "lint.mk", "lint", `BASE=${base}`];
  /** @param {string} v */
  const set = (v) => run("make", [...make, v], { cwd: dir });
  // Each run must fail with the tool's own line for the file its list would lose: ESLint's, Ruff's F401 (by code or name),
  // ShellCheck's SC2086.
  const ts = /scripts\/zz\/bad\.ts:\d+:\d+ complexity:/,
    ruffs = /scripts\/zz\/bad\.py:3:\d+: (F401|unused-import)/,
    sc = /scripts\/zz\/bad\.sh:2:\d+: .*SC2086/;
  /** @type {Record<string, [import("./lint-run.mjs").Run, RegExp]>} */
  const runs = {
    "OWN=": [set("OWN="), ts],
    "OWN_TS_JS=": [set("OWN_TS_JS="), ts],
    "OWN_PY=": [set("OWN_PY="), ruffs],
    "OWN_SH=": [set("OWN_SH="), sc],
    "SHELL=/bin/true": [set("SHELL=/bin/true"), ts],
    ".SHELLFLAGS=-c true": [set(".SHELLFLAGS=-c true"), ts],
    "MAKEFLAGS=OWN=": [
      run("make", make, { cwd: dir, env: { ...process.env, MAKEFLAGS: "OWN=" } }),
      ts,
    ],
  };
  const passed = Object.entries(runs).filter(([, [r, line]]) => r.code === 0 || !line.test(r.out));
  assert.deepEqual(
    passed.map(([how]) => how),
    [],
  );
});

test("a make older than 4.2 (3.81, 4.1, 4.1.1) stops and names the version it needs, not a failing git; 4.2 runs lint", (t) => {
  const { dir, base } = tempRepo(t),
    guard = "GNU make 4.2 or newer is needed";
  const make = ["-s", "-f", "lint.mk", "lint", `BASE=${base}`];
  const said = ["3.81", "4.1", "4.1.1", "4.2"].map((v) => {
    const r = run("make", [...make, `MAKE_VERSION=${v}`], { cwd: dir });
    return `${v}: exit ${String(r.code)}, ${r.out.includes(guard) ? "guard" : "no guard"}`;
  });
  assert.deepEqual(said, [
    "3.81: exit 2, guard",
    "4.1: exit 2, guard",
    "4.1.1: exit 2, guard",
    "4.2: exit 0, no guard",
  ]);
});

test("an own .test.mjs is checked by ESLint, by tsc with checkJs, and by prettier, each naming it", (t) => {
  const file = "scripts/test/zz.test.mjs";
  const { dir, base } = tempRepo(t, {
    [file]: '/** @type {number} */\nexport const n = String(1);\nexport const  m = eval("1");\n',
  });
  const r = makeLint(dir, base);
  const out = {
    tsc: /zz\.test\.mjs\(2,\d+\): error TS2322/,
    eslint: /zz\.test\.mjs:3:\d+ no-eval:/,
  };
  const silent = Object.entries(out).filter(([, re]) => !re.test(r.out));
  if (!r.out.includes(`[warn] ${file}`)) silent.push(["prettier", /./]);
  assert.deepEqual(
    silent.map(([name]) => name),
    [],
    r.out.slice(0, 3000),
  );
});

test("mypy runs from the venv with its config by path, strict, no explicit Any: a list with no item type and an Any hop fail", (t) => {
  const file = "scripts/zz/size.py",
    hop = "scripts/zz/hop.py";
  const { dir, base } = tempRepo(t, {
    [file]:
      '"""A list with no item type."""\n\n\ndef size(items: list) -> int:\n    """Count the items."""\n    return len(items)\n',
    [hop]:
      '"""Any as a cast."""\n\nfrom typing import Any\n\n\ndef as_int(raw: object) -> int:\n' +
      '    """Pass the value through Any."""\n    hop: Any = raw\n    out: int = hop\n    return out\n',
  });
  const r = makeLint(dir, base);
  assert.notEqual(r.code, 0, r.out.slice(0, 3000));
  assert.match(
    r.out,
    /scripts\/zz\/size\.py:4: error: Missing type arguments for generic type "list" +\[type-arg\]/,
  );
  assert.match(
    r.out,
    /scripts\/zz\/hop\.py:8: error: Explicit "Any" is not allowed +\[explicit-any\]/,
  );
});
