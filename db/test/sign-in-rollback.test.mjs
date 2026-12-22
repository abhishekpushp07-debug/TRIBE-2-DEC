// VD-121: 0026, 0027, 0050 and 0051 can be taken back. The old shape returns exactly, with empty tables, and they apply again.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { emptyDb } from "../testdb.mjs";

const root = join(import.meta.dirname, "..");
const local = (/** @type {string[]} */ ...args) =>
  execFileSync("bash", [join(root, "../scripts/pg-local.sh"), ...args], { encoding: "utf8" });
/** A column that was dropped and made again stands last, so lines are compared without order or commas. @param {string} name */
const shapeOf = (name) =>
  local("pg_dump", "-s", "--exclude-table=public.schema_migrations", "-d", name)
    .split("\n")
    .filter((line) => line.trim() !== "" && !/^(?:--|\\|SET |SELECT pg_catalog)/u.test(line))
    .map((line) => line.replace(/,$/u, ""))
    .sort();

test("phone accounts roll back to the old shape with empty tables, and apply again", async (t) => {
  const db = await emptyDb("rollback");
  const folder = mkdtempSync(join(tmpdir(), "phone-accounts-"));
  t.after(async () => {
    rmSync(folder, { recursive: true });
    await db.drop();
  });
  const env = { ...process.env, DATABASE_URL: db.urls.migrator, MIGRATE_DIRS: folder };
  const migrate = (/** @type {string[]} */ ...args) =>
    execFileSync(process.execPath, [join(root, "migrate.mjs"), ...args], { env, encoding: "utf8" });
  const take = (/** @type {(name: string) => boolean} */ wanted) => {
    for (const name of readdirSync(join(root, "migrations")).filter(wanted)) {
      cpSync(join(root, "migrations", name), join(folder, name));
    }
  };
  const shape = () => shapeOf(db.name);
  const query = (/** @type {string} */ sql) =>
    local("psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-d", db.name, "-c", sql).trim();

  take((name) => name < "0026");
  migrate("up");
  const old = shape();
  take((name) => name.startsWith("0026") || name.startsWith("0027"));
  migrate("up");
  const fresh = shape();
  take((name) => name.startsWith("0050") || name.startsWith("0051"));
  migrate("up");
  const told = shape();
  migrate("down", "2");
  assert.deepEqual(shape(), fresh, "the guesser rule and what the list of phones says");
  query(`insert into app.accounts (phone_key, phone_hash, phone_sealed, pin_hash, age_declared_at, terms_version)
    values (1, sha256('a'), 'sealed number of a phone', '$argon2id$none', now(), '2026-12')`);
  migrate("up");
  migrate("down", "4");
  assert.deepEqual(shape(), old);
  assert.equal(query("select count(*) from app.accounts"), "0");
  migrate("up");
  assert.deepEqual(shape(), told);
});
