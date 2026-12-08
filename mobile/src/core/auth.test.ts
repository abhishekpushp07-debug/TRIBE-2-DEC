// P007 R–W (REQ-1601..1620): the app's sign-in layer as plain TypeScript. PKCE S256, one pending attempt per state,
// a retried callback reuses its Idempotency-Key, shared-phone sessions are never persisted, a 401 SESSION_EXPIRED on
// any call signs the app out, and hard moments map to Product p060's words.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
// eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-explicit-any
const load = (p: string): any => { try { return require(p); } catch { return {}; } };
const store = () => { const m = new Map<string, string>(); return { m, get: async (k: string) => m.get(k) ?? null, set: async (k: string, v: string) => { m.set(k, v); }, remove: async (k: string) => { m.delete(k); } }; };
const ok = (status: number, data: unknown) => ({ ok: true, status, data });
const bad = (status: number, code: string) => ({ ok: false, status, problem: { code, status, title: code, type: "x", correlationId: "c" } });
type Call = { op: string; init: { headers?: Record<string, string>; body?: string } };
function fakeApi(over: Record<string, (init: Call["init"]) => unknown> = {}) {
  const calls: Call[] = [];
  const op = (name: string, dflt: (init: Call["init"]) => unknown) => async (init: Call["init"]) => { calls.push({ op: name, init }); return (over[name] ?? dflt)(init); };
  return { calls, api: {
    startAuth: op("startAuth", (i) => { const b = JSON.parse(i.body!); return ok(200, { transactionId: "t1", state: "state-abc", authorizeUrl: `https://issuer/authorize?state=state-abc&cc=${b.codeChallenge}`, expiresAt: "x" }); }),
    authCallback: op("authCallback", () => ok(200, { sessionToken: "tok-" + "a".repeat(40), accountId: "acc-1", generation: 1, created: true, expiresAt: "x", separateFromExisting: false })),
    getMe: op("getMe", () => ok(200, { accountId: "acc-1", generation: 1, shared: false })),
    revokeSessions: op("revokeSessions", () => ok(200, { revoked: 1, generation: 2 })),
    endSession: op("endSession", () => ok(200, { ended: true })),
  } };
}
const deps = (api: unknown, secure = store(), extra: Record<string, unknown> = {}) => ({ api, secure, returnRoute: "tribe://auth/callback",
  random: (n: number) => new Uint8Array(randomBytes(n)), sha256: async (s: string) => createHash("sha256").update(s).digest("base64url"), newKey: () => `k-${randomBytes(8).toString("hex")}`, ...extra });

test("R begin: PKCE S256 (the challenge is the SHA-256 of the stored verifier), the pending attempt is kept for its state", async () => {
  const { createAuth } = load("./auth"); assert.equal(typeof createAuth, "function", "createAuth is exported");
  const f = fakeApi(); const sec = store(); const a = createAuth(deps(f.api, sec));
  const r = await a.begin({ shared: false }); assert.equal(r.ok, true); assert.match(r.authorizeUrl, /^https:\/\/issuer\/authorize/);
  const body = JSON.parse(f.calls[0]!.init.body!); assert.equal(body.codeChallengeMethod, "S256"); assert.equal(body.returnRoute, "tribe://auth/callback");
  const pending = JSON.parse(sec.m.get("tribe.session.pending")!); assert.equal(pending.state, "state-abc");
  assert.equal(createHash("sha256").update(pending.verifier).digest("base64url"), body.codeChallenge);
  assert.ok(f.calls[0]!.init.headers!["idempotency-key"]);
});

test("R begin failure: ISSUER_UNAVAILABLE or no network is 'start_failed' (We could not start sign in), nothing is pending", async () => {
  const { createAuth } = load("./auth");
  const f = fakeApi({ startAuth: () => bad(503, "ISSUER_UNAVAILABLE") }); const sec = store();
  const r = await createAuth(deps(f.api, sec)).begin({ shared: false }); assert.deepEqual(r, { ok: false, reason: "start_failed" });
  assert.equal(sec.m.has("tribe.session.pending"), false);
  const g = fakeApi({ startAuth: () => { throw new TypeError("network"); } });
  assert.deepEqual(await createAuth(deps(g.api)).begin({ shared: false }), { ok: false, reason: "start_failed" });
});

test("L complete: the callback sends the stored verifier; a retry after a lost response reuses the same Idempotency-Key", async () => {
  const { createAuth } = load("./auth");
  let n = 0; const f = fakeApi({ authCallback: () => { n++; if (n === 1) throw new TypeError("lost"); return ok(200, { sessionToken: "tok-" + "b".repeat(40), accountId: "acc-1", generation: 1, created: true, expiresAt: "x", separateFromExisting: true }); } });
  const sec = store(); const a = createAuth(deps(f.api, sec)); await a.begin({ shared: false });
  const first = await a.complete({ code: "code-1", state: "state-abc" }); assert.deepEqual(first, { ok: false, reason: "failed", retry: true });
  const second = await a.complete({ code: "code-1", state: "state-abc" });
  assert.equal(second.ok, true); assert.equal(second.accountId, "acc-1"); assert.equal(second.separate, true);
  const keys = f.calls.filter((c) => c.op === "authCallback").map((c) => c.init.headers!["idempotency-key"]); assert.equal(keys.length, 2); assert.equal(keys[0], keys[1]);
  const pending = JSON.parse(f.calls.filter((c) => c.op === "authCallback")[0]!.init.body!); assert.ok(pending.codeVerifier.length >= 43);
  assert.equal(sec.m.has("tribe.session.pending"), false, "the attempt is spent"); assert.ok(sec.m.get("tribe.session.token")!.includes("acc-1"));
  assert.equal(a.token(), "tok-" + "b".repeat(40));
});

test("I complete refusals: an unknown or replayed state is 'expired' (This sign in took too long); a denial and a minor are their own reasons", async () => {
  const { createAuth } = load("./auth");
  const a = createAuth(deps(fakeApi().api)); assert.deepEqual(await a.complete({ code: "c", state: "never-started" }), { ok: false, reason: "expired" });
  const f = fakeApi({ authCallback: () => bad(400, "STATE_CONSUMED") }); const b = createAuth(deps(f.api)); await b.begin({ shared: false });
  assert.deepEqual(await b.complete({ code: "c", state: "state-abc" }), { ok: false, reason: "expired" });
  const c = createAuth(deps(fakeApi().api)); await c.begin({ shared: false }); assert.deepEqual(await c.complete({ error: "access_denied", state: "state-abc" }), { ok: false, reason: "denied" });
  const m = createAuth(deps(fakeApi({ authCallback: () => bad(403, "NOT_ELIGIBLE") }).api)); await m.begin({ shared: false });
  assert.deepEqual(await m.complete({ code: "c", state: "state-abc" }), { ok: false, reason: "not_eligible" });
});

test("W shared phone: the session lives in memory only, so reopening the app finds no account", async () => {
  const { createAuth } = load("./auth");
  const sec = store(); const a = createAuth(deps(fakeApi().api, sec)); await a.begin({ shared: true });
  const r = await a.complete({ code: "c", state: "state-abc" }); assert.equal(r.ok, true);
  assert.equal(sec.m.has("tribe.session.token"), false); assert.ok(a.token());
  const reopened = createAuth(deps(fakeApi().api, sec)); assert.equal(await reopened.restore(), null);
});

test("M expired: restore with a revoked session clears it; any authed call answering SESSION_EXPIRED fires onExpired once", async () => {
  const { createAuth } = load("./auth");
  const sec = store(); await sec.set("tribe.session.token", JSON.stringify({ token: "tok-" + "c".repeat(40), accountId: "acc-1" }));
  const gone = createAuth(deps(fakeApi({ getMe: () => bad(401, "SESSION_EXPIRED") }).api, sec)); assert.equal(await gone.restore(), null); assert.equal(sec.m.has("tribe.session.token"), false);
  const sec2 = store(); await sec2.set("tribe.session.token", JSON.stringify({ token: "tok-" + "d".repeat(40), accountId: "acc-2" }));
  const live = createAuth(deps(fakeApi().api, sec2)); assert.deepEqual(await live.restore(), { accountId: "acc-1", shared: false });
  let fired = 0; live.onExpired(() => { fired++; });
  const r = await live.call(async () => bad(401, "SESSION_EXPIRED")); assert.equal(r.ok, false); assert.equal(fired, 1); assert.equal(live.token(), null);
  assert.deepEqual(live.headers(), {}, "no bearer once expired");
});

test("M sign out all devices: revoke sends the bearer and an Idempotency-Key; sign-out ends the server session and forgets the token", async () => {
  const { createAuth } = load("./auth");
  const f = fakeApi(); const sec = store(); const a = createAuth(deps(f.api, sec)); await a.begin({ shared: false }); await a.complete({ code: "c", state: "state-abc" });
  assert.deepEqual(await a.revokeOthers(), { ok: true, revoked: 1 });
  const rv = f.calls.find((c) => c.op === "revokeSessions")!; assert.match(rv.init.headers!.authorization!, /^Bearer tok-/); assert.ok(rv.init.headers!["idempotency-key"]);
  await a.signOut(); assert.equal(a.token(), null); assert.equal(sec.m.has("tribe.session.token"), false); assert.ok(f.calls.some((c) => c.op === "endSession"));
});

test("S words: every hard moment maps to an i18n key that exists in en and hi", () => {
  const { MOMENT_KEYS } = load("./auth"); assert.ok(MOMENT_KEYS, "MOMENT_KEYS is exported");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const en = require("../i18n/en.json"), hi = require("../i18n/hi.json");
  const at = (o: Record<string, unknown>, k: string) => k.split(".").reduce<unknown>((x, p) => (x && typeof x === "object" ? (x as Record<string, unknown>)[p] : undefined), o);
  for (const k of Object.values(MOMENT_KEYS) as string[]) { assert.equal(typeof at(en, k), "string", `en ${k}`); assert.equal(typeof at(hi, k), "string", `hi ${k}`); }
  assert.equal(at(en, MOMENT_KEYS.expired), "This sign in took too long. Please start again.");
  assert.equal(at(en, MOMENT_KEYS.separate), "We did not join these accounts. Use Find my work to recover the old one.");
  assert.equal(at(en, MOMENT_KEYS.shared), "Using a shared phone? You will be signed out when you close the app.");
  assert.equal(at(en, MOMENT_KEYS.revoked), "Every other device is signed out. Your drafts and classes are safe.");
});
