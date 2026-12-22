// P002 E–O (REQ-1102..1118): black-box tests against the real built API process.
import { test, after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { rootCertificates } from "node:tls";
import { db, closeDb } from "../src/db";
import { PLANTED, plantedValues } from "@tribe/fixtures";
import { startApi, type Api } from "./harness";
/* eslint-disable @typescript-eslint/no-explicit-any */
const body = async (r: Response): Promise<any> => r.json();

const started: Api[] = [];
// P003 U: a disposable clone per test file; the API connects as app_user.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const testdb = require("../../../../db/testdb.mjs");
let dropDb: () => Promise<void> = async () => {};
before(async () => { await testdb.ensureTemplate(); const d = await testdb.cloneDb("api"); dropDb = d.drop; process.env.DATABASE_URL = d.urls.app_user; });
after(async () => { for (const a of started) await a.stop(); await dropDb(); });
async function api(env: Record<string, string | undefined> = {}) { const a = await startApi(env); started.push(a); return a; }
const isProblem = (r: Response, b: Record<string, unknown>, status: number, code: string) => {
  assert.equal(r.status, status);
  assert.match(r.headers.get("content-type") ?? "", /^application\/problem\+json/);
  for (const k of ["type", "title", "status", "code", "correlationId"]) assert.ok(k in b, `problem has ${k}`);
  assert.equal(b.status, status); assert.equal(b.code, code);
  assert.equal(b.correlationId, r.headers.get("x-correlation-id"));
};

test("E health: 200 {ok, db:true} with a correlation id and no-store", async () => {
  const a = await api();
  const r = await fetch(`${a.url}/api/health`);
  assert.equal(r.status, 200);
  assert.deepEqual(await body(r), { ok: true, db: true });
  assert.match(r.headers.get("x-correlation-id") ?? "", /^[0-9a-f-]{36}$/);
  assert.equal(r.headers.get("cache-control"), "no-store");
});

test("E health: 503 DB_UNAVAILABLE when PostgreSQL is unreachable", async () => {
  const a = await api({ DATABASE_URL: "postgresql://app_user:x@127.0.0.1:1/none" });
  const r = await fetch(`${a.url}/api/health`);
  isProblem(r, await body(r), 503, "DB_UNAVAILABLE");
});

test("F openapi: the committed document matches the served routes and has no runtime endpoint", async () => {
  const a = await api();
  const r = await fetch(`${a.url}/api/openapi.json`);
  isProblem(r, await body(r), 404, "NOT_FOUND");
  const contract = join(__dirname, "../../../../packages/contracts/openapi.json");
  const doc = JSON.parse(readFileSync(contract, "utf8")) as {
    openapi: string;
    paths: Record<string, Record<string, { operationId: string }>>;
  };
  assert.match(doc.openapi, /^3\.1\./);
  const ops: string[] = [];
  for (const [p, item] of Object.entries(doc.paths))
    for (const m of Object.keys(item)) ops.push(`${m.toUpperCase()} ${p}`);
  assert.ok(ops.includes("GET /api/health") && !ops.includes("GET /api/openapi.json"));
  assert.equal(new Set(ops).size, ops.length);
  const ids = ops.length; assert.equal(new Set(Object.values(doc.paths).flatMap((i) => Object.values(i).map((o) => o.operationId))).size, ids);
  const served = await body(await fetch(`${a.url}/api/_probe/routes`));
  assert.deepEqual([...ops].map((o) => o.replace(/\{(\w+)\}/g, ":$1")).sort(), [...(served.routes as string[])].filter((x) => !x.includes("/_probe/")).sort());
});

test("G errors: an unknown route is a 404 problem", async () => {
  const a = await api();
  const r = await fetch(`${a.url}/api/does-not-exist`);
  isProblem(r, await body(r), 404, "NOT_FOUND");
});

test("H validation: 400 VALIDATION_FAILED with field paths and no echoed values; the probe is off without the flag", async () => {
  const a = await api();
  const r = await fetch(`${a.url}/api/_probe/validate`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ handle: "X!", age: 12, email: "leakme-value", extra: "leakme-extra" }) });
  const b = await body(r); isProblem(r, b, 400, "VALIDATION_FAILED");
  assert.deepEqual([...new Set((b.issues as { path: string }[]).map((i) => i.path))].sort(), ["(root)", "age", "email", "handle"]);
  assert.ok(!JSON.stringify(b).includes("leakme"));
  const ok = await fetch(`${a.url}/api/_probe/validate`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ handle: "asha_1", age: 21, email: "a@b.in" }) });
  assert.equal(ok.status, 200);
  const off = await api({ API_ENABLE_TEST_PROBE: "0" });
  assert.equal((await fetch(`${off.url}/api/_probe/validate`, { method: "POST" })).status, 404);
});

test("O body limits: over 64 KB is a 413 problem; broken JSON is a 400 problem", async () => {
  const a = await api();
  const big = JSON.stringify({ handle: "a".repeat(70 * 1024) });
  const r = await fetch(`${a.url}/api/_probe/validate`, { method: "POST", headers: { "content-type": "application/json" }, body: big });
  isProblem(r, await body(r), 413, "BODY_TOO_LARGE");
  const j = await fetch(`${a.url}/api/_probe/validate`, { method: "POST", headers: { "content-type": "application/json" }, body: "{not json" });
  isProblem(j, await body(j), 400, "BAD_JSON");
});

test("N rate limit: the 11th request in a minute from one IP (health is exempt) is a 429 problem with Retry-After; keys stay bounded", async () => {
  const a = await api({ RATE_LIMIT_IP_PER_MIN: "10", RATE_LIMIT_MAX_KEYS: "500" });
  const codes: number[] = [];
  for (let i = 0; i < 11; i++) codes.push((await fetch(`${a.url}/api/_probe/stats`, { headers: { "x-forwarded-for": "203.0.113.7" } })).status);
  assert.deepEqual(codes.slice(0, 10), Array(10).fill(200));
  const r = await fetch(`${a.url}/api/_probe/stats`, { headers: { "x-forwarded-for": "203.0.113.7" } });
  isProblem(r, await body(r), 429, "RATE_LIMITED");
  assert.ok(Number(r.headers.get("retry-after")) >= 1);
  assert.equal((await fetch(`${a.url}/api/_probe/stats`, { headers: { "x-forwarded-for": "203.0.113.8" } })).status, 200, "another IP is not limited");
  for (let i = 0; i < 3000; i++) await fetch(`${a.url}/api/_probe/stats`, { headers: { "x-forwarded-for": `198.51.${i >> 8}.${i & 255}` } });
  const st = await body(await fetch(`${a.url}/api/_probe/stats`, { headers: { "x-forwarded-for": "192.0.2.1" } }));
  assert.ok(st.rate_keys <= 500, `rate keys bounded (${st.rate_keys})`);
});

test("O CORS: the allowlisted origin is echoed (never *); another origin gets no CORS grant and its preflight is refused", async () => {
  const a = await api();
  const ok = await fetch(`${a.url}/api/health`, { headers: { origin: "https://allowed.example.invalid" } });
  assert.equal(ok.headers.get("access-control-allow-origin"), "https://allowed.example.invalid");
  const bad = await fetch(`${a.url}/api/health`, { headers: { origin: "https://evil.example.invalid" } });
  assert.equal(bad.headers.get("access-control-allow-origin"), null);
  const pre = await fetch(`${a.url}/api/health`, { method: "OPTIONS", headers: { origin: "https://evil.example.invalid", "access-control-request-method": "GET" } });
  isProblem(pre, await body(pre), 403, "CORS_REFUSED");
});

test("J redaction: planted secrets never reach a log line; every request log line has a correlation id", async () => {
  const a = await api();
  await fetch(`${a.url}/api/health?email=${encodeURIComponent(PLANTED.email)}&code=${PLANTED.otpCode}&phone=${encodeURIComponent(PLANTED.phone)}`, { headers: { authorization: PLANTED.bearer, cookie: PLANTED.cookie } });
  await fetch(`${a.url}/api/_probe/validate`, { method: "POST", headers: { "content-type": "application/json", authorization: PLANTED.bearer }, body: JSON.stringify({ handle: "x", age: 1, email: PLANTED.email, card: PLANTED.card, upi: PLANTED.upi, link: PLANTED.mediaLink }) });
  await fetch(`${a.url}/api/_probe/log?note=${encodeURIComponent(`${PLANTED.mediaLink} ${PLANTED.card} ${PLANTED.upi} ${PLANTED.phone}`)}`);
  await fetch(`${a.url}/api/nope/${encodeURIComponent(PLANTED.email)}`);
  await new Promise((r) => setTimeout(r, 200));
  const hits = plantedValues().filter((v) => a.logs.some((l) => l.includes(v)));
  assert.deepEqual(hits, [], "no planted value in any log line");
  const reqLines = a.logs.filter((l) => l.includes('"msg":"request"'));
  assert.ok(reqLines.length >= 4 && reqLines.every((l) => /"correlationId":"[0-9a-f-]{36}"/.test(l)));
});

test("J redaction: a bare phone number (no +) in a path segment is not logged", async () => {
  const a = await api();
  await fetch(`${a.url}/api/nope/919876543210`);
  await fetch(`${a.url}/api/nope/9876543210/x`);
  await new Promise((r) => setTimeout(r, 200));
  assert.deepEqual(["919876543210", "9876543210"].filter((v) => a.logs.some((l) => l.includes(v))), []);
});

test("G body: a non-JSON body on a JSON route is 415 UNSUPPORTED_MEDIA_TYPE problem+json", async () => {
  const a = await api();
  const r = await fetch(`${a.url}/api/_probe/validate`, { method: "POST", headers: { "content-type": "text/plain" }, body: "hello" });
  const b = await body(r);
  isProblem(r, b, 415, "UNSUPPORTED_MEDIA_TYPE");
});

test("J redaction: correlation ids survive redaction, so a log line matches its x-correlation-id header", async () => {
  const a = await api();
  const ids = ["11111111-2222-4333-8444-123456789012", "abcdef12-3456-4789-8abc-000000000001"];
  for (const id of ids) {
    const r = await fetch(`${a.url}/api/health`, { headers: { "x-correlation-id": id } });
    assert.equal(r.headers.get("x-correlation-id"), id);
  }
  await new Promise((r) => setTimeout(r, 200));
  for (const id of ids) assert.ok(a.logs.some((l) => l.includes(`"correlationId":"${id}"`)), `log line carries ${id}`);
});

test("K config: a missing required key stops the boot and names the key, without printing any value", async () => {
  const a = await startApi({ DATABASE_URL: undefined, CORS_ALLOWLIST: "https://planted-config-value.example.invalid" }, false);
  started.push(a);
  const code = await a.exited;
  assert.notEqual(code, 0);
  const all = a.logs.join("\n");
  assert.match(all, /DATABASE_URL/);
  assert.ok(!all.includes("planted-config-value"), "no config value printed");
});

test("M graceful shutdown: in-flight finishes, new requests get 503 SHUTTING_DOWN with Retry-After, exit 0", async () => {
  const a = await api();
  const slow = fetch(`${a.url}/api/_probe/slow?ms=1500`);
  await new Promise((r) => setTimeout(r, 300));
  a.proc.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 150));
  const r = await fetch(`${a.url}/api/health`);
  isProblem(r, await body(r), 503, "SHUTTING_DOWN");
  assert.ok(Number(r.headers.get("retry-after")) >= 1);
  assert.equal((await slow).status, 200);
  assert.equal(await a.exited, 0);
});

test("X API: PostgreSQL dropping its connections does not crash it; health recovers", async () => {
  const { Pool } = await import("pg");
  const pg = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  const a = await api();
  assert.equal((await fetch(`${a.url}/api/health`)).status, 200);
  await pg.query("select pg_terminate_backend(pid) from pg_stat_activity where application_name='tribe-api' and datname=current_database()");
  await pg.end();
  await new Promise((r) => setTimeout(r, 600));
  assert.equal(a.proc.exitCode, null, "API still running");
  assert.equal((await fetch(`${a.url}/api/health`)).status, 200);
});

test("Q ingress refuses the test actor header outside test mode", async () => {
  const a = await api({ API_ENABLE_TEST_PROBE: undefined });
  for (const value of ["test-only-marker", ""]) {
    const response = await fetch(`${a.url}/api/health`, { headers: { "x-probe-actor": value } });
    const problem = await body(response);
    isProblem(response, problem, 400, "VALIDATION_FAILED");
    assert.equal(JSON.stringify(problem).includes("test-only-marker"), false);
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
  assert.equal((await fetch(`${a.url}/api/health`)).status, 200);
});

test("Q ingress keeps the test actor header available in probe mode", async () => {
  const a = await api({ API_ENABLE_TEST_PROBE: "1" });
  const response = await fetch(`${a.url}/api/health`, { headers: { "x-probe-actor": "fixture" } });
  assert.equal(response.status, 200);
});

test("Q ingress limits requests by the trusted boundary at zero, one and two hops", async () => {
  const expected = [
    ["0", [200, 429, 429, 429]],
    ["1", [200, 429, 429, 200]],
    ["2", [200, 429, 200, 429]],
    [undefined, [200, 429, 429, 200]],
  ] as const;
  for (const [hops, statuses] of expected) {
    const a = await api({ TRUST_PROXY_HOPS: hops, RATE_LIMIT_IP_PER_MIN: "1" });
    const actual: number[] = [];
    for (const chain of ["1, 2, 3", "4, 2, 3", "4, 5, 3", "4, 2, 6"]) {
      const forwarded = chain.split(", ").map((n) => `192.0.2.${n}`).join(", ");
      const r = await fetch(`${a.url}/api/_probe/stats`, { headers: { "x-forwarded-for": forwarded } });
      actual.push(r.status);
      await r.body?.cancel();
    }
    assert.deepEqual(actual, statuses, `trust boundary: ${hops ?? "loopback"}`);
  }
});

test("Q ingress rejects invalid hop counts without logging their values", async () => {
  for (const value of ["invalid-setting", "-1", "1.5", "9007199254740992"]) {
    const a = await api({ TRUST_PROXY_HOPS: value });
    assert.equal(a.proc.exitCode, 1);
    const logs = a.logs.join("\n");
    assert.match(logs, /TRUST_PROXY_HOPS/);
    assert.equal(logs.includes("invalid-setting"), false);
  }
});
const remoteUrl = "postgresql://app_user:x%40y@db.example.invalid:25060/tribe%2Dtest";
const ca = rootCertificates[0];
assert.ok(ca);

async function refusesDatabase(url: string, certificate: string | undefined, key: string) {
  const a = await api({ DATABASE_URL: url, CA_CERT: certificate });
  assert.equal(a.proc.exitCode, 1);
  assert.equal(a.logs.length, 1);
  assert.ok(a.logs[0]?.endsWith(`"msg":"boot_failed","error":"Invalid ${key}"}`));
}

test("Q database refuses any binding except an unambiguous app_user login", async () => {
  for (const url of [
    "postgresql://owner_migrator:x@127.0.0.1/tribe",
    "postgresql://localhost/tribe",
    remoteUrl + "?user=owner_migrator",
    "malformed-marker",
    remoteUrl + "%xx",
  ]) await refusesDatabase(url, ca, "DATABASE_URL");
});

test("Q database refuses missing, empty and invalid remote CA certificates", async () => {
  for (const cert of [undefined, "", "   ", "invalid-certificate-marker"]) {
    await refusesDatabase(remoteUrl + "?sslmode=require", cert, "CA_CERT");
  }
});

test("Q database remote boot accepts a CA and the provider sslmode", async () => {
  const a = await api({ DATABASE_URL: remoteUrl + "?sslmode=require", CA_CERT: ca });
  assert.equal(a.proc.exitCode, null);
  assert.ok(a.logs.some((line) => line.includes('"msg":"listening"')));
  assert.ok(a.logs.every((line) => !line.includes("db.example.invalid") && !line.includes("CERTIFICATE")));
});

test("Q database supplies verified TLS and decoded fields without a connection string", async () => {
  for (const mode of ["require", "disable"]) {
    try {
      const { options } = db(remoteUrl + "?sslmode=" + mode, ca);
      assert.ok(options.connectionString === undefined, "URL is never forwarded");
      assert.equal(options.host, "db.example.invalid");
      assert.equal(options.port, 25060);
      assert.equal(options.database, "tribe-test");
      assert.equal(options.user, "app_user");
      assert.ok(options.password === "x@y");
      assert.deepEqual(options.ssl, { ca, rejectUnauthorized: true });
    } finally { await closeDb(); }
  }
});

test("Q database requires explicit configuration and supports local PostgreSQL", async () => {
  try {
    assert.throws(() => db(), { message: "Invalid DATABASE_URL" });
    for (const url of [
      remoteUrl.replace("app_user", "owner_migrator"),
      remoteUrl + "?user=owner_migrator",
      remoteUrl.replace("postgresql:", "https:"),
      remoteUrl.replace(":25060", ":0"),
      remoteUrl.replace("x%40y", ""),
    ]) assert.throws(() => db(url, ca), { message: "Invalid DATABASE_URL" });
    assert.throws(() => db(remoteUrl), { message: "Invalid CA_CERT" });
    for (const host of ["127.0.0.1", "[::1]"]) {
      const { options } = db(`postgresql://app_user:x@${host}/tribe`);
      assert.equal(options.user, "app_user");
      assert.equal(options.port, 5432);
      assert.equal(options.host, host.replace(/[\[\]]/g, ""));
      assert.equal(options.ssl, false);
      await closeDb();
    }
  } finally { await closeDb(); }
});
