// P007 H–O (REQ-1601..1620): sign-up, sign-in, sessions and recovery through the real HTTP API and the local OIDC
// issuer double (D-149), on a clone. The nine A02 tests and the V3 Step 02 adversarial cases.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import { join } from "node:path";
import { Pool } from "pg";
import { freePort, startApi, type Api } from "./harness";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const testdb = require("../../../../db/testdb.mjs");

const ISSUER_SECRET = "issuer-double-test-secret-not-a-provider-key";
const ISSUER_ID = "https://issuer.tribe.test";
let a: Api; let worker: Pool; let drop: () => Promise<void>; let issuer: ChildProcess; let issuerUrl = ""; let issuerPort = 0;
const WEB = "https://app.tribe.test";

async function startIssuer(port: number): Promise<ChildProcess> {
  const p = spawn(process.execPath, [join(__dirname, "..", "..", "..", "issuer", "dist", "src", "main.js")], {
    env: { ...process.env, ISSUER_PORT: String(port), ISSUER_ID, ISSUER_PUBLIC_URL: `http://127.0.0.1:${port}/api/_issuer`, ISSUER_SIGNING_SECRET: ISSUER_SECRET, NODE_ENV: "test" }, stdio: "ignore" });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/api/_issuer/health`)).ok) break; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 50)); }
  return p;
}
before(async () => {
  await testdb.ensureTemplate(); const d = await testdb.cloneDb("auth"); drop = d.drop;
  process.env.DATABASE_URL = d.urls.app_user; worker = new Pool({ connectionString: d.urls.app_worker, max: 2 });
  issuerPort = await freePort(); issuerUrl = `http://127.0.0.1:${issuerPort}/api/_issuer`; issuer = await startIssuer(issuerPort);
  a = await startApi({ AUTH_TX_TTL_S: "60", SESSION_TTL_S: "3600", SHARED_SESSION_TTL_S: "1800",
    AUTH_SECRET: "auth-derivation-test-secret", ISSUER_URL: issuerUrl, ISSUER_PUBLIC_URL: issuerUrl, ISSUER_ID, ISSUER_SIGNING_SECRET: ISSUER_SECRET,
    AUTH_CLIENTS: JSON.stringify({ "tribe-mobile": ["tribe://auth/callback", `${WEB}/auth/callback`] }) });
});
after(async () => { await a.stop(); issuer.kill(); await worker.end(); await drop(); });

async function asWorker<T = Record<string, unknown>>(sql: string, p: unknown[] = []): Promise<T[]> {
  const c = await worker.connect();
  try { await c.query("begin"); await c.query("select set_config('try.worker_id','test-reader',true)"); const r = await c.query(sql, p); await c.query("commit"); return r.rows; } finally { c.release(); }
}
const count = async (topic: string) => Number((await asWorker<{ n: string }>("select count(*) n from app.outbox_events where topic = $1", [topic]))[0]!.n);
const b64 = (b: Buffer) => b.toString("base64url");
const post = (path: string, body: unknown, h: Record<string, string> = {}) => fetch(`${a.url}${path}`, { method: "POST", headers: { "content-type": "application/json", ...h }, body: JSON.stringify(body) });
const idem = () => ({ "idempotency-key": `k-${randomUUID()}` });
type Start = { expiresAt: string; transactionId: string; authorizeUrl: string; state: string };
async function start(opts: { key?: string; returnRoute?: string; clientId?: string } = {}) {
  const verifier = b64(randomBytes(32)); const challenge = b64(createHash("sha256").update(verifier).digest());
  const r = await post("/api/v1/auth/start", { clientId: opts.clientId ?? "tribe-mobile", returnRoute: opts.returnRoute ?? "tribe://auth/callback", codeChallenge: challenge, codeChallengeMethod: "S256" },
    { "idempotency-key": opts.key ?? `k-${randomUUID()}` });
  return { r, verifier, body: r.ok ? ((await r.json()) as Start) : null };
}
/** The person completes the issuer page (auto mode); returns the code and state the issuer redirects back with. */
async function authorize(url: string, who: Record<string, string>) {
  const r = await fetch(`${url}&${new URLSearchParams({ auto: "1", ...who })}`, { redirect: "manual" });
  const loc = new URL(r.headers.get("location")!.replace("tribe://", "tribe://x/"));
  return { code: loc.searchParams.get("code")!, state: loc.searchParams.get("state")!, error: loc.searchParams.get("error") };
}
async function signIn(who: Record<string, string>, extra: Record<string, unknown> = {}) {
  const s = await start(); const { code, state } = await authorize(s.body!.authorizeUrl, who);
  const r = await post("/api/v1/auth/callback", { state, code, codeVerifier: s.verifier, ...extra }, idem());
  return { r, body: (await r.json()) as { sessionToken: string; accountId: string; generation: number; created: boolean; expiresAt: string; code?: string } };
}
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });

test("H rule: two subjects that share one email are two accounts; the second has no drafts", async () => {
  const one = await signIn({ name: "Tara", email: "tara@campus.test" });
  assert.equal(one.r.status, 200); assert.equal(one.body.created, true);
  const probe = await post("/api/v1/me/draft-probes", { title: "Tara's first draft" }, { ...bearer(one.body.sessionToken), ...idem() }); assert.equal(probe.status, 201);
  const two = await signIn({ name: "Tara", subject: "tara-second-subject", email: "tara@campus.test" });
  assert.equal(two.r.status, 200); assert.equal(two.body.created, true); assert.notEqual(two.body.accountId, one.body.accountId);
  assert.equal((one.body as { separateFromExisting?: boolean }).separateFromExisting, false);
  assert.equal((two.body as { separateFromExisting?: boolean }).separateFromExisting, true, "the app can say: we did not join these accounts");
  const n = await asWorker<{ n: string }>("select count(*) n from app.outbox_events where topic='account.created' and payload->>'issuer' = $1", [ISSUER_ID]);
  assert.ok(Number(n[0]!.n) >= 2);
  const drafts = await (await fetch(`${a.url}/api/v1/me/draft-probes`, { headers: bearer(two.body.sessionToken) })).json() as { items: unknown[] };
  assert.deepEqual(drafts.items, []);
});

test("I rule: a replayed callback state is 400 STATE_CONSUMED and an unregistered return route is 400 CLIENT_NOT_REGISTERED; no new rows", async () => {
  const s = await start(); const { code, state } = await authorize(s.body!.authorizeUrl, { name: "Ravi" });
  assert.equal((await post("/api/v1/auth/callback", { state, code, codeVerifier: s.verifier }, idem())).status, 200);
  const before = await count("account.created");
  const again = await post("/api/v1/auth/callback", { state, code, codeVerifier: s.verifier }, idem());
  assert.equal(again.status, 400); assert.equal(((await again.json()) as { code: string }).code, "STATE_CONSUMED");
  const bad = await start({ returnRoute: "https://evil.example/cb" });
  assert.equal(bad.r.status, 400); assert.equal(((await bad.r.json()) as { code: string }).code, "CLIENT_NOT_REGISTERED");
  const badClient = await start({ clientId: "someone-else" });
  assert.equal(badClient.r.status, 400);
  assert.equal(await count("account.created"), before);
  const web = await start({ returnRoute: `${WEB}/auth/callback` }); assert.equal(web.r.status, 200, "a registered web route is accepted");
});

test("J second account: after sign-out, account B reads none of A's drafts, even by direct id", async () => {
  const A = await signIn({ name: "Asha" });
  const made = await post("/api/v1/me/draft-probes", { title: "Asha private" }, { ...bearer(A.body.sessionToken), ...idem() });
  const { id } = (await made.json()) as { id: string };
  assert.equal((await post("/api/v1/me/session/end", {}, { ...bearer(A.body.sessionToken), ...idem() })).status, 200);
  assert.equal((await fetch(`${a.url}/api/v1/me`, { headers: bearer(A.body.sessionToken) })).status, 401);
  const B = await signIn({ name: "Bilal" });
  const list = (await (await fetch(`${a.url}/api/v1/me/draft-probes`, { headers: bearer(B.body.sessionToken) })).json()) as { items: { id: string }[] };
  assert.ok(!list.items.some((x) => x.id === id));
  assert.equal((await fetch(`${a.url}/api/v1/me/draft-probes/${id}`, { headers: bearer(B.body.sessionToken) })).status, 404);
});

test("K retry: auth/start repeated with one Idempotency-Key returns the same transaction (one row)", async () => {
  const key = `k-${randomUUID()}`;
  const one = await start({ key }); const two = await start({ key });
  assert.equal(one.r.status, 200); assert.equal(two.body!.transactionId, one.body!.transactionId); assert.equal(two.body!.state, one.body!.state);
});

test("L lost connection: the callback retried with the same key returns the same session (one account, one session)", async () => {
  const s = await start(); const { code, state } = await authorize(s.body!.authorizeUrl, { name: "Meera" }); const k = idem();
  const one = await post("/api/v1/auth/callback", { state, code, codeVerifier: s.verifier }, k); const b1 = (await one.json()) as { sessionToken: string; accountId: string };
  const two = await post("/api/v1/auth/callback", { state, code, codeVerifier: s.verifier }, k); const b2 = (await two.json()) as { sessionToken: string; accountId: string };
  assert.equal(one.status, 200); assert.equal(two.status, 200); assert.equal(b2.sessionToken, b1.sessionToken); assert.equal(b2.accountId, b1.accountId);
});

test("M expired: after Sign out all devices, the other device's next permission call is 401 SESSION_EXPIRED; the caller keeps going", async () => {
  const phoneA = await signIn({ name: "Tara M" }); const phoneB = await signIn({ name: "Tara M" });
  assert.equal(phoneB.body.accountId, phoneA.body.accountId);
  const rv = await post("/api/v1/me/sessions/revoke", {}, { ...bearer(phoneA.body.sessionToken), ...idem() });
  assert.equal(rv.status, 200); assert.equal(((await rv.json()) as { revoked: number }).revoked, 1);
  const b = await fetch(`${a.url}/api/v1/me`, { headers: bearer(phoneB.body.sessionToken) });
  assert.equal(b.status, 401); assert.equal(((await b.json()) as { code: string }).code, "SESSION_EXPIRED");
  assert.equal((await fetch(`${a.url}/api/v1/me`, { headers: bearer(phoneA.body.sessionToken) })).status, 200);
  assert.ok((await count("session.revoked")) >= 1);
});

test("N race: two callbacks arriving together for a new subject create exactly one account and one account.created", async () => {
  const who = { name: `Race ${randomUUID()}` };
  const s1 = await start(); const s2 = await start();
  const c1 = await authorize(s1.body!.authorizeUrl, who); const c2 = await authorize(s2.body!.authorizeUrl, who);
  const before = await count("account.created");
  const [r1, r2] = await Promise.all([post("/api/v1/auth/callback", { state: c1.state, code: c1.code, codeVerifier: s1.verifier }, idem()),
    post("/api/v1/auth/callback", { state: c2.state, code: c2.code, codeVerifier: s2.verifier }, idem())]);
  const [b1, b2] = [(await r1.json()) as { accountId: string; created: boolean }, (await r2.json()) as { accountId: string; created: boolean }];
  assert.equal(r1.status, 200); assert.equal(r2.status, 200); assert.equal(b1.accountId, b2.accountId);
  assert.equal([b1.created, b2.created].filter(Boolean).length, 1); assert.equal(await count("account.created"), before + 1);
});

test("O adversarial: a forged adult verdict, a forged token, a replayed consumed transaction and a stale success after a newer denial grant nothing", async () => {
  // a client-supplied verdict is not part of the contract
  const s = await start(); const c = await authorize(s.body!.authorizeUrl, { name: "Minor One", age: "minor" });
  const forged = await post("/api/v1/auth/callback", { state: c.state, code: c.code, codeVerifier: s.verifier, adult: true }, idem());
  assert.equal(forged.status, 400);
  // the issuer said minor: no account
  const s2 = await start(); const c2 = await authorize(s2.body!.authorizeUrl, { name: "Minor Two", age: "minor" });
  const minor = await post("/api/v1/auth/callback", { state: c2.state, code: c2.code, codeVerifier: s2.verifier }, idem());
  assert.equal(minor.status, 403); assert.equal(((await minor.json()) as { code: string }).code, "NOT_ELIGIBLE");
  // stale success: an adult verdict issued before the newer denial arrives last
  const who = { name: `Stale ${randomUUID()}` };
  const old = await start(); const oldCode = await authorize(old.body!.authorizeUrl, { ...who, age: "adult", verdict_offset_s: "-60" });
  const newer = await start(); const newCode = await authorize(newer.body!.authorizeUrl, { ...who, age: "minor" });
  assert.equal((await post("/api/v1/auth/callback", { state: newCode.state, code: newCode.code, codeVerifier: newer.verifier }, idem())).status, 403);
  const stale = await post("/api/v1/auth/callback", { state: oldCode.state, code: oldCode.code, codeVerifier: old.verifier }, idem());
  assert.equal(stale.status, 403);
  // a token signed with another key: TOKEN_INVALID (the API is pointed at an issuer it cannot trust)
  const s3 = await start(); const c3 = await authorize(s3.body!.authorizeUrl, { name: "Forger", forge: "1" });
  const tok = await post("/api/v1/auth/callback", { state: c3.state, code: c3.code, codeVerifier: s3.verifier }, idem());
  assert.equal(tok.status, 401); assert.equal(((await tok.json()) as { code: string }).code, "TOKEN_INVALID");
  // a wrong PKCE verifier grants nothing
  const s4 = await start(); const c4 = await authorize(s4.body!.authorizeUrl, { name: "Pkce" });
  assert.equal((await post("/api/v1/auth/callback", { state: c4.state, code: c4.code, codeVerifier: b64(randomBytes(32)) }, idem())).status, 401);
  // replay of a consumed transaction with a new key
  assert.equal((await post("/api/v1/auth/callback", { state: c4.state, code: c4.code, codeVerifier: s4.verifier }, idem())).status, 400);
  const accounts = await asWorker<{ n: string }>("select count(*) n from app.outbox_events where topic='account.created' and payload->>'issuer' = $1 and payload->>'account_id' is not null", [ISSUER_ID]);
  assert.ok(Number(accounts[0]!.n) >= 1);
});

test("recovery: Find my work opens one request in 'proof needed' (neutral 202), shows its status, and a second open is 409 REQUEST_OPEN", async () => {
  const B = await signIn({ name: "Tara R", subject: "tara-r-new", email: "tara.r@campus.test" });
  const r = await post("/api/v1/recovery-requests", { email: "tara.r@campus.test" }, { ...bearer(B.body.sessionToken), ...idem() });
  assert.equal(r.status, 202); const body = (await r.json()) as { id: string; state: string }; assert.equal(body.state, "proof_needed");
  const st = await fetch(`${a.url}/api/v1/recovery-requests/${body.id}`, { headers: bearer(B.body.sessionToken) });
  assert.equal(st.status, 200); assert.equal(((await st.json()) as { state: string }).state, "proof_needed");
  const again = await post("/api/v1/recovery-requests", { email: "other@campus.test" }, { ...bearer(B.body.sessionToken), ...idem() });
  assert.equal(again.status, 409); assert.equal(((await again.json()) as { code: string }).code, "REQUEST_OPEN");
  assert.ok((await count("recovery.opened")) >= 1);
  const C = await signIn({ name: "Someone Else" });
  assert.equal((await fetch(`${a.url}/api/v1/recovery-requests/${body.id}`, { headers: bearer(C.body.sessionToken) })).status, 404);
});

test("H recovery refuses unstorable notes before reserving a key and preserves a corrected note", async () => {
  const { body } = await signIn({ name: "Reader" });
  const headers = { ...bearer(body.sessionToken), ...idem() };
  const submit = (note: string) => post("/api/v1/recovery-requests", { email: "reader@example.test", note }, headers);
  for (const note of ["hidden\u0000text", "\ud800", "\udc00end"]) {
    const refused = await submit(note);
    assert.equal(refused.status, 400);
    const problem = await refused.json() as { code: string; issues: unknown[] };
    assert.equal(problem.code, "VALIDATION_FAILED");
    assert.deepEqual(problem.issues, [{ path: "note", code: "invalid_format" }]);
    assert.ok(!JSON.stringify(problem).includes("hidden"));
  }
  const note = "क".repeat(499) + "📖";
  const accepted = await submit(note);
  assert.equal(accepted.status, 202);
  const { id } = await accepted.json() as { id: string };
  const user = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const { resolveContext, withActor } = await import("../src/db");
    const ctx = resolveContext({ actorId: body.accountId, sessionEpoch: body.generation });
    const result = await withActor(user, ctx, (c) => c.query("select note from app.recovery_requests where id = $1", [id]));
    assert.deepEqual(result.rows, [{ note }]);
  } finally { await user.end(); }
});

test("issuer down: auth/start is 503 ISSUER_UNAVAILABLE and opens no attempt", async () => {
  issuer.kill(); await new Promise((r) => setTimeout(r, 200));
  const s = await start(); assert.equal(s.r.status, 503); assert.equal(((await s.r.json()) as { code: string }).code, "ISSUER_UNAVAILABLE");
  issuer = await startIssuer(issuerPort);
  assert.equal((await start()).r.status, 200);
});

test("rate limit keys on the session's account: two tokens of one account share one budget (D-146, V-33)", async () => {
  const one = await signIn({ name: "Limit" }); const two = await signIn({ name: "Limit" });
  assert.equal(one.body.accountId, two.body.accountId);
  const small = await startApi({ ...Object.fromEntries(["AUTH_SECRET", "ISSUER_URL", "ISSUER_PUBLIC_URL", "ISSUER_ID", "ISSUER_SIGNING_SECRET", "AUTH_CLIENTS"].map((k) => [k, "x"])), RATE_LIMIT_PER_MIN: "3" });
  try {
    const codes: number[] = [];
    for (const t of [one, two, one, two]) codes.push((await fetch(`${small.url}/api/v1/me`, { headers: bearer(t.body.sessionToken) })).status);
    assert.deepEqual(codes, [200, 200, 200, 429]);
    assert.ok(!small.logs.join("\n").includes(one.body.sessionToken), "tokens never reach the log");
  } finally { await small.stop(); }
});

test("K fixed sign-in and session lifetimes follow database time", async () => {
  const now = async () => (await worker.query<{ stamp: Date }>("select now() as stamp")).rows[0]!.stamp.getTime();
  const beforeStart = await now();
  const attempt = await start();
  assert.equal(attempt.r.status, 200);
  const opened = Date.parse(attempt.body!.expiresAt) - 600_000;
  assert.ok(opened >= beforeStart && opened <= await now(), "ten-minute transaction");
  for (const shared of [false, true]) {
    const beforeSession = await now();
    const session = await signIn({ name: shared ? "Shared timer" : "Personal timer" }, { shared });
    assert.equal(session.r.status, 200);
    const duration = (shared ? 12 : 30 * 24) * 3_600_000;
    const issued = Date.parse(session.body.expiresAt) - duration;
    assert.ok(issued >= beforeSession && issued <= await now(), shared ? "shared lifetime" : "personal lifetime");
  }
});
