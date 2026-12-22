// VD-123.08: ending a phone stays quick with millions of sessions stored. The plan's own size takes minutes to fill:
// SESSIONS=5000000 ENDS=1000 node --test --test-timeout=1800000 apps/api/test/many-sessions.test.mjs
// Its numbers are in benchmarks/drama/door.csv; the usual run is a smaller table with the same statements and indexes.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadavg } from "node:os";
import { after, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { adminClient, cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { readAnswer, stage, untilRefused } from "../dist/test/harness.js";

const SESSIONS = Number(process.env.SESSIONS ?? 50_000);
const ENDS = Number(process.env.ENDS ?? 20);
const PHONES = 5; // of each account
const STEP = 250_000;
const CHECKS = 5_000;

await ensureTemplate();
const db = await cloneDb("many");
const admin = await adminClient(db.name);
await admin.query("set session_replication_role = replica"); // the rows below fit together: no check of each one
for (let first = 0; first < SESSIONS; first += STEP) {
  const last = Math.min(first + STEP, SESSIONS) - 1;
  const people = [first / PHONES, Math.floor(last / PHONES)];
  await admin.query(
    `insert into app.accounts (id, phone_key, phone_hash, phone_sealed, pin_hash, age_declared_at, terms_version)
      select md5('person ' || n)::uuid, 1, sha256(convert_to('number ' || n, 'UTF8')), 'the sealed number of a phone', '$argon2id$none', now(), '2026-12'
        from generate_series($1::int, $2::int) n`,
    people,
  );
  await admin.query(
    "insert into app.session_epochs (actor_id, epoch) select md5('person ' || n)::uuid, 1 from generate_series($1::int, $2::int) n",
    people,
  );
  await admin.query(
    `insert into app.sessions (account_id, generation, token_hash, device_hash, device_label, expires_at)
      select md5('person ' || i / ${PHONES})::uuid, 1, sha256(convert_to(lpad(i::text, 40, '0'), 'UTF8')), sha256(convert_to('device ' || i, 'UTF8')), 'phone ' || i, now() + interval '180 days'
        from generate_series($1::int, $2::int) i`,
    [first, last],
  );
}
await admin.query("vacuum analyze");
const before = await scans();
const { apis, urls, close } = await stage(db, 3, {
  ACCESS_TOKEN_KEYS: "synthetic-access-key-for-tests-000",
  RATE_LIMIT_IP_PER_MIN: "1000000",
});
after(async () => {
  await admin.end();
  await close();
});

/** @param {number} n Which process. @param {string} what Method and path. @param {number} phone */
async function call(n, what, phone) {
  const [method = "", path = ""] = what.split(" ");
  const headers = { authorization: `Bearer ${String(phone).padStart(40, "0")}` };
  const url = new URL("/api/v1/" + path, urls[n % urls.length]);
  return readAnswer(await fetch(url, { method, headers }));
}
/** The first phone of a person ends the second. The ms until all processes refuse that one's access token. @param {number} person */
async function end(person) {
  const mine = person * PHONES;
  const { accessToken } = (await call(person, "POST auth/refresh", mine + 1)).body;
  const { items } = (await call(person, "GET me/sessions", mine)).body;
  assert.equal(items.length, PHONES);
  const other = items.find((one) => one.device === `phone ${mine + 1}`);
  assert.equal((await call(person, `DELETE me/sessions/${String(other?.id)}`, mine)).status, 204);
  const ended = performance.now();
  await sleep(3_000); // the list of ended phones is read this often, so most are refused at the first question
  const told = await Promise.all(urls.map((one) => untilRefused(one, accessToken)));
  assert.deepEqual(new Set(told.map((one) => one.reason)), new Set(["ended"]));
  return performance.now() - ended;
}
/** A hundred people a second look at their phones until the signal. The ms of each. @param {AbortSignal} signal */
async function reading(signal) {
  const all = [];
  const read = async (/** @type {number} */ phone) => {
    const started = performance.now();
    assert.equal((await call(phone, "GET me/sessions", phone)).status, 200);
    return performance.now() - started;
  };
  while (!signal.aborted) {
    all.push(read(PHONES * Math.floor((Math.random() * SESSIONS) / PHONES) + 2));
    await sleep(10);
  }
  return (await Promise.all(all)).sort((a, b) => a - b);
}
/** How often a statement read the sessions through, and how often it went by an index. */
async function scans() {
  const others =
    "select from pg_stat_activity where datname = current_database() and pid <> pg_backend_pid()";
  while ((await admin.query(others)).rowCount !== 0) await sleep(50); // a connection hands in its counts when it closes
  const { rows } = await admin.query(
    "select seq_scan::int as through, idx_scan::int as looked from pg_stat_user_tables where relid = 'app.sessions'::regclass",
  );
  return rows[0];
}
/** Ms of the database's own processor time for one check, and by the clock: sessions from all over the table, one after another. */
async function costOfCheck() {
  const { pid } = (await admin.query("select pg_backend_pid() as pid")).rows[0];
  const used = () => {
    const fields =
      readFileSync(`/proc/${String(pid)}/stat`, "utf8")
        .split(") ")[1]
        ?.split(" ") ?? [];
    return (Number(fields[11]) + Number(fields[12])) * 10; // user and system, in hundredths of a second
  };
  const [first, started] = [used(), performance.now()];
  const { rows } = await admin.query(
    `select count(session_id)::int as live from generate_series(1, $1::int) n
      cross join lateral app.session_actor(sha256(convert_to(lpad((n * 2654435761 % $2::int)::text, 40, '0'), 'UTF8')))`,
    [CHECKS, SESSIONS],
  );
  assert.ok(rows[0].live > CHECKS * 0.9, "live ones, not misses");
  const [cpu, clock] = [used() - first, performance.now() - started];
  return { cpu: cpu / CHECKS, clock: clock / CHECKS };
}
/** Pages that one reading of the list of ended phones touches. The first reading also learns what the function is. */
async function pagesOfList() {
  const sql = "explain (analyze, buffers, format json) select from app.ended_sessions(13)";
  await admin.query(sql);
  const { Plan: plan } = (await admin.query(sql)).rows[0]["QUERY PLAN"][0];
  return Number(plan["Shared Hit Blocks"]) + Number(plan["Shared Read Blocks"]);
}

test("with many sessions stored an ended phone is refused everywhere within five seconds, a check costs under a millisecond, and no statement reads the table through", async () => {
  const stop = new AbortController();
  const reads = reading(stop.signal);
  const waits = [];
  try {
    for (let i = 0; i < ENDS; i += 100) {
      const some = Array.from({ length: Math.min(100, ENDS - i) }, (_, k) => i + k);
      const people = some.map((k) => Math.floor((k * SESSIONS) / PHONES / ENDS));
      waits.push(...(await Promise.all(people.map(end))));
    }
  } finally {
    stop.abort();
  }
  const times = await reads;
  await Promise.all(apis.map((api) => api.stop()));
  const [counts, list, cost] = [await scans(), await pagesOfList(), await costOfCheck()];
  const [slowest, p95] = [Math.max(...waits), times[Math.floor(times.length * 0.95)] ?? 0];
  const told = { sessions: SESSIONS, ended: waits.length, slowest, reads: times.length, p95 };
  console.log(JSON.stringify({ evidence: "ms", ...told, check: cost, list, load: loadavg()[0] }));
  assert.equal(waits.length, ENDS);
  assert.ok(waits.every((ms) => ms < 5_000));
  assert.ok(cost.cpu < 1);
  assert.equal(counts.through, before.through);
  assert.ok(counts.looked > Number(before.looked) + ENDS);
  assert.ok(list < 20 + 3 * ENDS, "the list finds its few phones by their own index");
});
