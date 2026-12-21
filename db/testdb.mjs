// P003 U (REQ-1220): disposable databases for tests. One migrated template (production chain + the TEST-ONLY set) is built
// once per migration-file hash; each test file clones it with CREATE DATABASE … TEMPLATE and drops the clone afterwards.
//   node db/testdb.mjs template      build (or reuse) the template
//   node db/testdb.mjs bench [n]     Q-1204: ms to provide a clone, n runs (default 20)
//   node db/testdb.mjs sweep         drop leftover t_* clones
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import pg from "pg";

const ROOT = join(import.meta.dirname, "..");
const TEMPLATE = "tribe_template";
// D-223: pg-bootstrap.sh writes one file for all linked worktrees.
function envFile() {
  if (process.env.PGAPP_ENV) return process.env.PGAPP_ENV;
  const data = process.env.PGDATA || execFileSync("git",
    ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: ROOT, encoding: "utf8" }).trimEnd();
  return join(dirname(data), ".pgdata-app.env");
}

export function env() {
  const out = {};
  for (const l of readFileSync(envFile(), "utf8").split("\n")) { const i = l.indexOf("="); if (i > 0) out[l.slice(0, i)] = l.slice(i + 1); }
  return out;
}
const withDb = (url, db) => { const u = new URL(url); u.pathname = `/${db}`; return u.toString(); };
/** Connection strings for every role, pointed at database `db`. */
export function urls(db) {
  const e = env();
  return { migrator: withDb(e.PG_MIGRATOR_URL, db), app_user: withDb(e.PG_APP_USER_URL, db), app_worker: withDb(e.PG_APP_WORKER_URL, db), provisioner: withDb(e.PG_TEST_PROVISIONER_URL, db) };
}
/** PG15: the public schema belongs to the database owner (the provisioner); the migrator keeps its ledger there. */
async function grantPublic(db) { const c = new pg.Client({ connectionString: urls(db).provisioner }); await c.connect(); try { await c.query("grant create on schema public to owner_migrator"); } finally { await c.end(); } }
async function admin(fn) { const c = new pg.Client({ connectionString: env().PG_TEST_PROVISIONER_URL }); await c.connect(); try { return await fn(c); } finally { await c.end(); } }
export function migrationsHash() {
  const h = createHash("sha256");
  for (const d of ["migrations", "test-migrations"]) for (const f of readdirSync(join(ROOT, "db", d)).sort()) h.update(f).update(readFileSync(join(ROOT, "db", d, f)));
  return h.digest("hex").slice(0, 16);
}
export function migrate(db, args) {
  return execFileSync(process.execPath, [join(ROOT, "db", "migrate.mjs"), ...args], { env: { ...process.env, DATABASE_URL: urls(db).migrator }, encoding: "utf8" });
}
/** An empty database (no migrations) that owner_migrator may build in. */
export async function emptyDb(tag = "x") {
  const name = `t_${tag}_${randomBytes(4).toString("hex")}`;
  await admin(async (c) => { await c.query(`create database ${name}`); await c.query(`grant create on database ${name} to owner_migrator`); });
  await grantPublic(name);
  return { name, urls: urls(name), drop: () => dropDb(name) };
}
export async function dropDb(name) { if (!/^t_[a-z0-9_]+$/.test(name)) throw new Error("refusing to drop a non-test database"); await admin((c) => c.query(`drop database if exists ${name} with (force)`)); }
export async function ensureTemplate() {
  const hash = migrationsHash();
  const cur = await admin(async (c) => (await c.query("select shobj_description(oid, 'pg_database') d from pg_database where datname=$1", [TEMPLATE])).rows[0]);
  if (cur && cur.d === hash) return { template: TEMPLATE, hash, rebuilt: false };
  await admin(async (c) => { await c.query(`drop database if exists ${TEMPLATE} with (force)`); await c.query(`create database ${TEMPLATE}`); await c.query(`grant create on database ${TEMPLATE} to owner_migrator`); });
  await grantPublic(TEMPLATE);
  migrate(TEMPLATE, ["up", "--with-test"]);
  await admin((c) => c.query(`comment on database ${TEMPLATE} is '${hash}'`));
  return { template: TEMPLATE, hash, rebuilt: true };
}
/** A disposable migrated database cloned from the template. */
export async function cloneDb(tag = "t") {
  const name = `t_${tag}_${randomBytes(4).toString("hex")}`;
  await admin(async (c) => { await c.query(`create database ${name} template ${TEMPLATE}`); await c.query(`grant create on database ${name} to owner_migrator`); });
  return { name, urls: urls(name), drop: () => dropDb(name) };
}
const cmd = import.meta.filename === process.argv[1] ? process.argv[2] : undefined;
if (cmd === "template") ensureTemplate().then((r) => console.log(JSON.stringify(r)));
if (cmd === "bench") (async () => {
  await ensureTemplate(); const n = Number(process.argv[3] || 20); const ms = [];
  for (let i = 0; i < n; i++) { const t = performance.now(); const d = await cloneDb("bench"); ms.push(performance.now() - t); await d.drop(); }
  ms.sort((a, b) => a - b);
  console.log(JSON.stringify({ runs: n, median_ms: Math.round(ms[Math.floor(n / 2)]), min_ms: Math.round(ms[0]), max_ms: Math.round(ms[n - 1]) }));
})();
if (cmd === "sweep") admin(async (c) => { const r = await c.query("select datname from pg_database where datname ~ '^t_[a-z0-9_]+$'"); for (const { datname } of r.rows) await c.query(`drop database ${datname} with (force)`); console.log(JSON.stringify({ dropped: r.rowCount })); });
