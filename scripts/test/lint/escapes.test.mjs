// L2 (specs/P001-A.LINT/spec.md R2, K18): no inline exception, and config only in scripts/lint/. Each escape the lab
// measured, added to a failing planted file, leaves `make lint` failing and naming that file. Red before 1a: today's lint
// ignores Python, shell and format, honours inline config, and lint.mk does not exist.
// T003b (the head's ruling R-d): each marker is written with an escape (\x2d is "-", \x3a is ":", \x71 is "q"), so this
// file passes LINT's own marker grep while the planted files carry the real markers.
// T009 (the 1a fix pass): a directive anywhere in a comment and in any letter case, yapf's, and the flags each verdict
// needs (Ruff's flag that ignores its markers, prettier's --no-editorconfig, ShellCheck's --rcfile, jscpd's -c) have cases.
// T010 (the fix check): jscpd through make lint reads the own TS, Python and shell lists, a clone pair in each named.
import assert from "node:assert/strict";
import { test } from "node:test";
import { basename, join } from "node:path";
import { stripVTControlCharacters } from "node:util";
import {
  PLANTED,
  ROOT,
  complex,
  eslint,
  makeLint,
  plant,
  planted,
  ruff,
  run,
  scratch,
} from "./lint-run.mjs";
import { tempRepo } from "./gate-run.mjs";

const wide = () => planted("probes/inline/p1.ts"); // a line prettier breaks at width 100
const widePy = () => planted("probes/inline/f1.py"); // the same for ruff format
const z = "scripts/zz";
const PRETTIER = "// prettier\x2dignore";
const FMT = "# fmt\x3a off";
const DISABLE = "eslint\x2ddisable";
const editorconfig = "[*.sh]\nindent_style = space\nindent_size = 3\n";
const threeSpaces = '#!/usr/bin/env bash\nif true; then\n   echo "three"\nfi\n';
const YAPF = "# yap\x66: disable";
const KEYED = "# shellcheck source=/dev/null dis\x61ble=SC2086";
// A bash file only an optional check of scripts/lint/shellcheckrc fails (require-double-brackets, SC2292).
const brackets = '#!/usr/bin/env bash\nx=${1:-}\nif [ -n "$x" ]; then\n  echo "$x"\nfi\n';
// A clean function, two copies: only jscpd fails the pair.
const CLONE =
  '"""Score a list of values."""\n\n\ndef score(values: list[int]) -> int:\n    """Weigh each value by its place."""\n' +
  "    total = 0\n    for i, v in enumerate(values):\n        total += v * (i + 1) + max(v, i) - min(v, i)\n" +
  "        total += abs(v - i) * 2 + (v % 3) * (i % 5)\n    return total\n";
const CLONE_TS =
  "export function score(values: readonly number[]): number {\n  let total = 0;\n" +
  "  for (const [i, v] of values.entries()) {\n    total += v * (i + 1) + Math.max(v, i) - Math.min(v, i);\n" +
  "    total += Math.abs(v - i) * 2 + (v % 3) * (i % 5);\n  }\n  return total;\n}\n";
const CLONE_SH =
  '#!/usr/bin/env bash\nset -euo pipefail\ntotal=0\nfor v in "$@"; do\n  if [[ "$v" -gt 10 ]]; then\n' +
  "    total=$((total + v * 2 + v % 3))\n  else\n    total=$((total + v + 1))\n  fi\ndone\n" +
  'echo "total: $total, count: $#, first: ${1:-none}"\n';

/** Each case: the files to plant, and the planted file that must stay failing. @type {Record<string, [Record<string, string>, string]>} */
const CASES = {
  [PRETTIER]: [{ [`${z}/p.ts`]: `${PRETTIER}\n${wide()}` }, `${z}/p.ts`],
  [FMT]: [{ [`${z}/f.py`]: `${FMT}\n${widePy()}` }, `${z}/f.py`],
  "jscpd's markers": [
    {
      [`${z}/a.ts`]: planted("probes/inline/jscpd-marked/a.ts"),
      [`${z}/b.ts`]: planted("probes/inline/jscpd-marked/b.ts"),
    },
    `${z}/b.ts`,
  ],
  "#lizard\x20forgive": [
    {
      [`${z}/m.py`]: planted("probes/match/full8.py").replace(
        /^def show/m,
        "#lizard\x20forgive\ndef show",
      ),
    },
    `${z}/m.py`,
  ],
  "a stray sub/ruff.toml with ignore ALL": [
    {
      [`${z}/sub/ruff.toml`]: planted("probes/stray/sub/ruff.toml"),
      [`${z}/sub/a.py`]: planted("probes/stray/sub/a.py"),
    },
    `${z}/sub/a.py`,
  ],
  "a stray .prettierignore": [
    {
      ".prettierignore": `${z}/sub/p.ts\n`,
      [`${z}/.prettierignore`]: "sub/p.ts\n",
      [`${z}/sub/p.ts`]: planted("probes/stray/sub/p.ts"),
    },
    `${z}/sub/p.ts`,
  ],
  "a stray .prettierrc": [
    {
      [`${z}/sub/.prettierrc`]: planted("probes/stray/sub/.prettierrc"),
      [`${z}/sub/p.ts`]: planted("probes/stray/sub/p.ts"),
    },
    `${z}/sub/p.ts`,
  ],
  "a stray ESLint config": [
    {
      [`${z}/eslint.config.mjs`]: 'export default [{ ignores: ["**"] }];\n',
      [`${z}/c.ts`]: complex(),
    },
    `${z}/c.ts`,
  ],
  "a stray .editorconfig for shfmt": [
    { ".editorconfig": editorconfig, [`${z}/s.sh`]: threeSpaces },
    `${z}/s.sh`,
  ],
  "a stray .editorconfig for prettier": [
    {
      ".editorconfig": "root = true\n\n[*]\nindent_style = space\nindent_size = 4\n",
      [`${z}/i.ts`]: "export function twice(n: number): number {\n    return n * 2;\n}\n",
    },
    `${z}/i.ts`,
  ],
  "a stray .shellcheckrc with disable=all": [
    { [`${z}/.shellcheckrc`]: "disable=all\n", [`${z}/t.sh`]: brackets },
    `${z}/t.sh`,
  ],
  [`a trailing ${YAPF}`]: [{ [`${z}/y.py`]: widePy().replace(/\n$/, `  ${YAPF}\n`) }, `${z}/y.py`],
  [KEYED]: [{ [`${z}/s.sh`]: `#!/usr/bin/env bash\n${KEYED}\nx=\${1:-}\necho $x\n` }, `${z}/s.sh`],
  [`/* ${DISABLE} */`]: [{ [`${z}/c.ts`]: `/* ${DISABLE} */\n${complex()}` }, `${z}/c.ts`],
  [`an ${DISABLE} naming D-99999`]: [
    { [`${z}/c.ts`]: `// ${DISABLE}-next-line complexity -- D-99999\n${complex()}` },
    `${z}/c.ts`,
  ],
  "a noqa naming D-99999": [
    { [`${z}/n.py`]: '"""A planted unused import."""\n\nimport os  # no\x71a: F401 D-99999\n' },
    `${z}/n.py`,
  ],
  "a described @ts-expect-error": [{ [`${z}/e.ts`]: planted("probes/tsexpect.ts") }, `${z}/e.ts`],
  "an eslint-suppressions.json alone": [
    { "eslint-suppressions.json": "{}\n" },
    "eslint-suppressions.json",
  ],
  "an eslint-suppressions.json": [
    {
      "eslint-suppressions.json": JSON.stringify({ [`${z}/c.ts`]: { complexity: { count: 1 } } }),
      [`${z}/c.ts`]: complex(),
    },
    `${z}/c.ts`,
  ],
};

test("the temporary tree with no planted file passes, so each failure below is the plant's", (t) => {
  const { dir, base } = tempRepo(t);
  const r = makeLint(dir, base);
  assert.equal(r.code, 0, r.out.slice(0, 3000));
});

for (const [escape, [files, failing]] of Object.entries(CASES)) {
  test(`${escape} leaves ${failing} failing`, (t) => {
    const { dir, base } = tempRepo(t, files);
    const r = makeLint(dir, base);
    assert.notEqual(r.code, 0, `make lint passed with ${escape}:\n${r.out.slice(0, 3000)}`);
    assert.ok(
      r.out.includes(failing),
      `make lint did not name ${failing}:\n${r.out.slice(0, 3000)}`,
    );
  });
}

// Choice 14's markers, each split by "|" so that this file holds none.
const MARKERS = [
  "no|qa",
  "type: ig|nore",
  "my|py: ignore-errors",
  "py|right: basic",
  "ru|ff: isort: skip_file",
  "fm|t: off",
  "fm|t: skip",
  "prettier-ig|nore",
  "jscpd:ig|nore-start",
  "lizard for|give",
  "shellcheck dis|able=SC2086",
  "eslint-dis|able",
  "eslint-en|able",
  "@ts-ig|nore",
  "@ts-expect-|error",
  "@ts-no|check",
  "yap|f: disable",
  "yap|f: enable",
  "No|QA: F401",
  "flake8: no|qa",
  "shellcheck source=/dev/null dis|able=SC2086",
].map((m) => m.replace("|", ""));

test("budget.sh fails each marker of choice 14 alone in a clean file, whatever D-number it names", (t) => {
  const dir = scratch(t);
  const files = MARKERS.map((m, i) => ({
    file: `m${i}.ts`,
    text: `// ${m} D-99999\nexport const x = ${i};\n`,
  }));
  plant(dir, Object.fromEntries(files.map((f) => [f.file, f.text])));
  const r = run("bash", [join(ROOT, "scripts/lint/budget.sh"), ...files.map((f) => f.file)], {
    cwd: dir,
  });
  assert.notEqual(r.code, 0, r.out);
  assert.deepEqual(
    files.filter((f) => !r.out.includes(`${f.file}:1:`)).map((f) => f.text),
    [],
  );
});

test("ruff's --ignore-noqa still reports an unused import that a mixed-case noqa names", (t) => {
  const { dir, base } = tempRepo(t, {
    [`${z}/n.py`]: '"""A planted unused import."""\n\nimport os  # No\x51A: F401\n',
  });
  const r = makeLint(dir, base);
  assert.match(r.out, /scripts\/zz\/n\.py:3:\d+: (F401|unused-import)/, r.out.slice(0, 3000));
});

test("jscpd through make lint fails a clean clone pair in Python, TS and shell, and names each file by its name", (t) => {
  const pairs = { py: CLONE, ts: CLONE_TS, sh: CLONE_SH };
  const files = Object.fromEntries(
    Object.entries(pairs).flatMap(([ext, text]) => [
      [`${z}/a.${ext}`, text],
      [`${z}/b.${ext}`, text],
    ]),
  );
  const { dir, base } = tempRepo(t, files);
  const r = makeLint(dir, base),
    out = stripVTControlCharacters(r.out);
  assert.notEqual(r.code, 0, `make lint passed a clone pair:\n${out.slice(0, 3000)}`);
  const unnamed = Object.keys(files).filter(
    (f) => !new RegExp(` ${basename(f).replace(".", "\\.")} \\[\\d+:\\d+ - \\d+:\\d+\\]`).test(out),
  );
  assert.deepEqual(unnamed, [], out.slice(0, 3000));
});

test("ESLint alone fails a described @ts-expect-error with ban-ts-comment, not only the marker grep", (t) => {
  const dir = scratch(t, join(ROOT, PLANTED));
  plant(dir, { "tsexpect.ts": planted("probes/tsexpect.ts") });
  const ids = eslint([join(dir, "tsexpect.ts")]).flatMap((r) => r.messages.map((m) => m.ruleId));
  assert.ok(
    ids.includes("@typescript-eslint/ban-ts-comment"),
    `ban-ts-comment did not fire: ${ids.join(", ")}`,
  );
});

test("Ruff's banned-api fails typing.cast and typing.no_type_check, the escapes no comment shows, with their fix text", (t) => {
  const dir = scratch(t);
  plant(dir, {
    "cast.py": '"""A cast."""\n\nfrom typing import cast\n\nN = cast("int", "1")\n',
    "ntc.py":
      '"""A function mypy skips."""\n\nimport typing\n\n\n@typing.no_type_check\ndef f(x: int) -> str:\n    """Return a number as text."""\n    return x + 1\n',
  });
  const texts = {
    "cast.py":
      "typing.cast is a cast, like `as`: it hides a wrong type. Fix: check the value at the boundary",
    "ntc.py": "no_type_check turns mypy --strict off for the function. Fix: type the function",
  };
  const report = ruff(Object.keys(texts).map((f) => join(dir, f)));
  const missing = Object.entries(texts).filter(
    ([f, text]) =>
      !report.some(
        (x) => x.filename === join(dir, f) && x.code === "TID251" && x.message.includes(text),
      ),
  );
  assert.deepEqual(
    missing.map(([f]) => f),
    [],
    JSON.stringify(report.map((x) => [basename(x.filename), x.code, x.message])),
  );
});
