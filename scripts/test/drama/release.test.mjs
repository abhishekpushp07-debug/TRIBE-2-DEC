// VD-103.04 (D-239): of all the lists of planted faults only eight can stop a release, those for row security, sessions and
// receipts. In a clone of this repository one file of a named list and one of an unnamed list are touched.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { appendFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ROOT, listIn, read } from "./tree.ts";

const EIGHT = {
  "specs/P002/defects/lifetimes.json": "P002-A.K.mut-lifetimes",
  "specs/P003/defects/context.json": "P003.mut-context",
  "specs/P003/defects/epoch.json": "P003.mut-epoch",
  "specs/P003/defects/roles.json": "P003.mut-roles",
  "specs/P003/defects/row-guard.json": "P003.mut-row-guard",
  "specs/P004/defects/keys.json": "P004.mut-keys",
  "specs/P004/defects/policies.json": "P004.mut-policies",
  "specs/P004/defects/retry.json": "P004.mut-retry",
};

// One file that a named and an unnamed list bind, and one that only an unnamed list binds. A migration is never changed, so
// nothing is said about it before the touch.
const SHARED = "db/migrations/0010_account_scope.sql";
const OWN = "scripts/progress.py";
/** @param {string} list @param {string} file */
const line = (list, file) =>
  `evidence/${list}/mutations.json: ${file} changed since the mutation run`;
const NAMED = line("P003.mut-row-guard", SHARED);
const UNNAMED = [line("P003.mut-commit", SHARED), line("P001-A.PROG.mut-atomic", OWN)];

test("VD-103.04 a touched file of a named and of an unnamed list: the check exits 0 and prints both, a release exits 1 for the named one only", (t) => {
  assert.deepEqual(listIn(read("gate.config.json"), "mutation"), Object.keys(EIGHT));
  const dir = mkdtempSync(join(tmpdir(), "release-"));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  execFileSync("git", ["clone", "-q", "--shared", ROOT, dir]);
  /** @param {string[]} flags */
  const gate = (...flags) => {
    const args = ["scripts/gate.mjs", "check", ...flags];
    const r = spawnSync(process.execPath, args, { cwd: dir, encoding: "utf8" });
    const [problems, stale] = ["problems", "stale_evidence"].map((key) => listIn(r.stdout, key));
    assert.ok(problems && stale);
    /** Which of the three lines these are. @param {string[]} lines */
    const ours = (lines) => [NAMED, ...UNNAMED].filter((one) => lines.includes(one));
    return { status: r.status, problems, stops: ours(problems), told: ours(stale) };
  };
  assert.deepEqual(gate().told, [], "nothing is said before the touch");
  for (const file of [SHARED, OWN]) appendFileSync(join(dir, file), "\n");

  const daily = gate();
  assert.deepEqual([daily.status, daily.problems], [0, []]);
  assert.deepEqual(daily.told, [NAMED, ...UNNAMED]);

  const release = gate("--release");
  assert.equal(release.status, 1);
  assert.deepEqual([release.stops, release.told], [[NAMED], UNNAMED]);
  const eight = Object.entries(EIGHT).flat();
  const others = release.problems.filter((text) => !eight.some((name) => text.includes(name)));
  assert.deepEqual(others, []);
});
