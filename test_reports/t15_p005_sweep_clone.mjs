// T1: JRN-1410 manual check on a disposable clone: only expired keys removed, in batches, one audit row per batch.
import { ensureTemplate, cloneDb } from "/app/db/testdb.mjs";
import { execFileSync } from "node:child_process";
import pg from "/app/node_modules/pg/lib/index.js";
await ensureTemplate();
const d = await cloneDb("t1sweep");
const q = async (url, sql, p = []) => { const c = new pg.Client({ connectionString: url }); await c.connect(); try { return await c.query(sql, p); } finally { await c.end(); } };
try {
  const actor = (await q(d.urls.app_user, "select gen_random_uuid() id")).rows[0].id;
  const asUser = async (sql, p = []) => { const c = new pg.Client({ connectionString: d.urls.app_user }); await c.connect();
    try { await c.query("begin"); await c.query("select set_config('try.actor_id',$1,true), set_config('try.session_epoch','1',true)", [actor]); const r = await c.query(sql, p); await c.query("commit"); return r; } finally { await c.end(); } };
  await asUser("insert into app.session_epochs (actor_id) values ($1)", [actor]);
  for (let i = 0; i < 5; i++) await asUser("insert into app.idempotency_keys (actor_id, operation, key, request_hash, expires_at) values ($1, 'probe.note', $2, $3, now() - interval '1 hour')", [actor, `TESTexp-${i}-xxxx`, "b".repeat(64)]);
  for (let i = 0; i < 3; i++) await asUser("insert into app.idempotency_keys (actor_id, operation, key, request_hash, expires_at) values ($1, 'probe.note', $2, $3, now() + interval '1 hour')", [actor, `TESTlive-${i}-xxx`, "b".repeat(64)]);
  const counts = () => asUser("select count(*) filter (where expires_at < now()) expired, count(*) filter (where expires_at >= now()) live from app.idempotency_keys");
  console.log("before:", (await counts()).rows[0]);
  // worker cannot see/delete a live key directly
  const c = new pg.Client({ connectionString: d.urls.app_worker }); await c.connect();
  await c.query("begin"); await c.query("select set_config('try.worker_id', 't1-probe', true)");
  const del = await c.query("delete from app.idempotency_keys where key like 'TEST_live_%'"); await c.query("rollback"); await c.end();
  console.log("worker direct delete of live keys, rows:", del.rowCount);
  const out = execFileSync(process.execPath, ["/app/apps/worker/dist/src/ops.js", "sweep-keys", "--batch", "2"], { env: { ...process.env, DATABASE_URL: d.urls.app_worker }, encoding: "utf8" });
  console.log("ops:", out.trim());
  console.log("after:", (await counts()).rows[0]);
  console.log("audit:", JSON.stringify((await (async () => { const c = new pg.Client({ connectionString: d.urls.app_worker }); await c.connect(); await c.query("begin"); await c.query("select set_config('try.worker_id','t1-probe',true)"); const r = await c.query("select actor_kind, action, detail from app.audit_log where action = 'idempotency.sweep' order by created_at"); await c.end(); return r; })()).rows));
} catch (e) { console.log("ERROR", e.message); } finally { await d.drop(); console.log("clone dropped"); }
