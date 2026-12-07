// P003 Q-1205: added p95 per request for BEGIN + set_config binding + COMMIT, on the real adapter, in the pod.
// 1000 requests each way, interleaved, on a clone as app_user: (a) the bare query on the pool, (b) the same query in
// withActor. Run at concurrency 1 and 50.   node scripts/context-overhead.mjs
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { cloneDb, ensureTemplate } from "../db/testdb.mjs";
const { withActor, resolveContext } = createRequire(import.meta.url)("../apps/api/dist/src/db.js");
await ensureTemplate(); const d = await cloneDb("ovh");
const pool = new pg.Pool({ connectionString: d.urls.app_user, max: 10 });
const A = randomUUID(); const ctx = resolveContext({ actorId: A, sessionEpoch: 1 });
await withActor(pool, ctx, async (c) => { await c.query("insert into _spine_probe.accounts(id) values ($1)", [A]); for (let i = 0; i < 50; i++) await c.query("insert into _spine_probe.notes(owner_id, body) values ($1, 'n')", [A]); });
const SQL = "select id from _spine_probe.notes where owner_id = $1";
const q = (xs, p) => xs[Math.min(xs.length - 1, Math.ceil(p / 100 * xs.length) - 1)];
async function bench(conc) {
  const bare = [], bound = []; let next = 0;
  for (let i = 0; i < 100; i++) { await pool.query(SQL, [A]); await withActor(pool, ctx, (c) => c.query(SQL, [A])); } // warm
  async function lane() { while (next < 2000) { const i = next++; const t = performance.now();
    if (i % 2) { const r = await withActor(pool, ctx, (c) => c.query(SQL, [A])); if (r.rowCount !== 50) throw new Error("bound saw " + r.rowCount); bound.push(performance.now() - t); }
    else { await pool.query(SQL, [A]); bare.push(performance.now() - t); } } }
  await Promise.all(Array.from({ length: conc }, lane));
  bare.sort((a, b) => a - b); bound.sort((a, b) => a - b);
  const r = (x) => Math.round(x * 1000) / 1000;
  return { concurrency: conc, requests_each: bare.length, bare_p50_ms: r(q(bare, 50)), bare_p95_ms: r(q(bare, 95)), bound_p50_ms: r(q(bound, 50)), bound_p95_ms: r(q(bound, 95)), added_p95_ms: r(q(bound, 95) - q(bare, 95)) };
}
try { console.log(JSON.stringify(await bench(1))); console.log(JSON.stringify(await bench(50))); }
finally { await pool.end(); await d.drop(); }
