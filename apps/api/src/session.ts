// P007 / A02: bearer sessions. A token is opaque (32 random-looking bytes, base64url) and only its SHA-256 reaches the
// database. The lookup runs before any actor exists (a definer function); a live session becomes the request's
// ActorContext (V-33 ends: the actor is the validated session's account, its epoch the session generation).
import { createHash } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import type { Pool } from "pg";
import { type ActorContext, resolveContext } from "./db";

export type Session = { sessionId: string; accountId: string; generation: number; shared: boolean; ctx: ActorContext };
export const tokenHash = (t: string) => createHash("sha256").update(t).digest();
const BEARER = /^Bearer ([A-Za-z0-9_-]{32,128})$/;

export async function lookup(pool: Pool, token: string): Promise<Session | null> {
  const r = await pool.query("select session_id, account_id, generation, shared from app.session_actor($1)", [tokenHash(token)]);
  const row = r.rows[0]; if (!row) return null;
  const generation = Number(row.generation);
  return { sessionId: row.session_id, accountId: row.account_id, generation, shared: row.shared, ctx: resolveContext({ actorId: row.account_id, sessionEpoch: generation }) };
}

/** Resolves `Authorization: Bearer …` once per request into res.locals.session (or res.locals.sessionRefused). */
export function sessions(pool: () => Pool) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const h = req.headers.authorization; if (!h) return next();
    const m = BEARER.exec(h); if (!m) { res.locals.sessionRefused = true; return next(); }
    lookup(pool(), m[1]!).then((s) => { if (s) res.locals.session = s; else res.locals.sessionRefused = true; next(); }, next);
  };
}
