// P007 / A02, D-241: who is calling. A phone holds two bearers. The opaque session (20 random bytes and
// 12 that only this server can make of them, base64url; only its SHA-256 reaches the database) lives 180 days from its last use and is the refresh credential. The signed access token lives ten minutes and
// is checked in memory. Either one becomes the request's ActorContext here, and nowhere else.
import { createHash } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import type { Pool, PoolClient } from "pg";
import { systemClock } from "@tribe/policy";
import { type EndedSessions, readAccess } from "./access/api";
import { type ActorContext, db, resolveContext, withActor } from "./db";
import { Refused, sendProblem } from "./problem";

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

/** The session, or what its phone is told: `ended` is why somebody ended it, undefined for one that is unknown or too old. */
type Found = Session | { ended: string | undefined };
export async function lookup(pool: Pool, token: string): Promise<Found> {
  const r = await pool.query("select session_id, account_id, generation, shared, expires_at, ended from app.session_actor($1)", [tokenHash(token)]);
  const row = r.rows[0]; if (!row?.session_id) return { ended: row?.ended ?? undefined };
  const generation = Number(row.generation);
  return { sessionId: row.session_id, accountId: row.account_id, generation, shared: row.shared, endsAt: row.expires_at,
    ctx: resolveContext({ actorId: row.account_id, sessionEpoch: generation }) };
}

/**
 * Resolves `Authorization: Bearer …` once per request into res.locals.session (or res.locals.sessionRefused, the reason).
 * `made`: is this opaque one worth a question to the database? (identity/api.ts sessionCheck)
 */
export function sessions(pool: () => Pool, keys: readonly string[], list: Pick<EndedSessions, "reason">, made: (token: string) => boolean = () => true) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const h = req.headers.authorization; if (!h) return next();
    const settle = (s: Found): void => { if ("sessionId" in s) res.locals.session = s; else res.locals.sessionRefused = { reason: s.ended }; next(); };
    const opaque = OPAQUE.exec(h)?.[1];
    if (opaque) return made(opaque) ? void lookup(pool(), opaque).then(settle, next) : settle({ ended: undefined });
    const signed = SIGNED.exec(h)?.[1];
    const who = signed ? readAccess(keys, signed, systemClock.now()) : null;
    const ended = who ? list.reason(who.sessionId) : undefined;
    settle(who && !ended ? { ...who, ctx: resolveContext({ actorId: who.accountId, sessionEpoch: who.generation }) } : { ended });
  };
}

type Identify = ReturnType<typeof sessions>;
const door: { identify?: Identify } = {};
/** Called once at boot. */
export const openIdentity = (identify: Identify): Identify => (door.identify = identify);
/** Who sends something on a public path, where main.ts looks nobody up. An ended session counts as signed out here. */
export async function senderOf(req: Request, res: Response): Promise<Session | null> {
  await new Promise<void>((known, failed) => {
    if (!door.identify) return known();
    door.identify(req, res, (error?: unknown) => (error instanceof Error ? failed(error) : known()));
  });
  return (res.locals.session as Session | undefined) ?? null;
}

/** The caller's session, or null after the refusal has been sent. An ended phone passes for five seconds at most. */
export function signedIn(res: Response): Session | null {
  const session = res.locals.session as Session | undefined;
  if (session) return session;
  const refused = res.locals.sessionRefused as { reason?: string } | undefined;
  sendProblem(res, refused ? "SESSION_EXPIRED" : "NOT_AUTHENTICATED", { ...refused });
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

// What a creator sends changes what others see. A pass belongs to a viewer, and of those there are too many for one more read.
const CREATORS = /^\/api\/v1\/(?:creator|dramas|uploads|me\/channel)(?:\/|$)/i;
const PASS = /^\/api\/v1\/dramas\/[^/]+\/pass(?:\/|$)/i;
/** strict() for every command of a creator, those of later routes too, before its body is read. */
export async function creatorsAreLive(req: Request, res: Response, next: NextFunction): Promise<void> {
  const reads = req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS";
  if (reads || !CREATORS.test(req.path) || PASS.test(req.path) || (await strict(res))) next();
}

const HOLD_MS = 86_400_000;
/**
 * Ruling 21: whoever holds the SIM can set a new PIN, so for 24 hours after it the account keeps its number, its seller details
 * and its life. Call it first in the effect of such a command, on the caller's own transaction.
 */
export async function refuseAfterReset(c: PoolClient): Promise<void> {
  const at = (await c.query("select pin_reset_at from app.accounts where id = (select app.me())")).rows[0]?.pin_reset_at as Date | null | undefined;
  const opens = at ? at.getTime() + HOLD_MS : 0;
  if (opens > systemClock.now().getTime()) throw new Refused("HELD_AFTER_RESET", { opensAt: new Date(opens).toISOString() });
}
