// The joined tree's lists of files are longer than one argument of a program may be (128 KiB), and a recipe is one argument
// of bash: `make lint` could not start there (D-247). lint.mk hands its lists over in files since then.
import assert from "node:assert/strict";
import { test } from "node:test";
import { complex, makeLint } from "./lint-run.mjs";
import { tempRepo } from "./gate-run.mjs";

const TS = "scripts/zz/bad.ts";
const SH = "scripts/zz/bad.sh";

test("the lists of a large tree reach every tool, though together they are longer than one argument may be", (t) => {
  const folder = `scripts/zz/${"long-".repeat(20)}name`;
  /** @type {Record<string, string>} */
  const files = { [TS]: complex(), [SH]: "x=${1:-}\necho $x\n" };
  for (let n = 0; n < 400; n++) files[`${folder}/f${n}.sh`] = "#!/usr/bin/env bash\n";
  const { dir, base } = tempRepo(t, files);
  const r = makeLint(dir, base);
  assert.notEqual(r.code, 0, "two failing files passed");
  for (const named of [TS, `${SH}:2`]) assert.ok(r.out.includes(named), r.out.slice(0, 3000));
});
