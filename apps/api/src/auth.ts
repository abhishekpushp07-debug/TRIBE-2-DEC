// P007 / A02 Sign-up and account recovery (Engineering p058–p060, REQ-1601..1620). One issuer (OIDC, PKCE S256,
// one-time state and nonce); one account per (issuer, subject), never merged by email; opaque sessions bound to the
// account's generation; Sign out all devices through the D-144 epoch; Find my work recovery requests.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { Body, Controller, Get, Headers, Param, Post, Res } from "@nestjs/common";
import type { Response } from "express";
import type { PoolClient } from "pg";
import { loadConfig, systemClock, type ErrorCode } from "@tribe/policy";
import { AuthCallbackInput, AuthStartInput, DraftProbeInput, RecoveryInput, validate } from "@tribe/validators";
import { isIdempotencyKey } from "./inputs/api";
import { runCommand, type Outcome } from "./commands";
import { db, withActor } from "./db";
import { log } from "./log";
import { sendProblem } from "./problem";
import { type Session, lookup, tokenHash } from "./session";

const cfg = loadConfig("api");
const clock = systemClock;
// Fixed lifetimes in seconds. The database records the actual issue time.
const AUTH_TRANSACTION_SECONDS = 10 * 60;
const PERSONAL_SESSION_SECONDS = 30 * 24 * 60 * 60;
const SHARED_SESSION_SECONDS = 12 * 60 * 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const b64 = (b: Buffer) => b.toString("base64url");
const configured = () => Boolean(cfg.AUTH_SECRET && cfg.ISSUER_URL && cfg.ISSUER_PUBLIC_URL && cfg.ISSUER_ID && cfg.ISSUER_SIGNING_SECRET);
/** State, nonce and session tokens are derived, never stored: a retried request re-derives the same value (R3). */
const derive = (kind: string, ...parts: string[]) => b64(createHmac("sha256", cfg.AUTH_SECRET).update(`${kind}:${parts.join(":")}`).digest());
function clients(): Record<string, string[]> { try { return JSON.parse(cfg.AUTH_CLIENTS) as Record<string, string[]>; } catch { return {}; } }
const invalid = (res: Response, issues: { path: string; code: string }[]) => sendProblem(res, "VALIDATION_FAILED", { issues });

async function issuer(path: string, init?: RequestInit): Promise<globalThis.Response | null> {
  try { return await fetch(`${cfg.ISSUER_URL}${path}`, { ...init, signal: AbortSignal.timeout(2000) }); } catch { return null; }
}
type Claims = { iss: string; sub: string; aud: string; nonce: string; email?: string; age_verdict?: string; verdict_at?: number; exp: number };
/** HS256 for the issuer double (D-149). Signature, issuer, audience, expiry and nonce, in that order, before the subject. */
function verify(idToken: string, clientId: string, nonceHash: Buffer): Claims | null {
  const [h, p, s] = idToken.split("."); if (!h || !p || !s) return null;
  try {
    if ((JSON.parse(Buffer.from(h, "base64url").toString()) as { alg?: string }).alg !== "HS256") return null;
    const want = createHmac("sha256", cfg.ISSUER_SIGNING_SECRET).update(`${h}.${p}`).digest(); const got = Buffer.from(s, "base64url");
    if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
    const c = JSON.parse(Buffer.from(p, "base64url").toString()) as Claims;
    if (c.iss !== cfg.ISSUER_ID || c.aud !== clientId || typeof c.sub !== "string" || !c.sub || !(c.exp * 1000 > clock.now().getTime())) return null;
    if (typeof c.nonce !== "string" || !createHash("sha256").update(c.nonce).digest().equals(nonceHash)) return null;
    return c;
  } catch { return null; }
}
const sessionBody = (token: string, r: { account_id: string; generation: string | number; created: boolean; expires_at: Date }) =>
  ({ sessionToken: token, accountId: r.account_id, generation: Number(r.generation), created: r.created, expiresAt: new Date(r.expires_at).toISOString() });

@Controller("api/v1/auth")
export class AuthController {
  @Post("start") async start(@Headers("idempotency-key") key: string | undefined, @Body() b: unknown, @Res() res: Response): Promise<void> {
    if (!isIdempotencyKey(key)) return sendProblem(res, "IDEMPOTENCY_KEY_REQUIRED");
    const v = validate(AuthStartInput, b); if (!v.ok) return invalid(res, v.issues);
    const { clientId, returnRoute, codeChallenge, loginHint } = v.value;
    if (!(clients()[clientId] ?? []).includes(returnRoute)) return sendProblem(res, "CLIENT_NOT_REGISTERED");
    if (!configured() || !(await issuer("/health"))?.ok) return sendProblem(res, "ISSUER_UNAVAILABLE", {}, { "retry-after": "5" });  // before any row (JRN-1608)
    const state = derive("state", clientId, key), nonce = derive("nonce", clientId, key);
    const r = (await db().query("select id, reused, expires_at from app.auth_tx_open($1,$2,$3,$4,$5,$6,$7)",
      [clientId, returnRoute, tokenHash(state), tokenHash(nonce), codeChallenge, key, AUTH_TRANSACTION_SECONDS])).rows[0];
    const q = new URLSearchParams({ response_type: "code", scope: "openid email", client_id: clientId, redirect_uri: returnRoute, state, nonce, code_challenge: codeChallenge, code_challenge_method: "S256", ...(loginHint ? { login_hint: loginHint } : {}) });
    res.status(200).json({ transactionId: r.id, authorizeUrl: `${cfg.ISSUER_PUBLIC_URL}/authorize?${q}`, state, expiresAt: new Date(r.expires_at).toISOString() });
  }

  @Post("callback") async callback(@Headers("idempotency-key") key: string | undefined, @Body() b: unknown, @Res() res: Response): Promise<void> {
    if (!isIdempotencyKey(key)) return sendProblem(res, "IDEMPOTENCY_KEY_REQUIRED");
    const v = validate(AuthCallbackInput, b); if (!v.ok) return invalid(res, v.issues);
    if (!configured()) return sendProblem(res, "ISSUER_UNAVAILABLE", {}, { "retry-after": "5" });
    const { state, code, codeVerifier, shared = false } = v.value;
    const tx = (await db().query("select * from app.auth_tx_consume($1,$2)", [tokenHash(state), key])).rows[0];
    const token = tx.id ? derive("session", tx.id, key) : "";
    if (tx.outcome === "replay_same_key") {  // the first response was lost: return the same session, create nothing (R3)
      const s = await lookup(db(), token);
      if (!s) return sendProblem(res, "STATE_CONSUMED");
      const row = (await db().query("select expires_at from app.session_actor($1)", [tokenHash(token)])).rows[0];
      return void res.status(200).json({ ...sessionBody(token, { account_id: s.accountId, generation: s.generation, created: false, expires_at: row.expires_at }), separateFromExisting: false });
    }
    if (tx.outcome !== "consumed") { log("auth_refused", { correlationId: res.locals.correlationId, reason: tx.outcome }); return sendProblem(res, "STATE_CONSUMED"); }
    if (b64(createHash("sha256").update(codeVerifier).digest()) !== tx.code_challenge) return sendProblem(res, "TOKEN_INVALID");
    const t = await issuer("/token", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ grant_type: "authorization_code", code, code_verifier: codeVerifier, client_id: tx.client_id, redirect_uri: tx.return_route }) });
    if (!t) return sendProblem(res, "ISSUER_UNAVAILABLE", {}, { "retry-after": "5" });
    if (!t.ok) return sendProblem(res, "TOKEN_INVALID");
    const claims = verify(String(((await t.json()) as { id_token?: string }).id_token ?? ""), tx.client_id, tx.nonce_hash);
    if (!claims) { log("auth_refused", { correlationId: res.locals.correlationId, reason: "token_invalid" }); return sendProblem(res, "TOKEN_INVALID"); }
    const verdict = ["adult", "minor", "pending"].includes(String(claims.age_verdict)) ? String(claims.age_verdict) : "pending";
    const at = new Date(Number(claims.verdict_at ?? 0) * 1000);
    const ttl = shared ? SHARED_SESSION_SECONDS : PERSONAL_SESSION_SECONDS;
    const r = (await db().query("select * from app.sign_in($1,$2,$3,$4,$5,$6,$7,$8,$9)",
      [claims.iss, claims.sub, claims.email ?? null, tokenHash(token), shared, ttl, tx.id, verdict, at])).rows[0];
    if (r.outcome === "not_eligible") return sendProblem(res, "NOT_ELIGIBLE");
    if (!r.session_id) return sendProblem(res, "FORBIDDEN");
    log("signed_in", { correlationId: res.locals.correlationId, created: r.created, shared });
    // Only the call that created the account asks; it is a yes/no about the caller's own email (Product p060).
    const separate = r.created ? Boolean((await db().query("select app.email_seen_elsewhere($1) v", [r.account_id])).rows[0].v) : false;
    res.status(200).json({ ...sessionBody(token, r), separateFromExisting: separate });
  }
}

function need(res: Response): Session | null {
  const s = res.locals.session as Session | undefined; if (s) return s;
  sendProblem(res, res.locals.sessionRefused ? "SESSION_EXPIRED" : "NOT_AUTHENTICATED"); return null;
}
function answer(res: Response, out: Outcome, refusal?: { status: number; code: ErrorCode }): void {
  if ("unauthenticated" in out) return sendProblem(res, "SESSION_EXPIRED");
  if ("conflict" in out || "pending" in out) return sendProblem(res, "IDEMPOTENCY_CONFLICT");
  if (refusal && out.status === refusal.status) return sendProblem(res, refusal.code);
  res.status(out.status).json(out.body);
}
const isUnique = (e: unknown) => (e as { code?: string }).code === "23505";
async function guarded<T>(c: PoolClient, fn: () => Promise<T>): Promise<T | "duplicate"> {
  await c.query("savepoint s"); try { const r = await fn(); await c.query("release savepoint s"); return r; } catch (e) { if (!isUnique(e)) throw e; await c.query("rollback to savepoint s"); return "duplicate"; }
}
const recovery = (r: { id: string; state: string; requested_at: Date; expires_at: Date }) => ({ id: r.id, state: r.state, requestedAt: new Date(r.requested_at).toISOString(), expiresAt: new Date(r.expires_at).toISOString() });

@Controller("api/v1")
export class MeController {
  @Get("me") me(@Res() res: Response): void {
    const s = need(res); if (s) res.status(200).json({ accountId: s.accountId, generation: s.generation, shared: s.shared });
  }
  @Post("me/sessions/revoke") async revoke(@Headers("idempotency-key") key: string | undefined, @Res() res: Response): Promise<void> {
    const s = need(res); if (!s) return;
    if (!isIdempotencyKey(key)) return sendProblem(res, "IDEMPOTENCY_KEY_REQUIRED");
    try {
      const r = await withActor(db(), s.ctx, async (c) => (await c.query("select revoked, generation from app.revoke_other_sessions($1)", [s.sessionId])).rows[0]);
      res.status(200).json({ revoked: r.revoked, generation: Number(r.generation) });
    } catch (e) { if ((e as { code?: string }).code === "42501") return sendProblem(res, "SESSION_EXPIRED"); throw e; }
  }
  @Post("me/session/end") async end(@Headers("idempotency-key") key: string | undefined, @Res() res: Response): Promise<void> {
    const s = need(res); if (!s) return;
    if (!isIdempotencyKey(key)) return sendProblem(res, "IDEMPOTENCY_KEY_REQUIRED");
    await withActor(db(), s.ctx, (c) => c.query("select app.end_session($1)", [s.sessionId]));
    res.status(200).json({ ended: true });
  }
  @Post("recovery-requests") async openRecovery(@Headers("idempotency-key") key: string | undefined, @Body() b: unknown, @Res() res: Response): Promise<void> {
    const s = need(res); if (!s) return;
    if (!isIdempotencyKey(key)) return sendProblem(res, "IDEMPOTENCY_KEY_REQUIRED");
    const v = validate(RecoveryInput, b); if (!v.ok) return invalid(res, v.issues);
    const out = await runCommand(db(), s.ctx, "recovery.open", key, v.value, async (c) => {
      const r = await guarded(c, async () => (await c.query("insert into app.recovery_requests (account_id, email, note, state, reason_code) values ($1, $2, $3, 'proof_needed', 'PROOF_NEEDED') returning id, state, requested_at, expires_at",
        [s.accountId, v.value.email, v.value.note ?? null])).rows[0]);
      return r === "duplicate" ? { status: 409, ref: {} } : { status: 202, ref: recovery(r) };  // neutral: the same answer whatever the email matches
    }, (ref) => ref);
    answer(res, out, { status: 409, code: "REQUEST_OPEN" });
  }
  @Get("recovery-requests/:id") async getRecovery(@Param("id") id: string, @Res() res: Response): Promise<void> {
    const s = need(res); if (!s) return;
    if (!UUID.test(id)) return sendProblem(res, "NOT_FOUND");
    const r = await withActor(db(), s.ctx, async (c) => (await c.query("select id, state, requested_at, expires_at from app.recovery_requests where id = $1", [id])).rows[0]);
    if (!r) return sendProblem(res, "NOT_FOUND");
    res.status(200).json(recovery(r));
  }
  @Get("me/draft-probes") async drafts(@Res() res: Response): Promise<void> {
    const s = need(res); if (!s) return;
    const rows = await withActor(db(), s.ctx, async (c) => (await c.query("select id, title, created_at from app.draft_probes order by created_at desc limit 50")).rows);
    res.status(200).json({ items: rows.map((r) => ({ id: r.id, title: r.title, createdAt: new Date(r.created_at).toISOString() })) });
  }
  @Get("me/draft-probes/:id") async draft(@Param("id") id: string, @Res() res: Response): Promise<void> {
    const s = need(res); if (!s) return;
    if (!UUID.test(id)) return sendProblem(res, "NOT_FOUND");
    const r = await withActor(db(), s.ctx, async (c) => (await c.query("select id, title, created_at from app.draft_probes where id = $1", [id])).rows[0]);
    if (!r) return sendProblem(res, "NOT_FOUND");
    res.status(200).json({ id: r.id, title: r.title, createdAt: new Date(r.created_at).toISOString() });
  }
  @Post("me/draft-probes") async makeDraft(@Headers("idempotency-key") key: string | undefined, @Body() b: unknown, @Res() res: Response): Promise<void> {
    const s = need(res); if (!s) return;
    if (!isIdempotencyKey(key)) return sendProblem(res, "IDEMPOTENCY_KEY_REQUIRED");
    const v = validate(DraftProbeInput, b); if (!v.ok) return invalid(res, v.issues);
    const out = await runCommand(db(), s.ctx, "draft_probe.create", key, v.value, async (c) => {
      const r = (await c.query("insert into app.draft_probes (account_id, title) values ($1, $2) returning id, title, created_at", [s.accountId, v.value.title])).rows[0];
      return { status: 201, ref: { id: r.id, title: r.title, createdAt: new Date(r.created_at).toISOString() } };
    }, (ref) => ref);
    answer(res, out);
  }
}
