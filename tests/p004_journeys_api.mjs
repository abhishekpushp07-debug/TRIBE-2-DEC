// P004 independent journeys against an own API on a clone (JRN-1301..1305, 1310, 1313, 1315 HTTP partial).
// usage: . tests/p004_env.sh && node tests/p004_journeys_api.mjs http://127.0.0.1:4711
import { randomUUID, createHmac } from "node:crypto";
import pg from "pg";
const API = process.argv[2];
// FORCE RLS applies to the owner too, so reads go through app_worker (worker_id bound) or app_user (actor bound).
const mig = new pg.Client({ connectionString: process.env.CL_WORKER }); await mig.connect();
const usr = new pg.Client({ connectionString: process.env.CL_USER }); await usr.connect();
const q = async (s, p = []) => { await mig.query("begin"); await mig.query("select set_config('try.worker_id','t1-verify',true), set_config('try.job_kind','probe.deliver',true)"); try { return (await mig.query(s, p)).rows; } finally { await mig.query("commit"); } };
const qa = async (actor, epoch, s, p = []) => { await usr.query("begin"); await usr.query("select set_config('try.actor_id',$1,true), set_config('try.session_epoch',$2,true)", [actor, String(epoch)]); try { return (await usr.query(s, p)).rows; } finally { await usr.query("commit"); } };
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"} ${name} ${extra}`); };
const h = (actor, epoch = 1, more = {}) => ({ "content-type": "application/json", "x-probe-actor": actor, "x-probe-epoch": String(epoch), ...more });
const post = async (path, headers, body) => { const r = await fetch(API + path, { method: "POST", headers, body: body === undefined ? undefined : (typeof body === "string" ? body : JSON.stringify(body)) }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, h: r.headers }; };
const mkActor = async () => { const a = randomUUID(); const r = await post("/api/_probe/actors", h(a), {}); if (r.s !== 201) throw new Error("actor " + r.s); return a; };
const notesOf = async (a, e = 1) => Number((await qa(a, e, "select count(*) n from _spine_probe.notes where owner_id=$1", [a]))[0].n);
const outboxOf = async (a) => Number((await q("select count(*) n from app.outbox_events where actor_id=$1", [a]))[0].n);

// JRN-1301 same key+body x3
{ const A = await mkActor(); const key = "TEST_k1301_" + Date.now(); const rs = [];
  for (let i = 0; i < 3; i++) rs.push(await post("/api/_probe/commands/notes", h(A, 1, { "idempotency-key": key }), { body: "TEST_hello" }));
  ok("JRN-1301 statuses 201x3", rs.every((r) => r.s === 201), rs.map((r) => r.s).join(","));
  ok("JRN-1301 same noteId", new Set(rs.map((r) => r.j.noteId)).size === 1);
  ok("JRN-1301 replayed header false,true,true", rs.map((r) => r.h.get("idempotent-replayed")).join() === "false,true,true", rs.map((r) => r.h.get("idempotent-replayed")).join());
  ok("JRN-1301 one note one outbox", (await notesOf(A)) === 1 && (await outboxOf(A)) === 1);
  const st = await qa(A, 1, "select response_ref::text r, status from app.idempotency_keys where actor_id=$1", [A]);
  ok("JRN-1301/REQ-1306 no link/secret stored", st.length === 1 && !/https|sig=|link/.test(st[0].r) && st[0].status === "done", st[0]?.r);
  // body key order irrelevant
  const r4 = await post("/api/_probe/commands/notes", h(A, 1, { "idempotency-key": key }), '{"body":"TEST_hello"}');
  ok("JRN-1301 replay 4", r4.s === 201 && r4.j.noteId === rs[0].j.noteId);
  // JRN-1302 different body
  const c = await post("/api/_probe/commands/notes", h(A, 1, { "idempotency-key": key }), { body: "TEST_other" });
  ok("JRN-1302 409 IDEMPOTENCY_CONFLICT", c.s === 409 && JSON.stringify(c.j).includes("IDEMPOTENCY_CONFLICT"), `${c.s} ${JSON.stringify(c.j).slice(0, 120)}`);
  ok("JRN-1302 no new effect", (await notesOf(A)) === 1 && (await outboxOf(A)) === 1);
  // JRN-1304 actor B reuses A's key
  const B = await mkActor();
  const b = await post("/api/_probe/commands/notes", h(B, 1, { "idempotency-key": key }), { body: "TEST_hello" });
  ok("JRN-1304 B gets own fresh note", b.s === 201 && b.j.noteId !== rs[0].j.noteId && b.h.get("idempotent-replayed") === "false", `${b.s} ${b.h.get("idempotent-replayed")}`);
  const b2 = await post("/api/_probe/commands/notes", h(B, 1, { "idempotency-key": key }), { body: "TEST_different" });
  ok("JRN-1304 B different body -> 409 within B scope", b2.s === 409);
  ok("JRN-1304 A unaffected", (await notesOf(A)) === 1 && (await notesOf(B)) === 1);
}
// JRN-1303 concurrent duplicates, several rounds of 12 parallel
{ let bad = 0, rounds = 5, statuses = {};
  for (let k = 0; k < rounds; k++) {
    const A = await mkActor(); const key = `TEST_k1303_${k}_${Date.now()}`;
    const rs = await Promise.all(Array.from({ length: 12 }, () => post("/api/_probe/commands/notes", h(A, 1, { "idempotency-key": key, "x-probe-hold-ms": "300" }), { body: "TEST_par" })));
    rs.forEach((r) => (statuses[r.s] = (statuses[r.s] || 0) + 1));
    const ids = new Set(rs.filter((r) => r.s === 201).map((r) => r.j.noteId));
    if (ids.size !== 1 || (await notesOf(A)) !== 1 || (await outboxOf(A)) !== 1 || rs.some((r) => r.s !== 201 && r.s !== 202)) bad++;
  }
  ok("JRN-1303 12 parallel x5 -> one note, one outbox, same id", bad === 0, JSON.stringify(statuses));
}
// JRN-1305 failed command -> no outbox row, no note, key released
{ const A = await mkActor(); const key = "TEST_k1305_" + Date.now();
  const r = await post("/api/_probe/commands/notes", h(A, 1, { "idempotency-key": key, "x-probe-fail-after-effect": "1" }), { body: "TEST_fail" });
  ok("JRN-1305 failure -> 5xx", r.s >= 500, String(r.s));
  ok("JRN-1305 no note, no outbox, no key", (await notesOf(A)) === 0 && (await outboxOf(A)) === 0 && Number((await qa(A, 1, "select count(*) n from app.idempotency_keys where actor_id=$1", [A]))[0].n) === 0);
  const r2 = await post("/api/_probe/commands/notes", h(A, 1, { "idempotency-key": key }), { body: "TEST_fail" });
  ok("JRN-1305 retry with same key succeeds fresh", r2.s === 201 && r2.h.get("idempotent-replayed") === "false" && (await outboxOf(A)) === 1);
}
// validation edges
{ const A = await mkActor();
  const r1 = await post("/api/_probe/commands/notes", h(A), { body: "x" });
  ok("missing Idempotency-Key -> 4xx", r1.s >= 400 && r1.s < 500, `${r1.s} ${JSON.stringify(r1.j).slice(0, 80)}`);
  const r2 = await post("/api/_probe/commands/notes", h(A, 1, { "idempotency-key": "bad key!" }), { body: "x" });
  ok("malformed key -> 4xx", r2.s >= 400 && r2.s < 500, String(r2.s));
  const r3 = await post("/api/_probe/commands/notes", { "content-type": "application/json", "idempotency-key": "TEST_noactor1" }, { body: "x" });
  ok("no actor -> 401", r3.s === 401, String(r3.s));
  const r4 = await post("/api/_probe/commands/notes", h(A, 1, { "idempotency-key": "TEST_k_val_1" }), { body: 5 });
  ok("bad body -> 400/422", r4.s === 400 || r4.s === 422, String(r4.s));
}
// JRN-1313 logout everywhere
{ const A = await mkActor(); const B = await mkActor();
  const lo = await post("/api/_probe/logout-everywhere", h(A, 1), {});
  ok("JRN-1313 logout -> epoch 2", lo.s === 200 && lo.j.epoch === 2, `${lo.s} ${JSON.stringify(lo.j)}`);
  const old = await post("/api/_probe/commands/notes", h(A, 1, { "idempotency-key": "TEST_k1313_old" }), { body: "TEST_old" });
  ok("JRN-1313 old epoch denied 401", old.s === 401, String(old.s));
  const nw = await post("/api/_probe/commands/notes", h(A, 2, { "idempotency-key": "TEST_k1313_new" }), { body: "TEST_new" });
  ok("JRN-1313 new epoch works", nw.s === 201, String(nw.s));
  ok("JRN-1313 one audit row", Number((await q("select count(*) n from app.audit_log where action='session.logout_everywhere' and actor_ref=$1", [A]))[0].n) === 1);
  const other = await post("/api/_probe/logout-everywhere", h(A, 2), { actorId: B });
  ok("JRN-1313 other actor refused 403", other.s === 403, String(other.s));
  ok("JRN-1313 B epoch unchanged", Number((await qa(B, 1, "select epoch from app.session_epochs where actor_id=$1", [B]))[0]?.epoch) === 1);
  const stale = await post("/api/_probe/logout-everywhere", h(A, 1), {});
  ok("JRN-1313 logout with stale epoch refused", stale.s === 403 || stale.s === 401, String(stale.s));
  const forged = await post("/api/_probe/logout-everywhere", h(B, 7), {});
  ok("JRN-1313 forged future epoch refused", forged.s === 403 || forged.s === 401, String(forged.s));
}
// JRN-1310 webhooks (merchant m-1)
{ const S = process.env.PROBE_SECRET; const sign = (raw, t = Math.floor(Date.now() / 1000), sec = S) => `t=${t},v1=${createHmac("sha256", sec).update(`${t}.${raw}`).digest("hex")}`;
  const hook = (raw, sig) => post("/api/_probe/webhooks/probe", { "content-type": "application/json", ...(sig ? { "x-probe-signature": sig } : {}) }, raw);
  const ev = "TEST_ev_" + Date.now(); const raw = JSON.stringify({ event_id: ev, merchant: "m-1", amount: 1 });
  const v = await hook(raw, sign(raw)); ok("JRN-1310 valid accepted", v.s === 200 && v.j.result === "accepted", JSON.stringify(v.j));
  const d = await hook(raw, sign(raw)); ok("JRN-1310 same digest duplicate", d.s === 200 && d.j.result === "duplicate", JSON.stringify(d.j));
  const raw2 = JSON.stringify({ event_id: ev, merchant: "m-1", amount: 999 });
  const rv = await hook(raw2, sign(raw2)); ok("JRN-1310 different digest review", rv.s === 200 && rv.j.result === "review", JSON.stringify(rv.j));
  // raw-body: same JSON, different whitespace -> different bytes -> review (sig over raw)
  const raw3 = JSON.stringify({ event_id: ev, merchant: "m-1", amount: 1 }, null, 1);
  const ws = await hook(raw3, sign(raw3)); ok("JRN-1310 signature over raw bytes (whitespace variant -> review)", ws.s === 200 && ws.j.result === "review", JSON.stringify(ws.j));
  const ev2 = "TEST_evf_" + Date.now(); const rawF = JSON.stringify({ event_id: ev2, merchant: "m-1" });
  const f1 = await hook(rawF, sign(rawF, undefined, "wrong-secret")); const f2 = await hook(rawF); const f3 = await hook(rawF, sign(rawF.replace("m-1", "m-2")));
  const f4 = await hook(rawF, sign(rawF, Math.floor(Date.now() / 1000) - 3600));
  const rawM = JSON.stringify({ event_id: ev2, merchant: "m-other" }); const f5 = await hook(rawM, sign(rawM));
  const f6 = await hook(rawF, sign(rawF).replace(/v1=./, "v1=0"));
  ok("JRN-1310 forged refused (wrong secret/none/other body/stale t/other merchant/tampered)", [f1, f2, f3, f4, f5, f6].every((r) => r.s === 401 || r.s === 400 || r.s === 403), [f1, f2, f3, f4, f5, f6].map((r) => r.s).join(","));
  ok("JRN-1310 nothing stored for forged", Number((await q("select count(*) n from app.provider_inbox where event_id=$1", [ev2]))[0].n) === 0);
  const rows = await q("select state from app.provider_inbox where event_id=$1 order by received_at", [ev]);
  ok("JRN-1310 inbox rows accepted+review+review, one outbox", rows.map((r) => r.state).sort().join() === "accepted,review,review" && Number((await q("select count(*) n from app.outbox_events where op_key like $1", [`inbox:probe:m-1:${ev}`]))[0].n) === 1, rows.map((r) => r.state).join());
}
console.log(JSON.stringify({ pass, fail }));
await mig.end(); await usr.end();
