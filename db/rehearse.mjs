// P003 D (REQ-1204, Q-1203): up, down, up rehearsal on a disposable database with seeded rows.
//   1. empty schema dump S0; 2. up all (production + TEST-ONLY sets) → S1; 3. seed rows through the app roles;
//   4. down the newest migration and up again: seeded rows of the untouched tables must be intact and the schema = S1;
//   5. down all → must equal S0; 6. up all → must equal S1. Any non-empty diff fails and is printed.
//   node db/rehearse.mjs            (MIGRATE_DIRS may point at a planted chain)
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { emptyDb, migrate } from "./testdb.mjs";

const dump = (db) => execFileSync("runuser", ["-u", "postgres", "--", "/usr/lib/postgresql/15/bin/pg_dump", "-h", "/app/.pgdata/run", "-U", "postgres", "-s", "--exclude-table=public.schema_migrations", "-d", db], { encoding: "utf8" })
  .split("\n").filter((l) => l.trim() && !l.startsWith("--") && !/^SET |^SELECT pg_catalog.set_config/.test(l) && !/^\\(un)?restrict /.test(l)).join("\n");
// P005 Q: row counts of every table, read as the superuser so forced RLS does not hide rows.
const rowCounts = (db) => Object.fromEntries(execFileSync("runuser", ["-u", "postgres", "--", "/usr/lib/postgresql/15/bin/psql", "-h", "/app/.pgdata/run", "-U", "postgres", "-At", "-F", "\t", "-d", db, "-c",
  "select n.nspname || '.' || c.relname, (xpath('/row/c/text()', query_to_xml(format('select count(*) c from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind in ('r', 'p') and n.nspname in ('app', 'platform', '_spine_probe') order by 1"], { encoding: "utf8" })
  .split("\n").filter(Boolean).map((l) => { const [t, n] = l.split("\t"); return [t, Number(n)]; }));
function diff(a, b) {
  const A = new Set(a.split("\n")), B = new Set(b.split("\n"));
  return [...[...A].filter((l) => !B.has(l)).map((l) => `- ${l}`), ...[...B].filter((l) => !A.has(l)).map((l) => `+ ${l}`)];
}
async function asActor(url, actor, fn) {
  const c = new pg.Client({ connectionString: url }); await c.connect();
  try { await c.query("begin"); await c.query("select set_config('try.actor_id',$1,true), set_config('try.session_epoch','1',true)", [actor]); const r = await fn(c); await c.query("commit"); return r; }
  finally { await c.end(); }
}
const db = await emptyDb("rehearse");
const steps = []; let ok = true;
try {
  const S0 = dump(db.name);
  migrate(db.name, ["up", "--with-test"]); const S1 = dump(db.name); steps.push({ step: "up all", row_counts: rowCounts(db.name) });
  const a = randomUUID(), b = randomUUID();
  for (const id of [a, b]) await asActor(db.urls.app_user, id, async (c) => { await c.query("insert into _spine_probe.accounts(id) values ($1)", [id]); await c.query("insert into _spine_probe.notes(owner_id, body) values ($1, 'seed'), ($1, 'seed 2')", [id]); });
  const w = new pg.Client({ connectionString: db.urls.app_worker }); await w.connect(); await w.query("insert into platform.jobs(kind) values ('seed')"); await w.end();
  const count = async () => { const r = []; for (const id of [a, b]) r.push(await asActor(db.urls.app_user, id, async (c) => Number((await c.query("select count(*) n from _spine_probe.notes")).rows[0].n))); return r; };
  const before = await count();
  const last = JSON.parse(migrate(db.name, ["down", "1", "--with-test"])).rolled_back;
  migrate(db.name, ["up", "--with-test"]);
  const after = await count(); const S1b = dump(db.name); const d1 = diff(S1, S1b);
  const seededOk = JSON.stringify(before) === JSON.stringify(after) && before.every((x) => x === 2);
  steps.push({ step: `down ${last} + up with seeded rows`, schema_diff_lines: d1.length, seeded_notes_before: before, seeded_notes_after: after, seeded_intact: seededOk, row_counts: rowCounts(db.name), diff: d1.slice(0, 20) });
  migrate(db.name, ["down", "999", "--with-test"]); const S0b = dump(db.name);
  const d0 = diff(S0, S0b); steps.push({ step: "down all", schema_diff_lines: d0.length, row_counts: rowCounts(db.name), diff: d0.slice(0, 20) });
  migrate(db.name, ["up", "--with-test"]); const d2 = diff(S1, dump(db.name)); steps.push({ step: "up all again", schema_diff_lines: d2.length, row_counts: rowCounts(db.name), diff: d2.slice(0, 20) });
  ok = seededOk && d1.length === 0 && d0.length === 0 && d2.length === 0;
} catch (e) { ok = false; steps.push({ error: String(e.stderr || e.message).trim().split("\n").slice(0, 3).join(" | ") }); }
finally { await db.drop(); }
console.log(JSON.stringify({ ok, non_empty_diffs: steps.filter((s) => s.schema_diff_lines > 0).length, steps }, null, 1));
process.exit(ok ? 0 : 1);
