// P007 / A02 Sign-up and account recovery (Engineering p058–p060, REQ-1601..1620). One issuer (OIDC, PKCE S256,
// one-time state and nonce); one account per (issuer, subject), never merged by email; opaque sessions bound to the
// account's generation; Sign out all devices through the D-144 epoch; Find my work recovery requests.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { Body, Controller, Get, Headers, Param, Post, Res } from "@nestjs/common";
import type { Response } from "express";
import type { PoolClient } from "pg";
import { isLoopback, loadConfig, systemClock } from "@tribe/policy";
import { AuthCallbackInput, AuthStartInput, DraftProbeInput, RecoveryInput, validate } from "@tribe/validators";
import { type Access, type Issued, accessKeys, issueAccess } from "./access/api";
import { isIdempotencyKey } from "./inputs/api";
import { answer, command } from "./commands";
import { db, withActor } from "./db";
import { log } from "./log";
import { sendProblem } from "./problem";
import { lookup, signedIn, strict, tokenHash } from "./session";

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
const access = (who: Access, sessionEnds: Date): Issued =>
  issueAccess(accessKeys(cfg.ACCESS_TOKEN_KEYS, isLoopback(cfg.HOST)), who, { now: clock.now(), sessionEnds });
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
const sessionBody = (token: string, r: { session_id: string; account_id: string; generation: string | number; created: boolean; shared: boolean; expires_at: Date }) =>
  ({ sessionToken: token, accountId: r.account_id, generation: Number(r.generation), created: r.created, expiresAt: r.expires_at.toISOString(),
    ...access({ accountId: r.account_id, sessionId: r.session_id, generation: Number(r.generation), shared: r.shared }, r.expires_at) });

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
      if (!s?.endsAt) return sendProblem(res, "STATE_CONSUMED");
      return void res.status(200).json({ ...sessionBody(token, { session_id: s.sessionId, account_id: s.accountId, generation: s.generation, created: false, shared: s.shared, expires_at: s.endsAt }), separateFromExisting: false });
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
    res.status(200).json({ ...sessionBody(token, { ...r, shared }), separateFromExisting: separate });
  }

  /** The bearer is the 30 day session itself. An access token has no `endsAt`, so it can never renew itself. */
  @Post("refresh") refresh(@Res() res: Response): void {
    const s = signedIn(res); if (!s) return;
    if (!s.endsAt) return sendProblem(res, "NOT_AUTHENTICATED");
    res.status(200).json(access(s, s.endsAt));
  }
}

/** The actor's own row under row security, or null. */
async function recovery(c: PoolClient, id: string | undefined) {
  const r = (await c.query("select id, state, requested_at, expires_at from app.recovery_requests where id = $1", [id])).rows[0];
  return r ? { id: r.id, state: r.state, requestedAt: r.requested_at.toISOString(), expiresAt: r.expires_at.toISOString() } : null;
}
async function draft(c: PoolClient, id: string | undefined) {
  const r = (await c.query("select id, title, created_at from app.draft_probes where id = $1", [id])).rows[0];
  return r ? { id: r.id, title: r.title, createdAt: r.created_at.toISOString() } : null;
}

@Controller("api/v1")
export class MeController {
  @Get("me") me(@Res() res: Response): void {
    const s = signedIn(res); if (s) res.status(200).json({ accountId: s.accountId, generation: s.generation, shared: s.shared });
  }
  @Post("me/sessions/revoke") async revoke(@Headers("idempotency-key") key: string | undefined, @Res() res: Response): Promise<void> {
    const s = await strict(res); if (!s?.endsAt) return;
    if (!isIdempotencyKey(key)) return sendProblem(res, "IDEMPOTENCY_KEY_REQUIRED");
    try {
      const r = await withActor(db(), s.ctx, async (c) => (await c.query("select revoked, generation from app.revoke_other_sessions($1)", [s.sessionId])).rows[0]);
      const generation = Number(r.generation);  // the epoch moved, so the caller's old access token no longer opens its rows
      res.status(200).json({ revoked: r.revoked, generation, ...access({ ...s, generation }, s.endsAt) });
    } catch (e) { if ((e as { code?: string }).code === "42501") return sendProblem(res, "SESSION_EXPIRED"); throw e; }
  }
  @Post("me/session/end") async end(@Headers("idempotency-key") key: string | undefined, @Res() res: Response): Promise<void> {
    const s = await strict(res); if (!s) return;
    if (!isIdempotencyKey(key)) return sendProblem(res, "IDEMPOTENCY_KEY_REQUIRED");
    await withActor(db(), s.ctx, (c) => c.query("select app.end_session($1)", [s.sessionId]));
    res.status(200).json({ ended: true });
  }
  @Post("recovery-requests") async openRecovery(@Headers("idempotency-key") key: string | undefined, @Body() b: unknown, @Res() res: Response): Promise<void> {
    const s = signedIn(res); if (!s) return;
    if (!isIdempotencyKey(key)) return sendProblem(res, "IDEMPOTENCY_KEY_REQUIRED");
    const v = validate(RecoveryInput, b); if (!v.ok) return invalid(res, v.issues);
    const out = await command(s.ctx, { operation: "recovery.open", key, body: v.value }, {
      effect: async (c) => {  // neutral: the same answer whatever the email matches
        const r = (await c.query("insert into app.recovery_requests (account_id, email, note, state, reason_code) values ($1, $2, $3, 'proof_needed', 'PROOF_NEEDED') returning id",
          [s.accountId, v.value.email, v.value.note ?? null])).rows[0];
        return { status: 202, ref: { id: r.id } };
      },
      render: (c, ref) => recovery(c, ref.id),
    }).catch((e: { constraint?: string }) => { if (e.constraint === "recovery_requests_one_open") return null; throw e; });
    if (out) answer(res, out); else sendProblem(res, "REQUEST_OPEN");
  }
  @Get("recovery-requests/:id") async getRecovery(@Param("id") id: string, @Res() res: Response): Promise<void> {
    const s = signedIn(res); if (!s) return;
    if (!UUID.test(id)) return sendProblem(res, "NOT_FOUND");
    const r = await withActor(db(), s.ctx, (c) => recovery(c, id));
    if (!r) return sendProblem(res, "NOT_FOUND");
    res.status(200).json(r);
  }
  @Get("me/draft-probes") async drafts(@Res() res: Response): Promise<void> {
    const s = signedIn(res); if (!s) return;
    const rows = await withActor(db(), s.ctx, async (c) => (await c.query("select id, title, created_at from app.draft_probes order by created_at desc limit 50")).rows);
    res.status(200).json({ items: rows.map((r) => ({ id: r.id, title: r.title, createdAt: r.created_at.toISOString() })) });
  }
  @Get("me/draft-probes/:id") async draft(@Param("id") id: string, @Res() res: Response): Promise<void> {
    const s = signedIn(res); if (!s) return;
    if (!UUID.test(id)) return sendProblem(res, "NOT_FOUND");
    const r = await withActor(db(), s.ctx, (c) => draft(c, id));
    if (!r) return sendProblem(res, "NOT_FOUND");
    res.status(200).json(r);
  }
  @Post("me/draft-probes") async makeDraft(@Headers("idempotency-key") key: string | undefined, @Body() b: unknown, @Res() res: Response): Promise<void> {
    const s = signedIn(res); if (!s) return;
    if (!isIdempotencyKey(key)) return sendProblem(res, "IDEMPOTENCY_KEY_REQUIRED");
    const v = validate(DraftProbeInput, b); if (!v.ok) return invalid(res, v.issues);
    const out = await command(s.ctx, { operation: "draft_probe.create", key, body: v.value }, {
      effect: async (c) => ({ status: 201, ref: { id: (await c.query("insert into app.draft_probes (account_id, title) values ($1, $2) returning id", [s.accountId, v.value.title])).rows[0].id } }),
      render: (c, ref) => draft(c, ref.id),
    });
    answer(res, out);
  }
}
