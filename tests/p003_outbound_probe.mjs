// P003 JRN-1211 independent probe of outbound()/withActor guard (dist build). Usage: node p003_outbound_probe.mjs <clone>
import { db, withActor, withoutActor, resolveContext, outbound, NetworkInTransaction, ContextRefused, closeDb } from "/app/apps/api/dist/src/db.js";
import { urls } from "/app/db/testdb.mjs";
import { randomUUID } from "node:crypto";
const pool = db(urls(process.argv[2]).app_user);
const ctx = resolveContext({ actorId: randomUUID(), sessionEpoch: 1 });
const out = {};
const tryIt = async (k, f) => { try { out[k] = { ok: await f() }; } catch (e) { out[k] = { threw: e.name, msg: e.message }; } };
const send = () => outbound("mail", async () => "sent");
await tryIt("in withActor", () => withActor(pool, ctx, async () => send()));
await tryIt("in withoutActor", () => withoutActor(pool, async () => send()));
await tryIt("nested after await query", () => withActor(pool, ctx, async (c) => { await c.query("select 1"); return await send(); }));
await tryIt("in setTimeout inside tx", () => withActor(pool, ctx, () => new Promise((r, j) => setTimeout(() => send().then(r, j), 5))));
// fire-and-forget scheduled inside tx but executing AFTER commit: async context still says open
let late; await withActor(pool, ctx, async () => { late = new Promise((r) => setTimeout(() => send().then((v) => r({ ok: v }), (e) => r({ threw: e.name })), 100)); });
out["fire-and-forget after commit"] = await late;
await tryIt("outside tx", () => send());
await tryIt("hand-made ctx refused", () => withActor(pool, { actorId: randomUUID(), sessionEpoch: 1 }, async () => 1));
await tryIt("resolveContext extra key", () => resolveContext({ actorId: randomUUID(), sessionEpoch: 1, role: "admin" }));
await tryIt("resolveContext uppercase", () => resolveContext({ actorId: randomUUID().toUpperCase(), sessionEpoch: 1 }));
// rollback on throw leaves connection clean
await tryIt("throw inside tx -> next ctx-free sees no setting", async () => { await withActor(pool, ctx, async () => { throw new Error("boom"); }).catch(() => {}); return withoutActor(pool, async (c) => (await c.query("select coalesce(current_setting('try.actor_id', true),'') v")).rows[0].v === ""); });
console.log(JSON.stringify(out, null, 1));
await closeDb();
