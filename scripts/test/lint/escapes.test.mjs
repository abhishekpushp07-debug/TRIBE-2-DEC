// L2 (specs/P001-A.LINT/spec.md R2, K18): no inline exception, and config only in scripts/lint/. Each escape the lab
// measured, added to a failing planted file, leaves `make lint` failing and naming that file. Red before 1a: today's lint
// ignores Python, shell and format, honours inline config, and lint.mk does not exist.
// T003b (the head's ruling R-d): each marker is written with an escape (\x2d is "-", \x3a is ":", \x71 is "q"), so this
// file passes LINT's own marker grep while the planted files carry the real markers.
import assert from "node:assert/strict";
import { test } from "node:test";
import { join } from "node:path";
import {
  PLANTED,
  ROOT,
  complex,
  eslint,
  makeLint,
  plant,
  planted,
  run,
  scratch,
  tempRepo,
} from "./lint-run.mjs";

const wide = () => planted("probes/inline/p1.ts"); // a line prettier breaks at width 100
const widePy = () => planted("probes/inline/f1.py"); // the same for ruff format
const z = "scripts/zz";
const PRETTIER = "// prettier\x2dignore";
const FMT = "# fmt\x3a off";
const DISABLE = "eslint\x2ddisable";
const editorconfig = "[*.sh]\nindent_style = space\nindent_size = 3\n";
const threeSpaces = '#!/usr/bin/env bash\nif true; then\n   echo "three"\nfi\n';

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

test("ESLint alone fails a described @ts-expect-error with ban-ts-comment, not only the marker grep", (t) => {
  const dir = scratch(t, join(ROOT, PLANTED));
  plant(dir, { "tsexpect.ts": planted("probes/tsexpect.ts") });
  const ids = eslint([join(dir, "tsexpect.ts")]).flatMap((r) => r.messages.map((m) => m.ruleId));
  assert.ok(
    ids.includes("@typescript-eslint/ban-ts-comment"),
    `ban-ts-comment did not fire: ${ids.join(", ")}`,
  );
});
