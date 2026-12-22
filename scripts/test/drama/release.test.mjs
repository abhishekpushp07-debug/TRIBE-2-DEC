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

test("VD-103.04 a touched file of a named and of an unnamed list: the daily check lists both, a release stops on the named one", (t) => {
  assert.deepEqual(listIn(read("gate.config.json"), "mutation"), Object.keys(EIGHT));
  const dir = mkdtempSync(join(tmpdir(), "release-"));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  execFileSync("git", ["clone", "-q", "--shared", ROOT, dir]);
  appendFileSync(join(dir, "db/provision/roles.sql"), "-- touched\n");
  appendFileSync(join(dir, "scripts/progress.py"), "# touched\n");
  /** @param {string[]} flags */
  const gate = (...flags) => {
    const args = ["scripts/gate.mjs", "check", ...flags];
    const r = spawnSync(process.execPath, args, { cwd: dir, encoding: "utf8" });
    const [problems, stale] = ["problems", "stale_evidence"].map((key) => listIn(r.stdout, key));
    assert.ok(problems && stale);
    return { status: r.status, problems, stale };
  };
  const named = "db/provision/roles.sql changed since the mutation run";
  const unnamed = "scripts/progress.py changed since the mutation run";
  /** @param {string[]} lines @param {string} end */
  const tells = (lines, end) => lines.some((line) => line.endsWith(end));

  const daily = gate();
  assert.deepEqual([daily.status, daily.problems], [0, []]);
  assert.ok(tells(daily.stale, named) && tells(daily.stale, unnamed));

  const release = gate("--release");
  assert.equal(release.status, 1);
  assert.ok(tells(release.problems, named) && !tells(release.problems, unnamed));
  assert.ok(tells(release.stale, unnamed));
  const ours = Object.entries(EIGHT).flat();
  const others = release.problems.filter((line) => !ours.some((name) => line.includes(name)));
  assert.deepEqual(others, []);
});
