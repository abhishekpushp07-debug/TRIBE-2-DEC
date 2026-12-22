// P003 A.D and A.S. A stand-in for runuser records argv without starting a database.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { after, test } from "node:test";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "local pg-"));
after(() => {
  rmSync(root, { recursive: true, force: true });
});
const linked = join(root, "linked");
const home = join(root, "main");
const client = "pg-local.sh";
const report = "slow-query-report.sh";
const prefix = ["-u", "postgres", "--"];
const env = {
  ...process.env,
  PATH: root + ":" + (process.env.PATH ?? "/usr/bin"),
  PGAPP_ENV: "",
  PGDATA: "",
  PGPORT: "",
  PGBIN: "",
};
writeFileSync(join(root, "runuser"), '#!/bin/sh\nprintf "%s\\n" "$@"\n', { mode: 0o700 });
execFileSync("git", ["init", "-q", home]);
execFileSync("git", [
  "-C",
  home,
  "-c",
  "user.name=test",
  "-c",
  "user.email=test@example.invalid",
  "commit",
  "-qm",
  "base",
  "--allow-empty",
]);
execFileSync("git", ["-C", home, "worktree", "add", "-q", "--detach", linked]);
mkdirSync(join(linked, "scripts"));
for (const file of [client, report]) {
  const source = join(import.meta.dirname, "..", file);
  if (existsSync(source)) copyFileSync(source, join(linked, "scripts", file));
}

/**
 * @param {string} file
 * @param {string[]} args
 * @param {Record<string, string>} overrides
 */
function invoke(file, args, overrides = {}) {
  return spawnSync("bash", [join(linked, "scripts", file), ...args], {
    env: { ...env, ...overrides },
    cwd: root,
    encoding: "utf8",
  });
}

test("local tools use the main checkout from a linked worktree", () => {
  const r = invoke(client, ["pg_dump", "-s"]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.trimEnd().split("\n"), [
    ...prefix,
    "/usr/lib/postgresql/18/bin/pg_dump",
    "-h",
    join(home, ".pgdata/run"),
    "-p",
    "5432",
    "-U",
    "postgres",
    "-s",
  ]);
});

const custom = { PGBIN: "pg binaries", PGDATA: "local data", PGPORT: "5438" };
const psql = [
  ...prefix,
  "pg binaries/psql",
  "-h",
  "local data/run",
  "-p",
  "5438",
  "-U",
  "postgres",
];

test("local tools forward overrides and arguments without splitting them", () => {
  const restore = invoke(client, ["pg_restore", "--exit-on-error"], custom);
  assert.equal(restore.status, 0);
  assert.deepEqual(restore.stdout.trimEnd().split("\n"), [
    ...psql.map((arg) => arg.replace("/psql", "/pg_restore")),
    "--exit-on-error",
  ]);
  const r = invoke(client, ["psql", "-d", "example", "-c", "select 1"], custom);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.trimEnd().split("\n"), [...psql, "-d", "example", "-c", "select 1"]);
});

test("local tools refuse an unknown command", () => {
  const r = invoke(client, ["other"]);
  assert.equal(r.status, 2);
  assert.equal(r.stdout, "");
  assert.equal(r.stderr, "usage: pg-local.sh {psql|pg_dump|pg_restore} [args...]\n");
});

test("slow query limits are positive decimal integers", () => {
  for (const limit of ["0", "1.5", "-1", "x", "4 extra"]) {
    const r = invoke(report, [limit]);
    assert.equal(r.status, 2);
    assert.equal(r.stdout, "");
    assert.equal(r.stderr, "slow-query-report: expected a positive integer limit\n");
  }
});

test("the report uses the configured cluster and database", () => {
  for (const { args, db, limit } of [
    { args: [], db: "tribe_dev", limit: "10" },
    { args: ["7", "demo"], db: "demo", limit: "7" },
  ]) {
    const r = invoke(report, args, custom);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(r.stdout.split("\n").slice(0, psql.length + 2), [...psql, "-d", db]);
    assert.deepEqual(r.stdout.match(/limit \d+/g), [`limit ${limit}`, `limit ${limit}`]);
  }
});

test("disposable databases resolve the shared configuration and both overrides", () => {
  const db = join(linked, "db");
  mkdirSync(db);
  copyFileSync(join(import.meta.dirname, "../../db/testdb.mjs"), join(db, "testdb.mjs"));
  symlinkSync(join(import.meta.dirname, "../../node_modules"), join(linked, "node_modules"), "dir");
  writeFileSync(join(home, ".pgdata-app.env"), "MARKER=shared\n");
  writeFileSync(join(linked, ".pgdata-app.env"), "MARKER=custom\n");
  const data = join(linked, "alternate data");
  const file = join(root, "explicit file");
  writeFileSync(file, "MARKER=explicit\n");
  for (const [PGDATA, PGAPP_ENV, expected] of [
    ["", "", "shared"],
    [data, "", "custom"],
    [data, file, "explicit"],
  ]) {
    const r = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        'import {env} from "./db/testdb.mjs"; console.log(env().MARKER)',
      ],
      { cwd: linked, env: { ...env, PGDATA, PGAPP_ENV }, encoding: "utf8" },
    );
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), expected);
  }
});
