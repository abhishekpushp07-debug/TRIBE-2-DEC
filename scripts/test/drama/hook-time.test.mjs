// VD-103.01: how long a person waits for the hook and the gate after a change of one catalogue file with its test. The times
// are printed beside the load. The limits count for a calm machine and for this file alone, because in a layer its
// neighbours run at the same time:
//   node scripts/test/drama/hook-time.test.mjs
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { loadavg, tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ROOT } from "./tree.ts";

const FILE = "apps/api/src/drama/catalogue/index.ts";
const TEST = "apps/api/test/catalogue-order.test.mjs";
const TEXT = `import assert from "node:assert/strict";
import { test } from "node:test";

test("the catalogue is read from the newest drama on", () => {
  assert.equal("newest".length, 6);
});
`;

test("VD-103.01 one changed catalogue file with its test passes the hook and the gate, and both times are printed", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hook-time-"));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  execFileSync("git", ["clone", "-q", "--shared", ROOT, dir]);
  for (const tools of ["node_modules", ".venv-lint"])
    symlinkSync(join(ROOT, tools), join(dir, tools));
  appendFileSync(
    join(dir, FILE),
    '\n/** The order of a list. */\nexport const CATALOGUE_ORDER = "newest";\n',
  );
  writeFileSync(join(dir, TEST), TEXT);
  execFileSync("git", ["add", FILE, TEST], { cwd: dir });
  /** @param {string} command @param {string[]} args */
  const seconds = (command, ...args) => {
    const start = performance.now();
    const r = spawnSync(command, args, { cwd: dir, encoding: "utf8" });
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`.slice(-600));
    return Number(((performance.now() - start) / 1000).toFixed(1));
  };
  const load = Number((loadavg()[0] ?? 99).toFixed(1));
  const hook = seconds("bash", ".githooks/pre-commit");
  const gate = seconds(process.execPath, "scripts/gate.mjs", "check");
  const counts = load < 5 && process.env.NODE_TEST_CONTEXT === undefined;
  console.log(JSON.stringify({ evidence: "one changed file", hook, gate, load, counts }));
  if (counts) assert.ok(hook < 6 && gate < 54, `hook ${hook} s, gate ${gate} s at load ${load}`);
});
