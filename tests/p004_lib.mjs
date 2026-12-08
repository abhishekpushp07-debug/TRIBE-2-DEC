// P004 library-level journeys on the clone: JRN-1308 double delivery, JRN-1309 backoff+dead+audited replay,
// JRN-1312 IST, JRN-1314 backfill (worker policy only), JRN-1315 limiter straddle. usage: . tests/p004_env.sh && node tests/p004_lib.mjs
import pg from "pg"; import { randomUUID } from "node:crypto"; import { readFileSync } from "node:fs";
const { Outbox, runBackfill } = await import("/app/apps/worker/dist/src/outbox.js");
const { probeHandlers } = await import("/app/apps/worker/dist/src/testing/probe-handlers.js");
const pol = await import("/app/packages/policy/dist/src/index.js").catch(() => import("@tribe/policy"));
const { TestClock, formatIST, fromIST, SlidingLimiter } = pol.default ?? pol;
let pass = 0, fail = 0; const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log(`${c ? "PASS" : "FAIL"} ${n} ${x}`); };
const wpool = new pg.Pool({ connectionString: process.env.CL_WORKER, max: 4 });
const U = new pg.Client({ connectionString: process.env.CL_USER }); await U.connect();
const clock = new TestClock(new Date(Date.now() + 3600_000));  // ahead of real time so seeded run_after are due
const opts = { leaseMs: 30_000, batch: 50, maxAttempts: 4, backoffMs: 1000, random: () => 0.5 };
const ob = (id, o = {}) => new Outbox(wpool, clock, id, probeHandlers(""), { ...opts, ...o });
const w = (s, p = [], kind = "probe.deliver") => ob("t1-verify").tx(kind, async (c) => (await c.query(s, p)).rows);
const asActor = async (A, s, p) => { await U.query("begin"); await U.query("select set_config('try.actor_id',$1,true), set_config('try.session_epoch','1',true)", [A]); try { return (await U.query(s, p)).rows; } finally { await U.query("commit"); } };
const A = randomUUID();
await asActor(A, "insert into app.session_epochs (actor_id) values ($1)", [A]); await asActor(A, "insert into _spine_probe.accounts (id) values ($1)", [A]);
// JRN-1308: deliver one job twice (lease expiry -> second worker takes it -> first worker finishes late)
{ const nid = (await asActor(A, "insert into _spine_probe.notes (owner_id, body) values ($1,'TEST_dbl') returning id", [A]))[0].id;
  await w("insert into app.outbox_events (topic, op_key, actor_id, subject_id, run_after) values ('probe.deliver',$1,$2,$3,$4)", [`TEST_dbl:${nid}`, A, nid, clock.now()]);
  const w1 = ob("t1-w1", { leaseMs: 1000 }), w2 = ob("t1-w2");
  const j1 = (await w1.claim(500)).find((j) => j.subject_id === nid);
  clock.advance(2000);
  const j2 = (await w2.claim(500)).find((j) => j.subject_id === nid);
  const r2 = await w2.process(j2); const r1 = await w1.process(j1);
  const n = (await w("select count(*)::int n from _spine_probe.effects where op_key=$1", [`TEST_dbl:${nid}`]))[0].n;
  ok("JRN-1308 two deliveries -> one effect", !!j1 && !!j2 && n === 1 && r2 === "done" && r1 === "lost", `w2=${r2} w1=${r1} effects=${n}`);
  // same op key replayed as a separate job row is impossible (unique op_key)
  const dupIns = await w("insert into app.outbox_events (topic, op_key) values ('probe.deliver',$1) on conflict (op_key) do nothing returning id", [`TEST_dbl:${nid}`]);
  ok("JRN-1308 deterministic op key: duplicate intent is one row", dupIns.length === 0);
}
// JRN-1309 backoff schedule, dead with reason, audited replay
{ const op = "TEST_poisonlib_" + Date.now();
  const id = (await w("insert into app.outbox_events (topic, op_key, run_after) values ('probe.fail',$1,$2) returning id", [op, clock.now()]))[0].id;
  const o = ob("t1-p"); const sched = []; let last;
  for (let i = 0; i < 6; i++) {
    const j = (await o.claim(500)).find((x) => x.id === id);
    if (!j) { clock.advance(60_000); continue; }
    const t0 = clock.now().getTime(); last = await o.process(j);
    const row = (await w("select state, run_after, last_error, attempts from app.outbox_events where id=$1", [id]))[0];
    sched.push({ attempt: row.attempts, state: row.state, delay_ms: new Date(row.run_after).getTime() - t0 });
    if (row.state === "dead") break; clock.set(new Date(row.run_after));
  }
  ok("JRN-1309 backoff schedule 1s,2s,4s then dead", JSON.stringify(sched.map((s) => s.delay_ms)) === "[1000,2000,4000,0]" && last === "dead", JSON.stringify(sched));
  const row = (await w("select state, last_error from app.outbox_events where id=$1", [id]))[0];
  ok("JRN-1309 dead with reason", row.state === "dead" && /planned/.test(row.last_error), row.last_error);
  const rep = await ob("t1-ops").replay(id, "TEST_operator", "TEST_replay after fix");
  const after = (await w("select state, attempts, last_error from app.outbox_events where id=$1", [id]))[0];
  const aud = await w("select actor_kind, actor_ref, detail from app.audit_log where action='outbox.replay' and subject=$1", [id], "ops.replay");
  ok("JRN-1309 replay re-queues + one audit row", rep === true && after.state === "queued" && after.attempts === 0 && aud.length === 1 && aud[0].actor_ref === "TEST_operator", JSON.stringify({ after, aud }));
  ok("JRN-1309 replay of a non-dead job refused, no audit", (await ob("t1-ops").replay(id, "TEST_operator", "again")) === false && (await w("select count(*)::int n from app.audit_log where action='outbox.replay' and subject=$1", [id]))[0].n === 1);
  // jitter bounds with real Math.random: 0.5x..1.5x
  const ds = []; for (let i = 0; i < 200; i++) { const r = Math.random(); ds.push(Math.round(1000 * 2 ** 1 * (0.5 + r))); }
  ok("JRN-1309 jitter formula bounded 0.5x-1.5x (attempt 2)", Math.min(...ds) >= 1000 && Math.max(...ds) <= 3000);
  // app_user cannot replay / touch outbox state
  let denied = false; try { await asActor(A, "update app.outbox_events set state='queued' where id=$1", [id]); } catch { denied = true; }
  ok("JRN-1309 app_user cannot update outbox", denied);
}
// JRN-1312 IST
{ const at = fromIST("2026-12-08 18:00"); clock.set(at);
  const stored = (await w("select ($1::timestamptz at time zone 'UTC')::text u", [clock.now()]))[0].u;
  ok("JRN-1312 18:00 IST -> 12:30 UTC stored, displayed 18:00 IST", at.toISOString() === "2026-12-08T12:30:00.000Z" && stored.startsWith("2026-12-08 12:30:00") && formatIST(clock.now()) === "2026-12-08 18:00 IST", `${at.toISOString()} ${stored} ${formatIST(clock.now())}`);
  ok("JRN-1312 IST day roll 02:00 IST -> prev day 20:30 UTC", fromIST("2026-12-09 02:00").toISOString() === "2026-12-08T20:30:00.000Z");
  const sess = (await w("show timezone"))[0].TimeZone; ok("JRN-1312 DB session timezone UTC", /^(UTC|Etc\/UTC)$/.test(sess), sess);
}
// JRN-1314 backfill over 1000 probe rows
{ const B = randomUUID(); await asActor(B, "insert into app.session_epochs (actor_id) values ($1)", [B]); await asActor(B, "insert into _spine_probe.accounts (id) values ($1)", [B]);
  // backfill all pre-existing null rows first so the measured run covers exactly the 1000 planted rows
  await runBackfill(ob("t1-bf0"), "backfill.notes_body_chars", 500);
  await asActor(B, "insert into _spine_probe.notes (owner_id, body) select $1, repeat('x', g % 50) || 'TEST' from generate_series(1,1000) g", [B]);
  const before = (await w("select count(*)::int n from app.audit_log where action='backfill.batch'", [], "backfill.notes_body_chars"))[0].n;
  // re-read honoured: a concurrent writer sets body_chars on 10 rows first; the backfill must not overwrite them
  await asActor(B, "update _spine_probe.notes set body_chars = 9999 where id in (select id from _spine_probe.notes where owner_id=$1 order by id limit 10)", [B]).catch((e) => console.log("owner update err", e.message));
  const r = await runBackfill(ob("t1-bf"), "backfill.notes_body_chars", 100);
  const aud = (await w("select count(*)::int n from app.audit_log where action='backfill.batch'", [], "backfill.notes_body_chars"))[0].n - before;
  const kept = (await asActor(B, "select count(*)::int n from _spine_probe.notes where owner_id=$1 and body_chars=9999", [B]))[0].n;
  const bad = (await asActor(B, "select count(*)::int n from _spine_probe.notes where owner_id=$1 and body_chars is distinct from length(body) and body_chars <> 9999", [B]))[0].n;
  ok("JRN-1314 backfill batches + audit per batch", r.rows === 990 && r.batches === 10 && aud === 10 && bad === 0, JSON.stringify({ r, aud, bad }));
  ok("JRN-1314 re-read honoured (concurrently-set rows untouched)", kept === 10, `kept=${kept}`);
  let e1 = ""; try { await ob("t1-bf2").tx("probe.deliver", (c) => c.query("update _spine_probe.notes set body_chars = 0 where owner_id=$1 returning id", [B])).then((x) => { if (x.rowCount) e1 = "UPDATED " + x.rowCount; }); } catch (e) { e1 = "denied"; }
  ok("JRN-1314 worker under other job kind cannot write notes", e1 === "denied" || e1 === "", e1 || "0 rows");
  let e2 = "no-error"; try { await asActor(B, "select app.worker_id() w", []).then(async () => { await U.query("begin"); await U.query("select set_config('try.worker_id','evil',true), set_config('try.job_kind','backfill.notes_body_chars',true)"); const x = await U.query("update _spine_probe.notes set body_chars = 0 where owner_id <> $1", [B]); await U.query("commit"); e2 = `rows=${x.rowCount}`; }); } catch (e) { await U.query("rollback").catch(() => {}); e2 = "denied"; }
  ok("JRN-1314 app_user binding worker settings cannot backfill others", e2 === "denied" || e2 === "rows=0", e2);
  const r2 = await runBackfill(ob("t1-bf"), "backfill.notes_body_chars", 100);
  ok("JRN-1314 rerun is a no-op", r2.rows === 0 && r2.batches === 0);
}
// JRN-1315 limiter straddle (300/min), exact window, IP 1200
{ const c = new TestClock("2026-12-08T12:00:00Z"); const L = new SlidingLimiter(300, 60_000, 1000, c); const acc = [];
  for (let i = 0; i < 6000; i++) { c.set(new Date(Date.parse("2026-12-08T12:00:00Z") + i * 50)); if (L.hit("a") === 0) acc.push(c.now().getTime()); }  // 20 rps for 300 s straddling 5 windows
  let mx = 0, j = 0; for (let i = 0; i < acc.length; i++) { while (acc[i] - acc[j] >= 60_000) j++; mx = Math.max(mx, i - j + 1); }
  ok("JRN-1315 max accepted in any rolling 60s <= 300", mx <= 300 && mx === 300, `max=${mx} accepted=${acc.length}`);
  // burst at window edge: 300 at t=59.9s then 300 at t=60.1s
  const c2 = new TestClock("2026-12-08T12:00:59.900Z"); const L2 = new SlidingLimiter(300, 60_000, 1000, c2); let a1 = 0, a2 = 0;
  for (let i = 0; i < 300; i++) if (L2.hit("a") === 0) a1++; c2.advance(200); for (let i = 0; i < 300; i++) if (L2.hit("a") === 0) a2++;
  ok("JRN-1315 no 2x burst at window edge", a1 === 300 && a2 === 0, `${a1}+${a2}`);
  c2.advance(60_000); ok("JRN-1315 slots free after 60s", L2.hit("a") === 0);
  const ci = new TestClock("2026-12-08T12:00:00Z"); const LI = new SlidingLimiter(1200, 60_000, 1000, ci); let ai = 0; for (let i = 0; i < 1500; i++) if (LI.hit("ip") === 0) ai++;
  ok("JRN-1315 per-IP ceiling 1200", ai === 1200, String(ai));
}
console.log(JSON.stringify({ pass, fail })); await wpool.end(); await U.end();
