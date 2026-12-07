// P003 independent isolation checks (JRN-1205/1206/1207/1210 + privilege probes), written by T1, not reusing the API adapter.
// Usage: node /app/tests/p003_isolation_independent.mjs <clone db name>
import pg from "/app/node_modules/pg/lib/index.js";
import { randomUUID } from "node:crypto";
import { urls } from "/app/db/testdb.mjs";

const db = process.argv[2]; const U = urls(db);
const res = {}; const fail = [];
const check = (name, cond, detail) => { res[name] = { ok: !!cond, ...(detail !== undefined ? { detail } : {}) }; if (!cond) fail.push(name); };
const c = new pg.Client({ connectionString: U.app_user, application_name: "t1-probe" }); await c.connect();
const bind = async (actor, epoch) => { await c.query("begin"); await c.query("select set_config('try.actor_id',$1,true), set_config('try.session_epoch',$2,true)", [actor, String(epoch)]); };
const errOf = async (sql, p = []) => { try { await c.query("savepoint s"); await c.query(sql, p); await c.query("release savepoint s"); return null; } catch (e) { await c.query("rollback to savepoint s"); return `${e.code} ${e.message}`; } };
const n = async (sql, p = []) => Number((await c.query(sql, p)).rows[0].n);

// seed A and B
const A = randomUUID(), B = randomUUID();
for (const id of [A, B]) { await bind(id, 1); await c.query("insert into _spine_probe.accounts(id) values ($1)", [id]); await c.query("insert into _spine_probe.notes(owner_id, body) select $1, 'TEST_'||g from generate_series(1,5) g", [id]); await c.query("insert into _spine_probe.events(owner_id, kind) values ($1,'created')", [id]); await c.query("commit"); }
const pid = (await c.query("select pg_backend_pid() p")).rows[0].p;

// JRN-1205: one connection, 1000 alternations with commit / rollback / exception
let foreign = 0, own = 0, ctxFree = 0, pids = new Set();
for (let i = 0; i < 1000; i++) {
  const me = i % 2 ? B : A, mode = i % 3;
  await bind(me, 1);
  const r = await c.query("select owner_id, pg_backend_pid() p from _spine_probe.notes");
  for (const row of r.rows) { if (row.owner_id !== me) foreign++; else own++; pids.add(row.p); }
  if (mode === 0) await c.query("commit");
  else if (mode === 1) await c.query("rollback");
  else { try { await c.query("select 1/0"); } catch { await c.query("rollback"); } }
  // context-free read right after, on the same connection, both inside and outside a transaction
  ctxFree += await n("select count(*) n from _spine_probe.notes");
  ctxFree += Number((await c.query("select coalesce(current_setting('try.actor_id', true),'') v")).rows[0].v !== "");
}
check("JRN-1205 alternations foreign_rows=0", foreign === 0, { alternations: 1000, foreign, own, ctxFree, backend_pids: [...pids], pid });
check("JRN-1205 context_free_rows=0", ctxFree === 0);
// session-level set_config misuse is NOT what the adapter does; prove txn-local really clears and garbage parses to null
await bind("not-a-uuid", "0"); check("garbage context -> 0 rows", (await n("select count(*) n from _spine_probe.notes")) === 0); await c.query("rollback");
await bind(A.toUpperCase(), 1); check("uppercase uuid -> 0 rows (strict parser)", (await n("select count(*) n from _spine_probe.notes")) === 0, "documented: parser is lowercase-only"); await c.query("rollback");

// JRN-1206: forged actor
const F = randomUUID(); await bind(F, 1);
const anyA = (await (async () => { return null; })());
check("JRN-1206 forged reads 0 notes/accounts/events", (await n("select (select count(*) from _spine_probe.notes)+(select count(*) from _spine_probe.accounts)+(select count(*) from _spine_probe.events) n")) === 0);
await c.query("rollback");
await bind(A, 1); const aNote = (await c.query("select id from _spine_probe.notes limit 1")).rows[0].id; await c.query("commit");
await bind(F, 1);
const u1 = (await c.query("update _spine_probe.notes set body='x' where id=$1", [aNote])).rowCount;
const u2 = (await c.query("update _spine_probe.notes set body='x' where id=$1", [randomUUID()])).rowCount;
const d1 = (await c.query("delete from _spine_probe.notes where id=$1", [aNote])).rowCount;
const d2 = (await c.query("delete from _spine_probe.notes where id=$1", [randomUUID()])).rowCount;
const uAll = (await c.query("update _spine_probe.notes set body='x'")).rowCount;
const insOwn = await errOf("insert into _spine_probe.notes(owner_id, body) values ($1,'forged')", [F]);
const insA = await errOf("insert into _spine_probe.notes(owner_id, body) values ($1,'forged')", [A]);
check("JRN-1206 forged update/delete existing vs missing identical (0)", u1 === 0 && u2 === 0 && d1 === 0 && d2 === 0 && uAll === 0, { u1, u2, d1, d2, uAll });
check("JRN-1206 forged insert refused", insOwn && insA, { insOwn, insA });
await c.query("rollback");
// expired epoch
await bind(A, 1); res["note: epoch bump with column reference (no WHERE)"] = { detail: await errOf("update _spine_probe.accounts set session_epoch = session_epoch + 1") }; await c.query("rollback");
await bind(A, 1); const bump = (await c.query("update _spine_probe.accounts set session_epoch = 2")).rowCount; await c.query("commit");
await bind(A, 1); const oldEpoch = await n("select count(*) n from _spine_probe.notes"); const oldUpd = (await c.query("update _spine_probe.notes set body='y'")).rowCount;
const oldIns = await errOf("insert into _spine_probe.notes(owner_id, body) values ($1,'old epoch')", [A]); await c.query("rollback");
await bind(A, 2); const newEpoch = await n("select count(*) n from _spine_probe.notes"); await c.query("rollback");
check("JRN-1206 expired epoch -> 0 rows, writes fail", bump === 1 && oldEpoch === 0 && oldUpd === 0 && !!oldIns && newEpoch === 5, { bump, oldEpoch, oldUpd, oldIns, newEpoch });
// epoch bump with WHERE (known design note)
await bind(B, 1); const bumpWhere = await errOf("update _spine_probe.accounts set session_epoch = session_epoch + 1 where id=$1", [B]); await c.query("rollback");
res["note: epoch bump with WHERE"] = { detail: bumpWhere };

// JRN-1207: WITH CHECK
await bind(B, 1);
const k1 = await errOf("insert into _spine_probe.notes(owner_id, body) values ($1,'TEST_for A')", [A]);
const bNote = (await c.query("select id from _spine_probe.notes limit 1")).rows[0].id;
const k2 = await errOf("update _spine_probe.notes set owner_id=$1 where id=$2", [A, bNote]);
const k3 = await errOf("insert into _spine_probe.events(owner_id, kind) values ($1,'paid')", [A]);
const k4 = await errOf("insert into _spine_probe.accounts(id) values ($1)", [randomUUID()]);
await c.query("commit");
check("JRN-1207 insert/move to other owner refused (42501 WITH CHECK)", [k1, k2, k3, k4].every((e) => e && e.startsWith("42501")), { k1, k2, k3, k4 });
await bind(A, 2); check("JRN-1207 A still has exactly 5 notes", (await n("select count(*) n from _spine_probe.notes")) === 5); await c.query("rollback");

// JRN-1210: append-only events
await bind(B, 1);
const e1 = await errOf("update _spine_probe.events set kind='paid'");
const e2 = await errOf("delete from _spine_probe.events");
const e3 = await errOf("truncate _spine_probe.events");
const e4 = await errOf("insert into _spine_probe.events(owner_id, kind, amount_paise) values ($1,'paid',100)", [B]);
await c.query("rollback");
check("JRN-1210 update/delete/truncate denied, insert ok", [e1, e2, e3].every((e) => e && e.startsWith("42501")) && e4 === null, { e1, e2, e3, e4 });

// privilege probes: app_user cannot escape RLS or do DDL
await c.query("begin");
const p = {
  disable_rls: await errOf("alter table _spine_probe.notes disable row level security"),
  no_force: await errOf("alter table _spine_probe.notes no force row level security"),
  drop_policy: await errOf("drop policy notes_owner on _spine_probe.notes"),
  create_public: await errOf("create table public.t1_probe(id int)"),
  create_app: await errOf("create table app.t1_probe(id int)"),
  set_role_migrator: await errOf("set role owner_migrator"),
  row_security_off: await errOf("set row_security = off; select count(*) from _spine_probe.notes"),
  ledger_write: await errOf("delete from public.schema_migrations"),
  platform_jobs: await errOf("select count(*) from platform.jobs"),
  redefine_actor_fn: await errOf("create or replace function app.actor_id() returns uuid language sql as 'select null::uuid'"),
};
await c.query("rollback");
check("app_user privilege probes all refused", Object.values(p).every((e) => e !== null), p);
await c.end();

// app_worker sees no probe data
const w = new pg.Client({ connectionString: U.app_worker }); await w.connect();
let wErr = null; try { await w.query("select count(*) from _spine_probe.notes"); } catch (e) { wErr = `${e.code} ${e.message}`; }
check("app_worker denied on _spine_probe", !!wErr, wErr); await w.end();
// migrator (owner) under FORCE sees 0 rows (no policy for it)
const m = new pg.Client({ connectionString: U.migrator }); await m.connect();
const mRows = Number((await m.query("select count(*) n from _spine_probe.notes")).rows[0].n); await m.end();
check("owner_migrator under FORCE RLS sees 0 rows", mRows === 0, mRows);

console.log(JSON.stringify({ db, failed: fail, results: res }, null, 1));
process.exit(fail.length ? 1 : 0);
