import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { emptyDb } from "../testdb.mjs";

const runner = join(import.meta.dirname, "../migrate.mjs");
const usage = "usage: node db/migrate.mjs [status | up | down [positive-count]] [--with-test]\n";
const connection = "migrate: DATABASE_URL is required (value not printed)\n";

/** @param {string[]} args @param {string} message */
function check(args, message) {
  // The parser must finish before it can even require connection details.
  const result = spawnSync(process.execPath, [runner, ...args], { encoding: "utf8", env: {} });
  assert.equal(result.status, 2);
  assert.equal(result.stdout, "");
  assert.equal(result.stderr, message);
}

test("C migration command refuses unsupported operations and surplus inputs", () => {
  for (const args of [
    ["preview"],
    ["--typo"],
    ["up", "--unknown"],
    ["down", "--all"],
    ["--with-test", "up", "--with-test"],
    ["up", "1"],
    ["status", "2"],
    ["down", "2", "1"],
    ["down", "1", "up"],
    [""],
  ])
    check(args, usage);
});

test("C migration rollback accepts no fractional or unbounded counts", () => {
  for (const count of [
    "",
    "0",
    "-1",
    "1.5",
    "NaN",
    "Infinity",
    "1e2",
    "0x20",
    "+1",
    " 2",
    "2 ",
    "2a",
    "9007199254740992",
  ])
    check(["down", count], usage);
});

test("C migration command preserves valid commands and test flag positions", () => {
  for (const args of [
    [],
    ["status"],
    ["up"],
    ["down"],
    ["down", "1"],
    ["down", "999"],
    ["down", "9007199254740991"],
    ["--with-test"],
    ["--with-test", "up"],
    ["down", "--with-test", "02"],
    ["down", "1", "--with-test"],
  ])
    check(args, connection);
});

test("C rejected rollback preserves the complete ledger and valid counts are exact", async (t) => {
  const db = await emptyDb("counts");
  t.after(db.drop);
  const dir = await mkdtemp(join(tmpdir(), "count-options-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const steps = ["0001_one", "0002_two", "0003_three"];
  await Promise.all(
    steps.flatMap((name) => [
      writeFile(join(dir, name + ".sql"), "select 1;"),
      writeFile(join(dir, name + ".down.sql"), "select 1;"),
    ]),
  );
  const env = { DATABASE_URL: db.urls.migrator, MIGRATE_DIRS: dir };
  /** @param {string[]} args @returns {unknown} */
  function run(...args) {
    const result = spawnSync(process.execPath, [runner, ...args], { env, encoding: "utf8" });
    assert.equal(result.status, 0);
    return JSON.parse(result.stdout);
  }
  assert.deepEqual(run("up"), { ran: steps, adopted: [] });
  const bad = spawnSync(process.execPath, [runner, "down", "1.5"], { env, encoding: "utf8" });
  assert.deepEqual(run(), { available: steps, applied: steps, adopted: [] });
  assert.equal(bad.status, 2);
  assert.equal(bad.stderr, usage);
  assert.deepEqual(run("down"), { rolled_back: ["0003_three"], adopted: [] });
  assert.deepEqual(run("down", "2"), { rolled_back: ["0002_two", "0001_one"], adopted: [] });
  assert.deepEqual(run("status"), { available: steps, applied: [], adopted: [] });
});
