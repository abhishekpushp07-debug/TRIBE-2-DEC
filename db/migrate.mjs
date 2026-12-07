// P002: the migration runner. `up` applies pending migrations in order (idempotent), `down` rolls back the last one,
// `status` lists them, `check` proves up → down (all) → up on the target database and fails on any mismatch.
// Every run holds a PostgreSQL advisory lock, so two runners never interleave.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
const DIR = join(import.meta.dirname, "migrations");
const url = process.env.DATABASE_URL;
if (!url) { console.error("migrate: DATABASE_URL is required (value not printed)"); process.exit(2); }
const versions = () => readdirSync(DIR).filter((f) => f.endsWith(".up.sql")).map((f) => f.replace(".up.sql", "")).sort();
async function withDb(fn) {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    await c.query("select pg_advisory_lock(727001)");
    await c.query("create table if not exists public.schema_migrations (version text primary key, applied_at timestamptz not null default now())");
    return await fn(c);
  } finally { await c.query("select pg_advisory_unlock(727001)").catch(() => {}); await c.end(); }
}
const applied = async (c) => (await c.query("select version from public.schema_migrations order by version")).rows.map((r) => r.version);
async function up(c) {
  const done = new Set(await applied(c)); const ran = [];
  for (const v of versions()) {
    if (done.has(v)) continue;
    await c.query("begin");
    try { await c.query(readFileSync(join(DIR, `${v}.up.sql`), "utf8")); await c.query("insert into public.schema_migrations(version) values ($1)", [v]); await c.query("commit"); ran.push(v); }
    catch (e) { await c.query("rollback"); throw e; }
  }
  return ran;
}
async function down(c) {
  const last = (await applied(c)).at(-1); if (!last) return null;
  await c.query("begin");
  try { await c.query(readFileSync(join(DIR, `${last}.down.sql`), "utf8")); await c.query("delete from public.schema_migrations where version=$1", [last]); await c.query("commit"); return last; }
  catch (e) { await c.query("rollback"); throw e; }
}
const tables = async (c) => (await c.query("select table_schema||'.'||table_name t from information_schema.tables where table_schema='platform' order by 1")).rows.map((r) => r.t);
const cmd = process.argv[2] ?? "status";
try {
  const out = await withDb(async (c) => {
    if (cmd === "up") return { ran: await up(c) };
    if (cmd === "down") return { rolled_back: await down(c) };
    if (cmd === "status") return { available: versions(), applied: await applied(c) };
    if (cmd === "check") {
      const steps = [];
      steps.push({ step: "up", ran: await up(c), tables: await tables(c) });
      steps.push({ step: "up again (idempotent)", ran: await up(c) });
      while (await down(c)); steps.push({ step: "down all", applied: await applied(c), tables: await tables(c) });
      steps.push({ step: "up", ran: await up(c), tables: await tables(c) });
      const ok = steps[1].ran.length === 0 && steps[2].tables.length === 0 && steps[2].applied.length === 0 &&
        JSON.stringify(steps[0].tables) === JSON.stringify(steps[3].tables) && steps[3].ran.length === versions().length;
      return { ok, steps };
    }
    throw new Error(`unknown command ${cmd}`);
  });
  console.log(JSON.stringify(out));
  if (cmd === "check" && !out.ok) process.exit(1);
} catch (e) { console.error(`migrate ${cmd} failed: ${e.message}`); process.exit(1); }
