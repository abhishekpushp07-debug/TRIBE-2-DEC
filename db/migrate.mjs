// P003 C (REQ-1202/1203/1205): the migration runner. Runs as owner_migrator only.
// Files are numbered pairs `NNNN_name.sql` + `NNNN_name.down.sql`. The production chain is db/migrations; the TEST-ONLY
// set db/test-migrations (9xxx) is added only with --with-test. The ledger public.schema_migrations records a sha256 of
// each applied pair. Every run holds an advisory lock, so two runners never interleave.
//   node db/migrate.mjs up [--with-test]
//   node db/migrate.mjs down [n] [--with-test]
//   node db/migrate.mjs status [--with-test]
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import { databaseOptions, migrationRoleError } from "../apps/api/src/postgres/api.ts";

const args = process.argv.slice(2);
const operands = args.filter((arg) => arg !== "--with-test");
const flags = args.length - operands.length;
const withTest = flags === 1;
const [cmd = "status", count] = operands;
const n = Number(count ?? 1);
// A fractional limit would run one rollback too many. Validate before the ledger is opened.
if (flags > 1 || operands.length > 2 || !["status", "up", "down"].includes(cmd) ||
    (count !== undefined && (cmd !== "down" || !/^[0-9]+$/.test(count))) ||
    !Number.isSafeInteger(n) || n < 1) {
  console.error("usage: node db/migrate.mjs [status | up | down [positive-count]] [--with-test]");
  process.exit(2);
}
// MIGRATE_DIRS (colon-separated) replaces the default folders; tests use it to run planted chains.
const DIRS = process.env.MIGRATE_DIRS ? process.env.MIGRATE_DIRS.split(":")
  : [join(import.meta.dirname, "migrations"), ...(withTest ? [join(import.meta.dirname, "test-migrations")] : [])];
const url = process.env.DATABASE_URL;
if (!url) { console.error("migrate: DATABASE_URL is required (value not printed)"); process.exit(2); }

/** Every migration with its files and checksum, in version order. Throws, naming the file, when the chain is unsafe. */
export function chain(dirs = DIRS) {
  const out = [];
  for (const dir of dirs) {
    const files = new Set(readdirSync(dir));
    for (const f of [...files].sort()) {
      if (!f.endsWith(".sql")) continue;
      if (!/^\d{4}_[a-z0-9_]+(\.down)?\.sql$/.test(f)) throw new Error(`bad migration file name ${f} (want NNNN_snake_name.sql and NNNN_snake_name.down.sql)`);
      if (f.endsWith(".down.sql")) { if (!files.has(f.replace(".down.sql", ".sql"))) throw new Error(`rollback file ${f} has no migration`); continue; }
      const v = f.slice(0, -4);
      if (!files.has(`${v}.down.sql`)) throw new Error(`missing rollback file ${v}.down.sql (every migration needs its pair; nothing was run)`);
      const up = readFileSync(join(dir, f), "utf8");
      const down = readFileSync(join(dir, `${v}.down.sql`), "utf8");
      out.push({ v, up, down, checksum: createHash("sha256").update(up).update("\0").update(down).digest("hex") });
    }
  }
  const nums = new Map();
  for (const m of out) { const k = m.v.slice(0, 4); if (nums.has(k)) throw new Error(`duplicate migration number ${k} (${nums.get(k)} and ${m.v})`); nums.set(k, m.v); }
  return out;
}
/** Every version that has files in either folder (so a test-set ledger row is never mistaken for a deleted file). */
function known() {
  const dirs = process.env.MIGRATE_DIRS ? DIRS : [join(import.meta.dirname, "migrations"), join(import.meta.dirname, "test-migrations")];
  return new Set(dirs.flatMap((d) => readdirSync(d)).filter((f) => f.endsWith(".sql") && !f.endsWith(".down.sql")).map((f) => f.slice(0, -4)));
}

async function connect() {
  const options = databaseOptions(url, process.env.CA_CERT ?? "", "owner_migrator");
  try {
    const client = new pg.Client({ ...options, application_name: "tribe-migrate" });
    await client.connect();
    return client;
  } catch {
    throw new Error("database connection failed");
  }
}

async function sessionRole(client) {
  try {
    const result = await client.query("select current_user u");
    return result.rows[0]?.u;
  } catch {
    throw new Error("database role check failed");
  }
}

async function withDb(fn) {
  const c = await connect();
  let locked = false;
  try {
    const who = await sessionRole(c);
    if (who !== "owner_migrator") throw new Error(migrationRoleError);
    await c.query("select pg_advisory_lock(727001)");
    locked = true;
    await c.query("create table if not exists public.schema_migrations (version text primary key, checksum text, applied_at timestamptz not null default now())");
    await c.query("alter table public.schema_migrations add column if not exists checksum text");
    return await fn(c);
  } finally {
    if (locked) await c.query("select pg_advisory_unlock(727001)").catch(() => {});
    try { await c.end(); } catch { throw new Error("database disconnect failed"); }
  }
}
const ledger = async (c) => (await c.query("select version, checksum from public.schema_migrations order by version")).rows;

async function verifyLedger(c, all) {
  const byV = new Map(all.map((m) => [m.v, m]));
  const adopted = []; const files = known();
  const rows = await ledger(c);
  for (const row of rows) {
    const m = byV.get(row.version);
    if (!m) { if (!files.has(row.version)) throw new Error(`applied migration ${row.version} has no file (a migration that ran is never deleted)`); continue; }
    if (row.checksum === null) { await c.query("update public.schema_migrations set checksum=$2 where version=$1", [row.version, m.checksum]); adopted.push(row.version); continue; }
    if (row.checksum !== m.checksum) throw new Error(`checksum changed for applied migration ${row.version}.sql (or its .down.sql); an applied migration is never edited, add a new one`);
  }
  const newest = rows.map((r) => r.version).filter((v) => byV.has(v)).at(-1);
  for (const m of all) if (newest && m.v < newest && !rows.some((r) => r.version === m.v))
    throw new Error(`pending migration ${m.v} is older than the applied ${newest}; renumber it after the newest`);
  return adopted;
}
async function tx(c, sql, after) { await c.query("begin"); try { await c.query(sql); await after(); await c.query("commit"); } catch (e) { await c.query("rollback"); throw e; } }
async function up(c, all) {
  const done = new Set((await ledger(c)).map((r) => r.version)); const ran = [];
  for (const m of all) {
    if (done.has(m.v)) continue;
    await tx(c, m.up, () => c.query("insert into public.schema_migrations(version, checksum) values ($1, $2)", [m.v, m.checksum]));
    ran.push(m.v);
  }
  return ran;
}
async function down(c, all, count) {
  const byV = new Map(all.map((m) => [m.v, m])); const rolled = [];
  for (let i = 0; i < count; i++) {
    const last = (await ledger(c)).filter((r) => byV.has(r.version)).at(-1);
    if (!last) break;
    await tx(c, byV.get(last.version).down, () => c.query("delete from public.schema_migrations where version=$1", [last.version]));
    rolled.push(last.version);
  }
  return rolled;
}

try {
  const all = chain();
  const out = await withDb(async (c) => {
    const adopted = await verifyLedger(c, all);
    if (cmd === "up") return { ran: await up(c, all), adopted };
    if (cmd === "down") return { rolled_back: await down(c, all, n), adopted };
    if (cmd === "status") return { available: all.map((m) => m.v), applied: (await ledger(c)).map((r) => r.version), adopted };
    throw new Error(`unknown command ${cmd}`);
  });
  console.log(JSON.stringify(out));
} catch (e) { console.error(`migrate ${cmd} refused: ${e.message}`); process.exit(1); }
