import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";
import * as db from "../../db/testdb.mjs";

test("disposable benchmark defaults to twenty and allows exact counts", () => {
  assert.equal(typeof db.benchmarkRuns, "function");
  assert.equal(db.benchmarkRuns(), 20);
  assert.equal(db.benchmarkRuns("1"), 1);
  assert.equal(db.benchmarkRuns("27"), 27);
  assert.equal(db.benchmarkRuns("9007199254740991"), Number.MAX_SAFE_INTEGER);
});

test("disposable benchmark rejects invalid counts before database setup", () => {
  const script = join(import.meta.dirname, "../../db/testdb.mjs");
  for (const count of ["0", "", "-1", "0.2", "+2", " 3", "4e2", "Infinity", "9007199254740992"]) {
    const result = spawnSync(process.execPath, [script, "bench", count], {
      env: { PGAPP_ENV: join(script, "absent") },
      encoding: "utf8",
      timeout: 5000,
    });
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "testdb bench: expected a positive decimal sample count\n");
  }
});
