// L1 (specs/P001-A.LINT/spec.md R1): one number per concern, at one width. Every planted bad case fails with its rule id, and
// a custom rule with its exact fix text; every .ok case passes; each number passes at its value and fails one past it; a
// planted tree with two part folders fails a cross-part import and passes one through api.ts. Red before 1a: no config.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { test } from "node:test";
import { PLANTED, PY_NUMBERS, ROOT, TS_NUMBERS, eslint, need, plant, ruff, run, scratch, tool } from "./lint-run.mjs";

const DROPPED = ["sonarjs/cognitive-complexity", "max-statements", "unicorn/max-nested-calls", "PLR0912", "PLR0911", "PLR0917"];
const SKIP_FIX = "make the test pass now; if it cannot pass in this pocket, delete it, set the pocket's ledger status to "
  + "`blocked` and write what blocks it (D13, D-177)";
const ONLY_FIX = "remove `.only`";
const TSC_ONLY = "t44-unreachable.bad.ts";  // the one TS miss that tsc covers (lab measurements, planted.sh section 4)
const ids = (r) => new Set(r.messages.map((m) => m.ruleId ?? "(no rule id)"));
const byPath = (report) => new Map(report.map((r) => [r.filePath.slice(ROOT.length + 1), r]));

test("the planted TS and JS cases: each expected rule fires, no absent or dropped rule does", () => {
  const expected = JSON.parse(readFileSync(join(ROOT, PLANTED, "expected.json"), "utf8"));
  const report = byPath(eslint([`${PLANTED}/ts`]));
  const wrong = [];
  for (const [key, { expect, absent }] of Object.entries(expected)) {
    const file = key.replace(/^zz-synth\/planted\//, `${PLANTED}/ts/`), got = report.has(file) ? ids(report.get(file)) : null;
    if (!got) { wrong.push(`${file}: not linted`); continue; }
    for (const id of expect) if (!DROPPED.includes(id) && !got.has(id)) wrong.push(`${file}: ${id} did not fire`);
    for (const id of [...absent, ...DROPPED]) if (got.has(id)) wrong.push(`${file}: ${id} fired`);
  }
  assert.deepEqual(wrong, []);
});

test("the agent-pattern files: each .bad. file gets a finding, each .ok. file none, t05-fnlen.ok.ts among them", () => {
  const report = eslint([`${PLANTED}/agent/ts`]), name = (r) => basename(r.filePath);
  assert.ok(report.some((r) => name(r) === "t05-fnlen.ok.ts"), "t05-fnlen.ok.ts was not linted");
  const uncaught = report.filter((r) => /\.bad\./.test(name(r)) && name(r) !== TSC_ONLY && !r.messages.length).map(name);
  const flagged = report.filter((r) => /\.ok\./.test(name(r)) && r.messages.length).map((r) => `${name(r)}: ${[...ids(r)]}`);
  assert.deepEqual({ uncaught, flagged }, { uncaught: [], flagged: [] });
});

test("the skip and focus rules name their fix in D-200's words", () => {
  const [r] = eslint([`${PLANTED}/agent/ts/t51-skiptests.bad.test.ts`]), texts = r.messages.map((m) => m.message);
  assert.ok(texts.some((t) => t.includes(SKIP_FIX)), `no message names the skip fix:\n${texts.join("\n")}`);
  assert.ok(texts.some((t) => t.includes(ONLY_FIX)), `no message names the focus fix:\n${texts.join("\n")}`);
});

test("the agent formatter prints one line per problem with its fix: complexity names a switch over a union or an early return", () => {
  need("scripts/lint/agent-format.ts");
  const file = `${PLANTED}/ts/c-complexity.ts`;
  const r = run(tool("eslint"), ["-c", "scripts/lint/eslint.config.mjs", "-f", "./scripts/lint/agent-format.ts", file]);
  const line = r.out.split("\n").find((l) => l.includes(file) && l.includes("complexity"));
  assert.ok(line, `no complexity line for ${file}:\n${r.out.slice(0, 2000)}`);
  assert.match(line, /switch/);
  assert.match(line, /early return/);
});

test("TS and JS numbers: each passes at its value and fails one past it", (t) => {
  const dir = scratch(t, join(ROOT, PLANTED)), cases = [];
  for (const [rule, [n, gen]] of Object.entries(TS_NUMBERS)) {
    for (const k of [n, n + 1]) cases.push({ rule, k, fails: k > n, path: join(dir, `${rule.replace(/\W/g, "_")}-${k}.ts`) });
    for (const c of cases.slice(-2)) writeFileSync(c.path, gen(c.k));
  }
  const report = new Map(eslint(cases.map((c) => c.path)).map((r) => [r.filePath, ids(r)]));
  const wrong = cases.filter((c) => (report.get(c.path)?.has(c.rule) ?? false) !== c.fails).map((c) => `${c.rule} at ${c.k}`);
  assert.deepEqual(wrong, []);
});

test("Python numbers: each passes at its value and fails one past it", (t) => {
  const dir = scratch(t), cases = [];
  for (const [code, [n, gen]] of Object.entries(PY_NUMBERS)) {
    for (const k of [n, n + 1]) cases.push({ code, k, fails: k > n, path: join(dir, `${code}_${k}.py`) });
    for (const c of cases.slice(-2)) writeFileSync(c.path, gen(c.k));
  }
  const report = ruff(cases.map((c) => c.path));
  const wrong = cases.filter((c) => report.some((f) => f.filename === c.path && f.code === c.code) !== c.fails);
  assert.deepEqual(wrong.map((c) => `${c.code} at ${c.k}`), []);
});

const variant = (i) => `@dataclass(frozen=True)\nclass V${i}:\n    """Variant ${i}."""\n\n    x: int\n`;
const matchFile = (n, never) => `"""A match over a union of ${n} variants."""\n\nfrom dataclasses import dataclass\n`
  + `${never ? "from typing import assert_never\n" : ""}\n\n${Array.from({ length: n }, (_, i) => variant(i)).join("\n\n")}\n\n`
  + `type Shape = ${Array.from({ length: n }, (_, i) => `V${i}`).join(" | ")}\n\n\ndef show(s: Shape) -> str:\n`
  + `    """Name the variant."""\n    match s:\n${Array.from({ length: n }, (_, i) => `        case V${i}():\n            return "v${i}"`).join("\n")}\n`
  + `${never ? "        case _:\n            assert_never(s)\n" : ""}`;

test("Python matches: a 7-variant match and a 6-variant one ending in assert_never pass; the lab's 8-variant ones fail C901", (t) => {
  const dir = scratch(t);
  plant(dir, { "match7.ok.py": matchFile(7, false), "match6_never.ok.py": matchFile(6, true) });
  const bad = ["full8.py", "m8.py"].map((f) => join(ROOT, PLANTED, "probes/match", f));
  const report = ruff([join(dir, "match7.ok.py"), join(dir, "match6_never.ok.py"), ...bad]);
  assert.deepEqual(report.filter((f) => !bad.includes(f.filename)).map((f) => `${basename(f.filename)}: ${f.code}`), []);
  for (const f of bad) assert.ok(report.some((x) => x.filename === f && x.code === "C901"), `${basename(f)}: C901 did not fire`);
});

test("the boundary zones: with two part folders, a cross-part import fails and one through api.ts passes", () => {
  const tree = join(ROOT, PLANTED, "probes/bnd"), files = ["apps/api/src/feed/bad.ts", "apps/api/src/feed/ok.ts"];
  const report = new Map(eslint(files, tree).map((r) => [r.filePath.slice(tree.length + 1), r.messages]));
  const zone = (f) => (report.get(f) ?? []).some((m) => /no-restricted-paths/.test(m.ruleId ?? ""));
  assert.deepEqual({ bad: zone(files[0]), ok: zone(files[1]) }, { bad: true, ok: false });
});

test("tsc with scripts/lint/tsconfig.json fails the unreachable code ESLint misses", (t) => {
  need("scripts/lint/tsconfig.json");
  const dir = scratch(t), project = join(dir, "tsconfig.json");
  const files = [join(ROOT, PLANTED, "agent/ts", TSC_ONLY)];
  writeFileSync(project, JSON.stringify({ extends: join(ROOT, "scripts/lint/tsconfig.json"), files, compilerOptions: { noEmit: true } }));
  const r = run(tool("tsc"), ["-p", project]);
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /TS7027/);
});

test("budget.sh: a shell line of 100 columns passes and 101 fails; a Python file of 250 lines passes and 251 fails", (t) => {
  need("scripts/lint/budget.sh");
  const dir = scratch(t), line = (w) => `echo "${"x".repeat(w - 7)}"\n`;
  const py = (n) => Array.from({ length: n }, (_, i) => `a${i} = ${i}\n`).join("");
  plant(dir, { "ok.sh": `#!/usr/bin/env bash\n${line(100)}`, "bad.sh": `#!/usr/bin/env bash\n${line(101)}`, "ok.py": py(250), "bad.py": py(251) });
  const verdict = (f) => run("bash", [join(ROOT, "scripts/lint/budget.sh"), f], { cwd: dir }).code === 0;
  assert.deepEqual(["ok.sh", "bad.sh", "ok.py", "bad.py"].map(verdict), [true, false, true, false]);
});

test("budget.sh: scripts/progress.py has its own cap, 420 lines, naming D-166", (t) => {
  need("scripts/lint/budget.sh");
  const dir = scratch(t), py = (n) => Array.from({ length: n }, (_, i) => `a${i} = ${i}\n`).join("");
  const check = (n) => { plant(dir, { "scripts/progress.py": py(n) }); return run("bash", [join(ROOT, "scripts/lint/budget.sh"), "scripts/progress.py"], { cwd: dir }); };
  assert.equal(check(420).code, 0, "420 lines must pass");
  const over = check(421);
  assert.notEqual(over.code, 0, "421 lines must fail");
  assert.match(over.out, /D-166/);
});
