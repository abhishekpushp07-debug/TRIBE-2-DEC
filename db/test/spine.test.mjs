// P003 spine tests: roles (B), runner (C), rehearsal (D), lints (L/M/N/Q), append-only (O), NOT VALID → VALIDATE (P),
// pg_stat_statements (S), disposable databases (U). Each test that needs a database clones one and drops it.
import { before, test, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, writeFileSync, appendFileSync, rmSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { cloneDb, emptyDb, ensureTemplate, env, urls } from "../testdb.mjs";
import { addCheckNotValid } from "../sql-helpers.mjs";

const DB = join(import.meta.dirname, "..");
const dbs = [];
after(async () => { for (const d of dbs) await d.drop(); });
await ensureTemplate();
async function clone(tag) { const d = await cloneDb(tag); dbs.push(d); return d; }
async function q(url, sql, params = []) { const c = new pg.Client({ connectionString: url }); await c.connect(); try { return await c.query(sql, params); } finally { await c.end(); } }
const run = (cmd, args, extra = {}) => spawnSync(process.execPath, [join(DB, cmd), ...args], { encoding: "utf8", env: { ...process.env, ...extra } });
function plantedChain(edit) {
  const dir = mkdtempSync(join(tmpdir(), "chain-"));
  cpSync(join(DB, "migrations"), join(dir, "m"), { recursive: true }); cpSync(join(DB, "test-migrations"), join(dir, "t"), { recursive: true });
  edit(dir); return { dirs: `${join(dir, "m")}:${join(dir, "t")}`, dir };
}

test("B roles: no privileged runtimes and only the configured logins", async () => {
  const d = await clone("roles");
  const r = (await q(d.urls.migrator, "select rolname, rolsuper, rolbypassrls, rolcanlogin from pg_roles where rolname in ('owner_migrator','app_user','app_worker','app_guest','app_staff') order by 1")).rows;
  assert.equal(r.length, 5);
  for (const x of r) { assert.equal(x.rolsuper, false, x.rolname); assert.equal(x.rolbypassrls, false, x.rolname); }
  const legacy = Boolean(env().PG_APP_WORKER_URL);
  const logins = legacy ? ["app_user", "app_worker", "owner_migrator"] : ["app_user", "owner_migrator"];
  assert.deepEqual(r.filter((x) => x.rolcanlogin).map((x) => x.rolname), logins);
  const owned = (await q(d.urls.migrator, "select n.nspname||'.'||c.relname t, pg_get_userbyid(c.relowner) o from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('r','p','v','m','S') and pg_get_userbyid(c.relowner) like 'app\\_%'")).rows;
  assert.deepEqual(owned, [], "runtime roles own nothing");
  assert.equal(new URL(d.urls.app_user).protocol, "postgresql:");
  assert.equal(new URL(d.urls.migrator).protocol, "postgresql:");
  assert.equal(new URL(d.urls.app_user).username, "app_user");
  assert.equal(new URL(d.urls.migrator).username, "owner_migrator");
  if (legacy) assert.equal(new URL(d.urls.app_worker).username, "app_worker");
  else assert.throws(() => d.urls.app_worker, { message: "testdb: no worker login configured" });
});

test("C runner: a migration without its rollback file is refused before anything runs, naming the file", async () => {
  const d = await emptyDb("c1"); dbs.push(d);
  const p = plantedChain((dir) => writeFileSync(join(dir, "m", "0003_no_way_back.sql"), "create table app.x (id uuid primary key);"));
  const r = run("migrate.mjs", ["up"], { DATABASE_URL: d.urls.migrator, MIGRATE_DIRS: p.dirs });
  rmSync(p.dir, { recursive: true });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /missing rollback file 0003_no_way_back\.down\.sql/);
  assert.equal((await q(d.urls.migrator, "select to_regclass('public.schema_migrations') t")).rows[0].t === null || (await q(d.urls.migrator, "select count(*)::int n from public.schema_migrations")).rows[0].n === 0, true, "nothing applied");
});

test("C runner: an applied migration whose file changed is refused, naming the file", async () => {
  const d = await emptyDb("c2"); dbs.push(d);
  const p = plantedChain(() => {});
  assert.equal(run("migrate.mjs", ["up"], { DATABASE_URL: d.urls.migrator, MIGRATE_DIRS: p.dirs }).status, 0);
  appendFileSync(join(p.dir, "m", "0002_spine.sql"), "\n-- edited after it was applied\n");
  const r = run("migrate.mjs", ["up"], { DATABASE_URL: d.urls.migrator, MIGRATE_DIRS: p.dirs });
  rmSync(p.dir, { recursive: true });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /checksum changed.*0002_spine\.sql/);
});

test("C runner: only owner_migrator may migrate", async () => {
  const d = await emptyDb("c3"); dbs.push(d);
  const r = run("migrate.mjs", ["up"], { DATABASE_URL: d.urls.app_user });
  assert.equal(r.status, 1); assert.match(r.stderr, /only as owner_migrator/);
});

test("C runner: duplicate numbers, a migration older than one already applied, and an applied migration whose file is gone are refused", async () => {
  const d = await emptyDb("c4"); dbs.push(d);
  const dup = plantedChain((dir) => { writeFileSync(join(dir, "m", "0002_twin.sql"), "select 1;"); writeFileSync(join(dir, "m", "0002_twin.down.sql"), "select 1;"); });
  const r1 = run("migrate.mjs", ["up"], { DATABASE_URL: d.urls.migrator, MIGRATE_DIRS: dup.dirs }); rmSync(dup.dir, { recursive: true });
  assert.equal(r1.status, 1); assert.match(r1.stderr, /duplicate migration number 0002/);
  const p = plantedChain(() => {});
  assert.equal(run("migrate.mjs", ["up"], { DATABASE_URL: d.urls.migrator, MIGRATE_DIRS: `${join(p.dir, "m")}` }).status, 0);
  writeFileSync(join(p.dir, "m", "0000_late.sql"), "select 1;"); writeFileSync(join(p.dir, "m", "0000_late.down.sql"), "select 1;");
  const r2 = run("migrate.mjs", ["up"], { DATABASE_URL: d.urls.migrator, MIGRATE_DIRS: `${join(p.dir, "m")}` });
  const newest = readdirSync(join(DB, "migrations")).filter((file) => file.endsWith(".down.sql")).sort().at(-1).slice(0, -9);
  assert.equal(r2.status, 1);
  assert.equal(r2.stderr, `migrate up refused: pending migration 0000_late is older than the applied ${newest}; renumber it after the newest\n`);
  rmSync(join(p.dir, "m", "0000_late.sql")); rmSync(join(p.dir, "m", "0000_late.down.sql")); for (const f of readdirSync(join(p.dir, "m")).filter((x) => !x.startsWith("0001_"))) rmSync(join(p.dir, "m", f));
  const r3 = run("migrate.mjs", ["status"], { DATABASE_URL: d.urls.migrator, MIGRATE_DIRS: `${join(p.dir, "m")}` });
  rmSync(p.dir, { recursive: true });
  assert.equal(r3.status, 1); assert.match(r3.stderr, /applied migration 000[23]_\w+ has no file/);
});

test("D rehearsal: up, down, up on a seeded database gives empty schema diffs and intact seeded rows", () => {
  const r = run("rehearse.mjs", []);
  const out = JSON.parse(r.stdout);
  assert.equal(r.status, 0, r.stdout); assert.equal(out.non_empty_diffs, 0); assert.equal(out.steps[1].seeded_intact, true);
});

test("D rehearsal: a rollback that forgets an object fails with the diff", () => {
  const newest = readdirSync(join(DB, "test-migrations")).filter((f) => f.endsWith(".down.sql")).sort().at(-1);
  const p = plantedChain((dir) => writeFileSync(join(dir, "t", newest), "select 1;"));
  const r = run("rehearse.mjs", [], { MIGRATE_DIRS: p.dirs }); rmSync(p.dir, { recursive: true });
  assert.equal(r.status, 1); assert.match(r.stdout, /effects|already exists/);
});

const lint = (d, extra = []) => { const r = run("lint.mjs", ["db", d.name, ...extra]); return { status: r.status, out: r.stdout + r.stderr }; };
// Read from the real chain, so a new table that db/lint.mjs does not require fails here, and no list is kept by hand.
let protectedTables, partitions;
before(async () => {
  const d = await clone("tables");
  const { rows } = await q(d.urls.migrator, `select n.nspname || '.' || c.relname rel, c.relispartition part from pg_class c
    join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('app', '_spine_probe') and c.relkind in ('r', 'p')`);
  protectedTables = rows.filter((r) => !r.part).map((r) => r.rel).sort();
  partitions = rows.filter((r) => r.part).map((r) => r.rel);
});
test("L/M/N lint: the clean chain passes and the inventory lists every protected relation as enabled and forced", async () => {
  const d = await clone("lint");
  const r = lint(d); assert.equal(r.status, 0, r.out);
  const out = JSON.parse(r.out);
  assert.deepEqual(out.inventory.map((x) => x.relation).sort(), [...protectedTables, ...partitions].sort());
  assert.ok(out.inventory.every((x) => x.enabled && x.forced && x.policies > 0));
});
test("L inventory: renamed schemas and a substitute view cannot stand in for protected tables", async () => {
  const d = await clone("lintgone");
  await q(d.urls.migrator, `
    alter schema app rename to former_app;
    alter schema _spine_probe rename to former_probe;
    create schema app;
    create view app.draft_probes as select * from former_app.draft_probes;
  `);
  const r = lint(d);
  assert.deepEqual(JSON.parse(r.out).problems, protectedTables.map((rel) => rel + ": missing protected table"));
  assert.equal(r.status, 1);
});

test("L inventory: an empty database fails but the production chain needs no test tables", async () => {
  const d = await emptyDb("lintbase");
  dbs.push(d);
  const expected = protectedTables.filter((rel) => rel.startsWith("app."));
  const empty = lint(d);
  assert.deepEqual(JSON.parse(empty.out).problems, [
    "public.schema_migrations: missing migration ledger",
    ...expected.map((rel) => rel + ": missing protected table"),
  ]);
  assert.equal(empty.status, 1);
  const migrated = run("migrate.mjs", ["up"], { DATABASE_URL: d.urls.migrator });
  assert.equal(migrated.status, 0, migrated.stderr);
  const accepted = lint(d);
  assert.equal(accepted.status, 0, accepted.out);
  assert.deepEqual(JSON.parse(accepted.out).inventory.map((t) => t.relation).sort(), [...expected, ...partitions].sort());
});

test("L inventory: a fixture rollback removes only its own requirement", async () => {
  const d = await clone("lintpartial");
  const rollback = run("migrate.mjs", ["down", "1", "--with-test"], { DATABASE_URL: d.urls.migrator });
  assert.equal(rollback.status, 0, rollback.stderr);
  const accepted = lint(d);
  assert.equal(accepted.status, 0, accepted.out);
  await q(d.urls.migrator, "alter table _spine_probe.events rename to previous_events");
  const r = lint(d);
  assert.deepEqual(JSON.parse(r.out).problems, ["_spine_probe.events: missing protected table"]);
  assert.equal(r.status, 1);
});

test("L lint: a protected table without FORCE fails and is named", async () => {
  const d = await clone("lintf");
  await q(d.urls.migrator, "create table app.unforced (id uuid primary key, created_at timestamptz not null default now()); alter table app.unforced enable row level security; create policy p on app.unforced using (false);");
  const r = lint(d); assert.equal(r.status, 1); assert.match(r.out, /app\.unforced.*not forced/);
});
test("N lint: a foreign key without an index fails and names the column", async () => {
  const d = await clone("lintn");
  await q(d.urls.migrator, "create table app.links (id uuid primary key, note_id uuid not null references _spine_probe.notes(id)); alter table app.links enable row level security; alter table app.links force row level security; create policy p on app.links using (false);");
  const r = lint(d); assert.equal(r.status, 1); assert.match(r.out, /app\.links\.note_id.*no index/);
});
test("N lint: a partial or invalid index does not count as covering a foreign key", async () => {
  const d = await clone("lintp");
  await q(d.urls.migrator, "create table app.links2 (id uuid primary key, note_id uuid not null references _spine_probe.notes(id)); create index links2_partial_idx on app.links2 (note_id) where false; alter table app.links2 enable row level security; alter table app.links2 force row level security; create policy p on app.links2 using (false) with check (false);");
  const r = lint(d); assert.equal(r.status, 1); assert.match(r.out, /app\.links2\.note_id.*no index/);
});
test("N lint: INCLUDE cannot complete a composite foreign key but reversed leading keys can", async () => {
  const d = await clone("lintkeys");
  await q(d.urls.migrator, `
    create table app.targets (a uuid, b uuid, primary key (a, b));
    create table app.links (x uuid, y uuid, rank int, note text,
      constraint links_target_fk foreign key (x, y) references app.targets (a, b));
    alter table app.targets enable row level security;
    alter table app.targets force row level security;
    create policy protected on app.targets using (false) with check (false);
    alter table app.links enable row level security;
    alter table app.links force row level security;
    create policy protected on app.links using (false) with check (false);
    create index links_payload on app.links (y) include (x);
    create index links_nonleading on app.links (rank, x, y);
  `);
  const rejected = lint(d);
  assert.deepEqual(JSON.parse(rejected.out).problems, ["app.links.x,y: foreign key links_target_fk has no index"]);
  assert.equal(rejected.status, 1);
  await q(d.urls.migrator, "create index links_lookup on app.links (y, x, rank) include (note)");
  const accepted = lint(d);
  assert.deepEqual(JSON.parse(accepted.out).problems, []);
  assert.equal(accepted.status, 0);
});
test("L lint: a policy that is simply true for everyone is refused", async () => {
  const d = await clone("lintt");
  await q(d.urls.migrator, "create table app.open_probe (id uuid primary key); alter table app.open_probe enable row level security; alter table app.open_probe force row level security; create policy wide on app.open_probe for all to app_user using (true) with check (true);");
  const r = lint(d); assert.equal(r.status, 1); assert.match(r.out, /app\.open_probe.*policy wide.*always true/);
});
test("M lint: timestamp precision preserves the time zone requirement", async () => {
  const d = await clone("linttime");
  await q(d.urls.migrator, `
    create table app.schedule (observed timestamp(3), posted_at timestamptz(3), due_at date);
    alter table app.schedule enable row level security;
    alter table app.schedule force row level security;
    create policy protected on app.schedule using (false) with check (false);
  `);
  const rejected = lint(d);
  assert.deepEqual(JSON.parse(rejected.out).problems, [
    "app.schedule.observed: times are timestamptz (is timestamp(3) without time zone)",
    "app.schedule.due_at: *_at columns are timestamptz (is date)",
  ]);
  assert.equal(rejected.status, 1);
  await q(d.urls.migrator, `
    alter table app.schedule
      alter column observed type timestamptz(0),
      alter column due_at type timestamptz(6);
  `);
  const accepted = lint(d);
  assert.deepEqual(JSON.parse(accepted.out).problems, []);
  assert.equal(accepted.status, 0);
});
test("M lint: wrong types and names fail and are named", async () => {
  const d = await clone("lintm");
  await q(d.urls.migrator, `create table app."BadName" (id integer primary key, made_at timestamp, total_paise integer, state varchar(9)); alter table app."BadName" enable row level security; alter table app."BadName" force row level security; create policy p on app."BadName" using (false);`);
  const r = lint(d); assert.equal(r.status, 1);
  for (const re of [/BadName.*snake_case/, /BadName\.id.*uuid/, /BadName\.made_at.*timestamptz/, /BadName\.total_paise.*bigint/, /BadName\.total_paise.*currency/, /BadName\.state.*text with a CHECK/]) assert.match(r.out, re);
});
test("Q lint: a file that locks a later table before an earlier one fails", () => {
  const dir = mkdtempSync(join(tmpdir(), "lock-"));
  writeFileSync(join(dir, "good.sql"), "begin; lock table app.classes in share mode; select * from app.batches where id=$1 for update; select 1 from app.orders where id=$2 for update; commit;");
  writeFileSync(join(dir, "bad.sql"), "begin; select * from app.enrolments where id=$1 for update; lock table app.batches; commit;");
  const good = run("lint.mjs", ["lock-order", join(dir, "good.sql")]); const bad = run("lint.mjs", ["lock-order", join(dir, "bad.sql")]);
  rmSync(dir, { recursive: true });
  assert.equal(good.status, 0, good.stdout + good.stderr); assert.equal(bad.status, 1); assert.match(bad.stdout + bad.stderr, /bad\.sql.*batch after enrolment/);
});

test("O history: later table and column grants fail until the helper revokes them", async () => {
  const d = await clone("history");
  await q(d.urls.migrator, `
    grant update (kind) on _spine_probe.events to app_user;
    grant delete, truncate on app.audit_log to app_worker;
    grant update on app.recovery_request_history to app_staff;
    grant truncate on app.recovery_request_history to app_guest;
  `);
  const rejected = lint(d);
  assert.deepEqual(JSON.parse(rejected.out).problems, [
    "_spine_probe.events: append-only table grants UPDATE to app_user",
    "app.audit_log: append-only table grants DELETE to app_worker",
    "app.audit_log: append-only table grants TRUNCATE to app_worker",
    "app.recovery_request_history: append-only table grants TRUNCATE to app_guest",
    "app.recovery_request_history: append-only table grants UPDATE to app_staff",
  ]);
  assert.equal(rejected.status, 1);
  await q(d.urls.migrator, `
    select app.make_append_only('_spine_probe.events');
    select app.make_append_only('app.audit_log');
    select app.make_append_only('app.recovery_request_history');
  `);
  const accepted = lint(d);
  assert.deepEqual(JSON.parse(accepted.out).problems, []);
  assert.equal(accepted.status, 0);
});

test("O history: a PUBLIC grant counts for each application role", async () => {
  const d = await clone("historypublic");
  await q(d.urls.migrator, "grant update (detail) on app.audit_log to public");
  const rejected = lint(d);
  assert.deepEqual(JSON.parse(rejected.out).problems,
    ["app_guest", "app_staff", "app_user", "app_worker"]
      .map((role) => "app.audit_log: append-only table grants UPDATE to " + role));
  assert.equal(rejected.status, 1);
  await q(d.urls.migrator, "revoke update (detail) on app.audit_log from public");
  const accepted = lint(d);
  assert.equal(accepted.status, 0, accepted.out);
});

test("O append-only: app_user cannot UPDATE or DELETE an append-only table, and the helper removes an earlier grant", async () => {
  const d = await clone("append");
  const id = "11111111-1111-4111-8111-111111111111";
  const c = new pg.Client({ connectionString: d.urls.app_user }); await c.connect();
  await c.query("begin"); await c.query("select set_config('try.actor_id',$1,true), set_config('try.session_epoch','1',true)", [id]);
  await c.query("insert into _spine_probe.accounts(id) values ($1)", [id]); await c.query("insert into _spine_probe.events(owner_id, kind) values ($1, 'created')", [id]); await c.query("commit");
  for (const sql of ["update _spine_probe.events set kind='paid'", "delete from _spine_probe.events"]) {
    await c.query("begin"); await c.query("select set_config('try.actor_id',$1,true), set_config('try.session_epoch','1',true)", [id]);
    await assert.rejects(c.query(sql), /permission denied/); await c.query("rollback");
  }
  await c.end();
  await q(d.urls.migrator, "create table app.receipts_probe (id uuid primary key); grant select, insert, update, delete on app.receipts_probe to app_user; select app.make_append_only('app.receipts_probe');");
  const g = (await q(d.urls.migrator, "select string_agg(privilege_type, ',' order by privilege_type) p from information_schema.role_table_grants where table_schema='app' and table_name='receipts_probe' and grantee='app_user'")).rows[0].p;
  assert.equal(g, "INSERT,SELECT");
});

test("P NOT VALID then VALIDATE: the constraint is added without checking old rows, VALIDATE then fails until they are fixed", async () => {
  const d = await clone("notvalid");
  await q(d.urls.migrator, "create table app.big_probe (id uuid primary key default gen_random_uuid(), qty integer not null); insert into app.big_probe(qty) values (5), (-1);");
  const [add, validate] = addCheckNotValid("app.big_probe", "big_probe_qty_nonneg", "qty >= 0");
  assert.match(add, /not valid/i); assert.match(validate, /validate constraint big_probe_qty_nonneg/i);
  await q(d.urls.migrator, add);
  await assert.rejects(q(d.urls.migrator, "insert into app.big_probe(qty) values (-2)"), /violates check constraint/);
  await assert.rejects(q(d.urls.migrator, validate), /violated by some row/);
  await q(d.urls.migrator, "update app.big_probe set qty = 0 where qty < 0"); await q(d.urls.migrator, validate);
  assert.equal((await q(d.urls.migrator, "select convalidated v from pg_constraint where conname='big_probe_qty_nonneg'")).rows[0].v, true);
});

test("S pg_stat_statements is on and the slow-query report prints the top statements", () => {
  // The first report puts its own statement in the window: the shared cluster's full table may have evicted all of tribe_dev's.
  const report = () => execFileSync("bash", [join(DB, "..", "scripts", "slow-query-report.sh"), "5"], { encoding: "utf8" });
  report(); const r = JSON.parse(report());
  assert.equal(r.extension, true); assert.ok(Array.isArray(r.slowest) && r.slowest.length > 0);
});

test("U a disposable migrated database is provided well under 1.5 s and is dropped afterwards", async () => {
  const t = performance.now(); const d = await cloneDb("speed"); const ms = performance.now() - t;
  assert.ok(ms < 1500, `${Math.round(ms)} ms`);
  const chainLen = ["migrations", "test-migrations"].flatMap((x) => readdirSync(join(DB, x))).filter((f) => /^\d{4}_.*(?<!\.down)\.sql$/.test(f)).length;
  assert.equal((await q(d.urls.migrator, "select count(*)::int n from public.schema_migrations")).rows[0].n, chainLen);
  await d.drop();
  assert.equal((await q(urls("postgres").provisioner, "select count(*)::int n from pg_database where datname=$1", [d.name])).rows[0].n, 0);
});
