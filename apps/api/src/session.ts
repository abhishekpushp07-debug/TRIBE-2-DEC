// P007 / A02, D-241: who is calling. A phone holds two bearers. The opaque session (32 random bytes, base64url; only its
// SHA-256 reaches the database) lives 30 days and is the refresh credential. The signed access token lives ten minutes and
// is checked in memory. Either one becomes the request's ActorContext here, and nowhere else.
import { createHash } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import type { Pool } from "pg";
import { systemClock } from "@tribe/policy";
import { readAccess } from "./access/api";
import { type ActorContext, db, resolveContext, withActor } from "./db";
import { sendProblem } from "./problem";

export type Session = {
  sessionId: string; accountId: string; generation: number; shared: boolean; ctx: ActorContext;
  /** The end of the session, when this request has read its row; an access token alone does not know it. */
  endsAt?: Date;
};
export const tokenHash = (t: string) => createHash("sha256").update(t).digest();
const OPAQUE = /^Bearer ([A-Za-z0-9_-]{32,128})$/;
const SIGNED = /^Bearer ([A-Za-z0-9_-]{1,60}(?:\.[A-Za-z0-9_-]{1,60}){5})$/;
/** Only this bearer costs a database lookup, so http.ts counts its address first. */
export const isOpaque = (req: Request): boolean => OPAQUE.test(req.headers.authorization ?? "");

export async function lookup(pool: Pool, token: string): Promise<Session | null> {
  const r = await pool.query("select session_id, account_id, generation, shared, expires_at from app.session_actor($1)", [tokenHash(token)]);
  const row = r.rows[0]; if (!row) return null;
  const generation = Number(row.generation);
  return { sessionId: row.session_id, accountId: row.account_id, generation, shared: row.shared, endsAt: row.expires_at,
    ctx: resolveContext({ actorId: row.account_id, sessionEpoch: generation }) };
}

/** Resolves `Authorization: Bearer …` once per request into res.locals.session (or res.locals.sessionRefused). */
export function sessions(pool: () => Pool, keys: readonly string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const h = req.headers.authorization; if (!h) return next();
    const settle = (s: Session | null): void => { if (s) res.locals.session = s; else res.locals.sessionRefused = true; next(); };
    const opaque = OPAQUE.exec(h)?.[1];
    if (opaque) return void lookup(pool(), opaque).then(settle, next);
    const signed = SIGNED.exec(h)?.[1];
    const who = signed ? readAccess(keys, signed, systemClock.now()) : null;
    settle(who && { ...who, ctx: resolveContext({ actorId: who.accountId, sessionEpoch: who.generation }) });
  };
}

/** The caller's session, or null after the refusal has been sent. An access token of an ended session passes until it expires. */
export function signedIn(res: Response): Session | null {
  const session = res.locals.session as Session | undefined;
  if (session) return session;
  sendProblem(res, res.locals.sessionRefused === true ? "SESSION_EXPIRED" : "NOT_AUTHENTICATED");
  return null;
}

/**
 * signedIn() for commands that matter: release, delete, grants, session and PIN changes, finish upload. The session row is
 * read once, so an ended phone is refused at once. Row security shows it only to its own account at the current epoch.
 */
export async function strict(res: Response): Promise<Session | null> {
  const session = signedIn(res);
  if (!session || session.endsAt) return session;
  const row = await withActor(db(), session.ctx, async (c) =>
    (await c.query("select expires_at from app.sessions where id = $1 and revoked_at is null and expires_at > now()", [session.sessionId])).rows[0]);
  if (!row) { sendProblem(res, "SESSION_EXPIRED"); return null; }
  session.endsAt = row.expires_at;
  return session;
}
