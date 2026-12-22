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

/** @param {string} dir */
const inside = (dir) => ({ cwd: dir, encoding: /** @type {const} */ ("utf8") });
/** @param {number} start */
const since = (start) => Number(((performance.now() - start) / 1000).toFixed(1));
/** @param {unknown} said @returns {said is { gate_ok: boolean, problems: string[] }} */
const isVerdict = (said) => typeof said === "object" && said !== null && "problems" in said;
/**
 * How long the gate took, and what it has against the tree. An earlier commit may have left something: this one is not asked for it.
 * @param {string} dir @returns {[number, string[]]}
 */
function gate(dir) {
  const start = performance.now();
  const r = spawnSync(process.execPath, ["scripts/gate.mjs", "check"], inside(dir));
  const took = since(start);
  /** @type {unknown} */
  const said = JSON.parse(r.stdout);
  assert.ok(isVerdict(said));
  assert.equal(r.status, said.gate_ok ? 0 : 1, r.stderr.slice(-600));
  return [took, said.problems];
}

test("VD-103.01 one changed catalogue file with its test passes the hook and the gate, and both times are printed", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "hook-time-"));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  execFileSync("git", ["clone", "-q", "--shared", ROOT, dir]);
  for (const tools of ["node_modules", ".venv-lint"])
    symlinkSync(join(ROOT, tools), join(dir, tools));
  const [, earlier] = gate(dir);
  appendFileSync(
    join(dir, FILE),
    '\n/** The order of a list. */\nexport const CATALOGUE_ORDER = "newest";\n',
  );
  writeFileSync(join(dir, TEST), TEXT);
  execFileSync("git", ["add", FILE, TEST], { cwd: dir });
  const load = Number((loadavg()[0] ?? 99).toFixed(1));
  const [start, hook] = [
    performance.now(),
    spawnSync("bash", [".githooks/pre-commit"], inside(dir)),
  ];
  assert.equal(hook.status, 0, `${hook.stdout}${hook.stderr}`.slice(-600));
  const times = { hook: since(start), gate: 0 };
  const [took, problems] = gate(dir);
  times.gate = took;
  assert.deepEqual(problems, earlier, "the gate has nothing against this change");
  const counts = load < 5 && process.env.NODE_TEST_CONTEXT === undefined;
  console.log(JSON.stringify({ evidence: "one changed file", ...times, load, counts }));
  if (counts) assert.ok(times.hook < 6 && times.gate < 54, JSON.stringify(times));
});
