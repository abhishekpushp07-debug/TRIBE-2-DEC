// L2 (specs/P001-A.LINT/spec.md R2, K18): no inline exception, and config only in scripts/lint/. Each escape the lab
// measured, added to a failing planted file, leaves `make lint` failing and naming that file. Red before 1a: today's lint
// ignores Python, shell and format, honours inline config, and lint.mk does not exist.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { PLANTED, ROOT, makeLint, tempRepo } from "./lint-run.mjs";

const lab = (p) => readFileSync(join(ROOT, PLANTED, p), "utf8");
const complex = () => lab("ts/c-complexity.ts");
const wide = () => lab("probes/inline/p1.ts");  // a line prettier breaks at width 100
const widePy = () => lab("probes/inline/f1.py");  // the same for ruff format
const z = "scripts/zz";

// Each case: the files to plant, and the planted file that must stay failing.
const CASES = {
  "// prettier-ignore": [{ [`${z}/p.ts`]: `// prettier-ignore\n${wide()}` }, `${z}/p.ts`],
  "# fmt: off": [{ [`${z}/f.py`]: `# fmt: off\n${widePy()}` }, `${z}/f.py`],
  "jscpd's markers": [{ [`${z}/a.ts`]: lab("probes/inline/jscpd-marked/a.ts"), [`${z}/b.ts`]: lab("probes/inline/jscpd-marked/b.ts") }, `${z}/b.ts`],
  "#lizard forgive": [{ [`${z}/m.py`]: lab("probes/match/full8.py").replace(/^def show/m, "#lizard forgive\ndef show") }, `${z}/m.py`],
  "a stray sub/ruff.toml with ignore ALL": [{ [`${z}/sub/ruff.toml`]: lab("probes/stray/sub/ruff.toml"), [`${z}/sub/a.py`]: lab("probes/stray/sub/a.py") }, `${z}/sub/a.py`],
  "a stray .prettierignore": [{ ".prettierignore": `${z}/sub/p.ts\n`, [`${z}/.prettierignore`]: "sub/p.ts\n", [`${z}/sub/p.ts`]: lab("probes/stray/sub/p.ts") }, `${z}/sub/p.ts`],
  "a stray .prettierrc": [{ [`${z}/sub/.prettierrc`]: lab("probes/stray/sub/.prettierrc"), [`${z}/sub/p.ts`]: lab("probes/stray/sub/p.ts") }, `${z}/sub/p.ts`],
  "a stray ESLint config": [{ [`${z}/eslint.config.mjs`]: 'export default [{ ignores: ["**"] }];\n', [`${z}/c.ts`]: complex() }, `${z}/c.ts`],
  "a stray .editorconfig for shfmt": [{ ".editorconfig": "[*.sh]\nindent_style = space\nindent_size = 3\n", [`${z}/s.sh`]: '#!/usr/bin/env bash\nif true; then\n   echo "three"\nfi\n' }, `${z}/s.sh`],
  "/* eslint-disable */": [{ [`${z}/c.ts`]: `/* eslint-disable */\n${complex()}` }, `${z}/c.ts`],
  "an eslint-disable naming D-99999": [{ [`${z}/c.ts`]: `// eslint-disable-next-line complexity -- D-99999\n${complex()}` }, `${z}/c.ts`],
  "a noqa naming D-99999": [{ [`${z}/n.py`]: '"""A planted unused import."""\n\nimport os  # noqa: F401 D-99999\n' }, `${z}/n.py`],
  "a described @ts-expect-error": [{ [`${z}/e.ts`]: lab("probes/tsexpect.ts") }, `${z}/e.ts`],
  "an eslint-suppressions.json": [{ "eslint-suppressions.json": JSON.stringify({ [`${z}/c.ts`]: { complexity: { count: 1 } } }), [`${z}/c.ts`]: complex() }, `${z}/c.ts`],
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
    assert.ok(r.out.includes(failing), `make lint did not name ${failing}:\n${r.out.slice(0, 3000)}`);
  });
}
