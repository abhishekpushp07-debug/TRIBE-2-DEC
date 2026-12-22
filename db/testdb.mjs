// P003 U (REQ-1220): disposable databases for tests. One migrated template (production chain + the TEST-ONLY set) is built
// once per migration-file hash; each test file clones it with CREATE DATABASE … TEMPLATE and drops the clone afterwards.
//   node db/testdb.mjs template      build (or reuse) the template
//   node db/testdb.mjs bench [n]     Q-1204: ms to provide a clone, n runs (default 20)
//   node db/testdb.mjs sweep         drop the leftover clones of this template (TESTDB_TEMPLATE), never another lane's
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import pg from "pg";

const ROOT = join(import.meta.dirname, "..");
// All linked worktrees share one cluster (D-223), so each has a template of its own, or one tree would replace another's while
// its tests run: the name it gives, else one made of its path (VD-101.03). A main checkout has the plain name.
const linked = statSync(join(ROOT, ".git"), { throwIfNoEntry: false })?.isFile() === true;
const TEMPLATE = /^tribe_template_[a-z0-9]{1,20}$/.exec(process.env.TESTDB_TEMPLATE ?? "")?.[0]
  ?? (linked ? `tribe_template_w${createHash("sha256").update(ROOT).digest("hex").slice(0, 12)}` : "tribe_template");
const DISPOSABLE = /^t_[a-z0-9_]+$/;
// D-223: pg-bootstrap.sh gives all linked worktrees one cluster, with its env file beside the data folder.
const dataDir = () => process.env.PGDATA || join(dirname(execFileSync("git",
  ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd: ROOT, encoding: "utf8" }).trimEnd()), ".pgdata");
const envFile = () => process.env.PGAPP_ENV || join(dirname(dataDir()), ".pgdata-app.env");

export function env() {
  /** @type {Record<string, string>} */
  const out = {};
  for (const l of readFileSync(envFile(), "utf8").split("\n")) { const i = l.indexOf("="); if (i > 0) out[l.slice(0, i)] = l.slice(i + 1); }
  return out;
}
/** @param {string | undefined} url @param {string} db */
const withDb = (url, db) => { const u = new URL(url ?? ""); u.pathname = `/${db}`; return u.toString(); };
/** Connection strings for every role, pointed at database `db`. @param {string} db */
export function urls(db) {
  const e = env();
  return {
    migrator: withDb(e.PG_MIGRATOR_URL, db),
    app_user: withDb(e.PG_APP_USER_URL, db),
    provisioner: withDb(e.PG_TEST_PROVISIONER_URL, db),
    // D-181, D-235. Only legacy tests ask for this login. Never let pg pick defaults.
    get app_worker() {
      const value = e.PG_APP_WORKER_URL;
      if (!value) throw new Error("testdb: no worker login configured");
      const worker = URL.canParse(value) ? new URL(value) : null;
      if (!worker || !["postgres:", "postgresql:"].includes(worker.protocol) ||
          worker.username !== "app_worker" || worker.searchParams.has("user")) {
        throw new Error("testdb: invalid worker connection");
      }
      worker.pathname = `/${db}`;
      return worker.toString();
    },
  };
}
/** PG15: the public schema belongs to the database owner (the provisioner); the migrator keeps its ledger there. */
/** @param {string} db */
async function grantPublic(db) { const c = new pg.Client({ connectionString: urls(db).provisioner }); await c.connect(); try { await c.query("grant create on schema public to owner_migrator"); } finally { await c.end(); } }
/** @template T @param {(connection: pg.Client) => Promise<T>} fn */
async function admin(fn) { const c = new pg.Client({ connectionString: env().PG_TEST_PROVISIONER_URL }); await c.connect(); try { return await fn(c); } finally { await c.end(); } }
export function migrationsHash() {
  const h = createHash("sha256");
  for (const d of ["migrations", "test-migrations"]) for (const f of readdirSync(join(ROOT, "db", d)).sort()) h.update(f).update(readFileSync(join(ROOT, "db", d, f)));
  return h.digest("hex").slice(0, 16);
}
/** @param {string} db @param {string[]} args */
export function migrate(db, args) {
  return execFileSync(process.execPath, [join(ROOT, "db", "migrate.mjs"), ...args], { env: { ...process.env, DATABASE_URL: urls(db).migrator }, encoding: "utf8" });
}
/** A new database that names the template of its lane in its comment, so a sweep finds only its own (VD-103).
 * @param {string} name @param {string} from */
const create = (name, from) => admin(async (c) => { await c.query(`create database ${name} ${from}`); await c.query(`comment on database ${name} is '${TEMPLATE}'`); await c.query(`grant create on database ${name} to owner_migrator`); });
/** An empty database (no migrations) that owner_migrator may build in. */
export async function emptyDb(tag = "x") {
  const name = `t_${tag}_${randomBytes(4).toString("hex")}`;
  await create(name, "");
  await grantPublic(name);
  return { name, urls: urls(name), drop: () => dropDb(name) };
}
/**
 * The cluster's administrator on one disposable database, to seed and observe rows that forced row security hides from every
 * login. Its socket admits the postgres OS user alone (peer), so the caller, root here, connects as that user.
 * @param {string} name
 */
export async function adminClient(name) {
  if (!DISPOSABLE.test(name)) throw new Error("refusing an administrator on a non-test database");
  const c = new pg.Client({ host: join(dataDir(), "run"), port: Number(process.env.PGPORT ?? 5432), user: "postgres", database: name });
  const me = process.geteuid?.() ?? 0;
  process.seteuid?.("postgres");
  let connected;
  try { connected = c.connect(); } finally { process.seteuid?.(me); }  // the socket is connected before connect() returns
  await connected;
  return c;
}
/** @param {string} name */
export async function dropDb(name) { if (!DISPOSABLE.test(name)) throw new Error("refusing to drop a non-test database"); await admin((c) => c.query(`drop database if exists ${name} with (force)`)); }
// One builder at a time: the test layers run at once, and the second then finds the template ready (VD-103).
export const ensureTemplate = () => admin(async (c) => { await c.query("select pg_advisory_lock(hashtext($1))", [TEMPLATE]); return buildTemplate(); });
async function buildTemplate() {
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
  await create(name, `template ${TEMPLATE}`);
  return { name, urls: urls(name), drop: () => dropDb(name) };
}
/** @param {string} [value] */
export function benchmarkRuns(value = "20") {
  const n = Number(value);
  return /^[0-9]+$/u.test(value) && Number.isSafeInteger(n) && n > 0 ? n : null;
}

const cmd = import.meta.filename === process.argv[1] ? process.argv[2] : undefined;
if (cmd === "template") ensureTemplate().then((r) => console.log(JSON.stringify(r)));
if (cmd === "bench") (async () => {
  const n = benchmarkRuns(process.argv[3]);
  if (n === null) {
    console.error("testdb bench: expected a positive decimal sample count");
    process.exitCode = 2;
    return;
  }
  await ensureTemplate();
  const ms = [];
  for (let i = 0; i < n; i++) { const t = performance.now(); const d = await cloneDb("bench"); ms.push(performance.now() - t); await d.drop(); }
  const sorted = ms.sort((a, b) => a - b).map(Math.round);
  console.log(JSON.stringify({ runs: n, median_ms: sorted[Math.floor(n / 2)], min_ms: sorted[0], max_ms: sorted[n - 1] }));
})();
if (cmd === "sweep") admin(async (c) => { const r = await c.query("select datname from pg_database where datname ~ '^t_[a-z0-9_]+$' and shobj_description(oid, 'pg_database') = $1", [TEMPLATE]); for (const { datname } of r.rows) await c.query(`drop database ${datname} with (force)`); console.log(JSON.stringify({ dropped: r.rowCount })); });
