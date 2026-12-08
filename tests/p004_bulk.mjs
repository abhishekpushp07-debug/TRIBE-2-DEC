// P004 JRN-1306/1307/1309 seed + verify on the clone. usage: node tests/p004_bulk.mjs seed <N> | verify
import pg from "pg"; import { randomUUID } from "node:crypto"; import { readFileSync, writeFileSync } from "node:fs";
const API = "http://127.0.0.1:4711";
const W = new pg.Client({ connectionString: process.env.CL_WORKER }); await W.connect();
const U = new pg.Client({ connectionString: process.env.CL_USER }); await U.connect();
const w = async (s, p = [], kind = "probe.deliver") => { await W.query("begin"); await W.query("select set_config('try.worker_id','t1-verify',true), set_config('try.job_kind',$1,true)", [kind]); try { return (await W.query(s, p)).rows; } finally { await W.query("commit"); } };
const hdr = (a) => ({ "content-type": "application/json", "x-probe-actor": a, "x-probe-epoch": "1" });
if (process.argv[2] === "seed") {
  const N = Number(process.argv[3]); const A = randomUUID();
  await fetch(API + "/api/_probe/actors", { method: "POST", headers: hdr(A), body: "{}" });
  await U.query("begin"); await U.query("select set_config('try.actor_id',$1,true), set_config('try.session_epoch','1',true)", [A]);
  const ids = (await U.query("insert into _spine_probe.notes (owner_id, body) select $1, 'TEST_bulk_'||g from generate_series(1,$2) g returning id", [A, N])).rows.map((r) => r.id);
  await U.query("commit");
  await w("insert into app.outbox_events (topic, op_key, actor_id, subject_id) select 'probe.deliver', 'TEST_bulk:'||x, $1, x from unnest($2::uuid[]) x", [A, ids]);
  // JRN-1307: a note queued via the API, then withdrawn before any worker runs
  const nr = await (await fetch(API + "/api/_probe/commands/notes", { method: "POST", headers: { ...hdr(A), "idempotency-key": "TEST_wd_" + Date.now() }, body: JSON.stringify({ body: "TEST_withdraw" }) })).json();
  const wd = await fetch(API + `/api/_probe/notes/${nr.noteId}/withdraw`, { method: "POST", headers: hdr(A) });
  // JRN-1309: a poison job
  const poison = (await w("insert into app.outbox_events (topic, op_key) values ('probe.fail', $1) returning id", ["TEST_poison_" + Date.now()]))[0].id;
  writeFileSync("/tmp/p004_bulk.json", JSON.stringify({ A, N, withdrawn: nr.noteId, poison, t0: Date.now() }));
  console.log(JSON.stringify({ seeded: N, withdraw_status: wd.status, withdrawn: nr.noteId, poison }));
} else {
  const s = JSON.parse(readFileSync("/tmp/p004_bulk.json"));
  const st = await w("select state, count(*)::int n, max(attempts) maxatt, count(distinct leased_by) from app.outbox_events where op_key like 'TEST_bulk:%' group by 1");
  const eff = (await w("select count(*)::int n, count(distinct op_key)::int d from _spine_probe.effects where op_key like 'TEST_bulk:%'"))[0];
  const calls = await (await fetch("http://127.0.0.1:4790/calls")).json();
  const bulkCalls = Object.entries(calls).filter(([k]) => k.startsWith("TEST_bulk:")); const dup = bulkCalls.filter(([, v]) => v > 1).length;
  const wdj = await w("select state, attempts from app.outbox_events where subject_id=$1", [s.withdrawn]);
  const wde = (await w("select count(*)::int n from _spine_probe.effects where subject_id=$1", [s.withdrawn]))[0].n;
  const wdc = Object.keys(calls).filter((k) => k === `note:${s.withdrawn}`).length;
  const p = await w("select state, attempts, last_error, run_after, created_at from app.outbox_events where id=$1", [s.poison]);
  const span = (await w("select extract(epoch from max(done_at)-min(created_at))::float s from app.outbox_events where op_key like 'TEST_bulk:%'"))[0].s;
  console.log(JSON.stringify({ bulk_states: st, effects: eff, provider_calls: bulkCalls.length, provider_dup_calls: dup, span_s: span, withdrawn_job: wdj, withdrawn_effects: wde, withdrawn_remote_calls: wdc, poison: p }));
}
await W.end(); await U.end();
