// L1 (specs/P001-A.LINT/spec.md R1): one number per concern, at one width. Every planted bad case fails with its rule id, and
// a custom rule with its exact fix text; every .ok case passes; each number passes at its value and fails one past it; a
// planted tree with two part folders fails a cross-part import and passes one through api.ts. Red before 1a: no config.
// T003b (the head's ruling R-c): the planted set follows D-200 where the lab set contradicts it.
// T009 (the 1a fix pass): each custom message is held per planted line (planted/fix-texts.json), the scale rules among them.
// T010 (the fix check): the skip, stub and catch lines of t16b, t37b, t51b and t51c, and the options and node:test import texts.
// T010 round 3 (the narrow check): t51b's held, spread, 4th-argument, member and call forms, t51c's only and expectFailure,
// t37b's RangeError and stub callees, t16b's -1 and void; the pass sides in t16b, t37b, t51d and t51e's .ok files.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { test } from "node:test";
import {
  CLONES,
  NEVER_ARM,
  PLANTED,
  PY_NUMBERS,
  ROOT,
  TS_NUMBERS,
  eslint,
  expected,
  fixTexts,
  matchFile,
  need,
  numberCases,
  plant,
  plantedPath,
  pyLines,
  pytool,
  ruff,
  run,
  scratch,
  tool,
  wide,
} from "./lint-run.mjs";

/** @typedef {import("./lint-run.mjs").LintResult} LintResult */

const DROPPED_TS = ["sonarjs/cognitive-complexity", "max-statements", "unicorn/max-nested-calls"];
const DROPPED = [...DROPPED_TS, "PLR0912", "PLR0911", "PLR0917"];
const FORMAT = "./scripts/lint/agent-format.ts";
const SCALE_OK = `${PLANTED}/probes/bnd/apps/api/src/scale/ok.ts`; // D-194's allowed forms in apps/api/src
const TSC_ONLY = "t44-unreachable.bad.ts"; // the one TS miss that tsc covers (lab measurements, planted.sh section 4)
// D-200 leaves these two to the review questions (M12): no lint rule catches them, so they are not bad cases here.
const REVIEW_ONLY = ["t38-narrate.bad.ts", "t40-trivial.bad.ts"];
// Choice 14: ESLint 10 reports an inline config comment under noInlineConfig with its message and no rule id.
const INLINE = "(no-inline-config)";
const INLINE_MESSAGE = "has no effect because you have 'noInlineConfig' setting";
const CONFIG = join(ROOT, "scripts/lint/eslint.config.mjs");
/** @param {LintResult} r */
const ids = (r) => new Set(r.messages.map((m) => m.ruleId ?? "(no rule id)"));
/** @param {LintResult} r */
const name = (r) => basename(r.filePath);
/** @param {LintResult[]} report */
const byPath = (report) => new Map(report.map((r) => [r.filePath.slice(ROOT.length + 1), r]));

/**
 * The wrong verdicts for one planted file: an expected rule that did not fire, or an absent or dropped one that did.
 * @param {string} file
 * @param {{ expect: string[], absent: string[] }} want
 * @param {Set<string>} got
 */
function wrongFor(file, want, got) {
  const missed = want.expect.filter((id) => id !== INLINE && !DROPPED.includes(id) && !got.has(id));
  const fired = [...want.absent, ...DROPPED].filter((id) => got.has(id));
  return [
    ...missed.map((id) => `${file}: ${id} did not fire`),
    ...fired.map((id) => `${file}: ${id} fired`),
  ];
}

test("the planted TS and JS cases: each expected rule fires, no absent or dropped rule does", () => {
  const report = byPath(eslint([`${PLANTED}/ts`]));
  const wrong = expected().flatMap(([key, want]) => {
    const file = plantedPath(key),
      r = report.get(file);
    return r ? wrongFor(file, want, ids(r)) : [`${file}: not linted`];
  });
  assert.deepEqual(wrong, []);
});

test("the inline config cases fail with ESLint 10's message and a failing exit, not a rule id", () => {
  const files = expected()
    .filter(([, want]) => want.expect.includes(INLINE))
    .map(([key]) => plantedPath(key));
  assert.ok(files.length > 0, `no planted case expects ${INLINE}`);
  const silent = eslint(files).filter(
    (r) => !r.messages.some((m) => m.ruleId === null && m.message.includes(INLINE_MESSAGE)),
  );
  assert.deepEqual(silent.map(name), []);
  const passing = files.filter(
    (f) => run(tool("eslint"), ["-c", CONFIG, "--max-warnings", "0", f]).code === 0,
  );
  assert.deepEqual(passing, []);
});

test("the agent-pattern files: each .bad. file gets a finding, each .ok. file none, t05-fnlen.ok.ts among them", () => {
  const report = eslint([`${PLANTED}/agent/ts`]),
    excused = [TSC_ONLY, ...REVIEW_ONLY];
  assert.ok(
    report.some((r) => name(r) === "t05-fnlen.ok.ts"),
    "t05-fnlen.ok.ts was not linted",
  );
  const bad = report.filter((r) => name(r).includes(".bad.") && !excused.includes(name(r)));
  const uncaught = bad.filter((r) => r.messages.length === 0).map(name);
  const flagged = report
    .filter((r) => name(r).includes(".ok.") && r.messages.length > 0)
    .map((r) => `${name(r)}: ${[...ids(r)].join(",")}`);
  assert.deepEqual({ uncaught, flagged }, { uncaught: [], flagged: [] });
});

test("each custom rule fails each planted line with its exact fix text, D-194's scale rules among them; the allowed forms pass", () => {
  const cases = fixTexts("fix-texts.json");
  const files = [...new Set(cases.map((c) => `${PLANTED}/${c.file}`)), SCALE_OK];
  const lines = run(tool("eslint"), ["-c", CONFIG, "-f", FORMAT, ...files]).out.split("\n");
  const want = cases.flatMap((c) =>
    c.lines.map((n) => [`${PLANTED}/${c.file}:${String(n)}:`, ` ${c.rule}: `, c.text]),
  );
  /** @param {string[]} parts */
  const shown = (parts) => lines.some((l) => parts.every((p) => l.includes(p)));
  const missing = want.filter((parts) => !shown(parts)).map((parts) => parts.slice(0, 2).join(""));
  assert.deepEqual(missing, []);
  const allowed = lines.filter((l) => l.startsWith(SCALE_OK));
  assert.deepEqual(allowed, []);
});

test("the agent formatter prints one line per problem with its fix: complexity names a switch over a union or an early return", () => {
  need("scripts/lint/agent-format.ts");
  const file = `${PLANTED}/ts/c-complexity.ts`;
  const r = run(tool("eslint"), [
    "-c",
    "scripts/lint/eslint.config.mjs",
    "-f",
    "./scripts/lint/agent-format.ts",
    file,
  ]);
  const line = r.out.split("\n").find((l) => l.includes(file) && l.includes("complexity"));
  assert.ok(line !== undefined, `no complexity line for ${file}:\n${r.out.slice(0, 2000)}`);
  assert.match(line, /switch/);
  assert.match(line, /early return/);
});

test("TS and JS numbers: each passes at its value and fails one past it, max-lines-per-function in a test too", (t) => {
  const dir = scratch(t, join(ROOT, PLANTED));
  const cases = Object.entries(TS_NUMBERS).flatMap(([rule, number]) =>
    numberCases(dir, rule, number),
  );
  for (const c of cases) writeFileSync(c.path, c.gen(c.k));
  const report = new Map(eslint(cases.map((c) => c.path)).map((r) => [r.filePath, ids(r)]));
  const wrong = cases.filter((c) => (report.get(c.path)?.has(c.rule) ?? false) !== c.fails);
  assert.deepEqual(
    wrong.map((c) => `${c.rule} at ${c.k} in ${c.ext}`),
    [],
  );
});

test("Python numbers: each passes at its value and fails one past it", (t) => {
  const dir = scratch(t);
  const cases = Object.entries(PY_NUMBERS).flatMap(([code, [n, gen]]) =>
    [n, n + 1].map((k) => ({ code, k, gen, fails: k > n, path: join(dir, `${code}_${k}.py`) })),
  );
  for (const c of cases) writeFileSync(c.path, c.gen(c.k));
  const report = ruff(cases.map((c) => c.path));
  const fired = new Set(report.map((f) => `${f.filename} ${f.code}`));
  const wrong = cases.filter((c) => fired.has(`${c.path} ${c.code}`) !== c.fails);
  assert.deepEqual(
    wrong.map((c) => `${c.code} at ${c.k}`),
    [],
  );
});

test("Python matches: a 7-variant match and a 6-variant one ending in assert_never pass; the lab's 8-variant ones fail C901", (t) => {
  const dir = scratch(t);
  plant(dir, {
    "match7.ok.py": matchFile(7, "", ""),
    "match6_never.ok.py": matchFile(6, "from typing import assert_never\n", NEVER_ARM),
  });
  const bad = ["full8.py", "m8.py"].map((f) => join(ROOT, PLANTED, "probes/match", f));
  const report = ruff([join(dir, "match7.ok.py"), join(dir, "match6_never.ok.py"), ...bad]);
  const okFindings = report.filter((f) => !bad.includes(f.filename));
  assert.deepEqual(
    okFindings.map((f) => `${basename(f.filename)}: ${f.code}`),
    [],
  );
  const c901 = new Set(report.filter((f) => f.code === "C901").map((f) => f.filename));
  for (const f of bad) assert.ok(c901.has(f), `${basename(f)}: C901 did not fire`);
});

test("the boundary zones: with two part folders, a cross-part import fails with its fix text and one through api.ts passes", () => {
  const tree = join(ROOT, PLANTED, "probes/bnd"),
    files = ["apps/api/src/feed/bad.ts", "apps/api/src/feed/ok.ts"];
  const door = "Fix: import ../auth/api.ts, the part's one door (D-200 choice 10).";
  const zoned = new Set(
    eslint(files, tree)
      .filter((r) =>
        r.messages.some(
          (m) => (m.ruleId ?? "").includes("no-restricted-paths") && m.message.includes(door),
        ),
      )
      .map((r) => r.filePath.slice(tree.length + 1)),
  );
  assert.deepEqual(
    { bad: zoned.has(files[0] ?? ""), ok: zoned.has(files[1] ?? "") },
    { bad: true, ok: false },
  );
});

test("tsc with scripts/lint/tsconfig.json fails the unreachable code ESLint misses", (t) => {
  need("scripts/lint/tsconfig.json");
  const dir = scratch(t),
    project = join(dir, "tsconfig.json");
  const files = [join(ROOT, PLANTED, "agent/ts", TSC_ONLY)];
  const extend = join(ROOT, "scripts/lint/tsconfig.json");
  writeFileSync(
    project,
    JSON.stringify({ extends: extend, files, compilerOptions: { noEmit: true } }),
  );
  const r = run(tool("tsc"), ["-p", project]);
  assert.notEqual(r.code, 0, r.out);
  assert.match(r.out, /TS7027/);
});

test("budget.sh: a shell line of 100 columns passes and 101 fails; a Python file of 250 lines passes and 251 fails", (t) => {
  need("scripts/lint/budget.sh");
  const dir = scratch(t);
  /** @param {number} w */
  const line = (w) => `echo "${"x".repeat(w - 7)}"\n`;
  plant(dir, {
    "ok.sh": `#!/usr/bin/env bash\n${line(100)}`,
    "bad.sh": `#!/usr/bin/env bash\n${line(101)}`,
    "ok.py": pyLines(250),
    "bad.py": pyLines(251),
  });
  /** @param {string} f */
  const verdict = (f) =>
    run("bash", [join(ROOT, "scripts/lint/budget.sh"), f], { cwd: dir }).code === 0;
  assert.deepEqual(["ok.sh", "bad.sh", "ok.py", "bad.py"].map(verdict), [true, false, true, false]);
});

test("budget.sh: scripts/progress.py has its own cap, 420 lines, naming D-166", (t) => {
  need("scripts/lint/budget.sh");
  const dir = scratch(t);
  /** @param {number} n */
  const check = (n) => {
    plant(dir, { "scripts/progress.py": pyLines(n) });
    return run("bash", [join(ROOT, "scripts/lint/budget.sh"), "scripts/progress.py"], { cwd: dir });
  };
  assert.equal(check(420).code, 0, "420 lines must pass");
  const over = check(421);
  assert.notEqual(over.code, 0, "421 lines must fail");
  assert.match(over.out, /D-166/);
});

test("the format width: prettier and ruff format keep a line of 100 columns and break one of 101", (t) => {
  const dir = scratch(t),
    at = { cwd: dir };
  const ts = ["w100.ts", "w101.ts"],
    py = ["w100.py", "w101.py"];
  plant(dir, { "w100.ts": wide(100, "ts"), "w101.ts": wide(101, "ts") });
  plant(dir, { "w100.py": wide(100, "py"), "w101.py": wide(101, "py") });
  /** @param {string} f */
  const config = (f) => ["--config", join(ROOT, "scripts/lint", f)];
  const out = [
    run(tool("prettier"), ["--check", ...config("prettier.json"), "--no-editorconfig", ...ts], at),
    run(pytool("ruff"), ["format", "--no-cache", ...config("ruff.toml"), "--check", ...py], at),
  ]
    .map((r) => r.out)
    .join("\n");
  assert.deepEqual(
    [...ts, ...py].map((f) => out.includes(f)),
    [false, true, false, true],
    out,
  );
});

test("jscpd -k 50 -l 4: the smallest clone it reports fails; one a token or a line short of it passes", (t) => {
  const config = join(ROOT, "scripts/lint/jscpd.json");
  const reported = Object.entries(CLONES).filter(([, lines]) => {
    const dir = scratch(t),
      block = lines.join("\n");
    plant(dir, { "a.ts": `${block}\nconst tailA = 1;\n`, "b.ts": `${block}\nlet tailB = 2;\n` });
    return run(tool("jscpd"), ["-c", config, "a.ts", "b.ts"], { cwd: dir }).code !== 0;
  });
  assert.deepEqual(
    reported.map(([n]) => n),
    ["at"],
  );
});
