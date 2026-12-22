// Express-level guards that run before any route (P002 J, M, N, O): correlation id + request log, drain on shutdown,
// security headers and CORS allowlist, address and account limits, and the 64 KB JSON body limit.
import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { json } from "express";
import { systemClock, whole, WindowLimiter, type Config } from "@tribe/policy";
import { log } from "./log";
import { sendProblem } from "./problem";
import { isOpaque, type Session } from "./session";
type Mw = (req: Request, res: Response, next: NextFunction) => void;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const state = { draining: false, inflight: 0 };

// One line per request is about 2.5 TB a day at full load. Every error and every slow request is logged, and one in
// `sample` of the rest. A refused flood counts with the rest, or it would fill the log: a 429, and what one address is refused
// without a session past REFUSED_LINES a minute. Not every such call has a budget: a refresh without a bearer has none.
const SLOW_MS = 1_000;
const REFUSED_LINES = 60;
let fast = 0;
const isError = (req: Request, res: Response, lines?: WindowLimiter): boolean => res.statusCode >= 500 ||
  (res.statusCode >= 400 && res.statusCode !== 429 && (res.locals.session !== undefined || !lines?.hit(network(req.ip ?? ""))));

export const correlation = (sample = 1, lines?: WindowLimiter): Mw => (req, res, next) => {
  const incoming = String(req.headers["x-correlation-id"] ?? "");
  const id = UUID.test(incoming) ? incoming.toLowerCase() : randomUUID();
  res.locals.correlationId = id; res.setHeader("x-correlation-id", id);
  const t0 = process.hrtime.bigint();
  // Only admitted work belongs to the grace wait. A late 503 can still be open.
  const admitted = !state.draining;
  if (admitted) state.inflight++;
  res.once("close", () => {
    if (admitted) state.inflight--;
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    if (isError(req, res, lines) || ms > SLOW_MS || fast++ % sample === 0) log("request", { correlationId: id, method: req.method, route: req.route?.path ?? "[unmatched]", status: res.statusCode, ms });
  });
  next();
};
function responseHeaders(res: Response): void {
  res.setHeader("cache-control", "no-store");
  res.setHeader("x-content-type-options", "nosniff");
  res.setHeader("referrer-policy", "no-referrer");
}
export const drain: Mw = (_req, res, next) => {
  if (!state.draining) return next();
  responseHeaders(res);
  res.setHeader("connection", "close");
  sendProblem(res, "SHUTTING_DOWN", {}, { "retry-after": "5" });
};
// R4. The reserved identity is never accepted by the public listener.
export const refuseReservedIdentity: Mw = (req, res, next) => {
  if (!Object.hasOwn(req.headers, "x-probe-actor")) return next();
  responseHeaders(res);
  sendProblem(res, "VALIDATION_FAILED");
};
// Compare serialized web origins, never patterns, paths or opaque origins.
function isWebOrigin(value: string): boolean {
  const url = URL.parse(value);
  return url?.origin === value && (url.protocol === "https:" || url.protocol === "http:") && !value.includes("*");
}
/** Public answers are the same for everyone and kept at the edge, so they never look at identity (plan 07, VD-104).
 * Routes match in any letter case, so this does too. */
export const isPublic = (req: Request): boolean => req.path.toLowerCase().startsWith("/api/v1/public/");
export function headers(cfg: Config): Mw {
  const allow = new Set(cfg.CORS_ALLOWLIST.split(",").map((s) => s.trim()).filter(isWebOrigin));
  return (req, res, next) => {
    responseHeaders(res);
    // VD-104.04: a public answer is the same for every reader, so any web page may read it and the edge keeps one copy.
    const open = isPublic(req);
    if (open) res.setHeader("access-control-allow-origin", "*");
    else if (allow.size) res.vary("Origin");
    const origin = req.headers.origin;
    const granted = !open && origin && allow.has(origin);
    if (granted) {
      res.setHeader("access-control-allow-origin", origin); res.setHeader("access-control-allow-credentials", "true");
    }
    if (req.method === "OPTIONS" && req.headers["access-control-request-method"]) {
      if (!granted) return sendProblem(res, "CORS_REFUSED");
      res.setHeader("access-control-allow-methods", "GET,POST,PUT,PATCH,DELETE");
      res.setHeader("access-control-allow-headers", "content-type,authorization,idempotency-key,if-match,x-app-version,x-correlation-id,x-viewer-ticket");
      res.setHeader("access-control-max-age", "600");
      return void res.status(204).end();
    }
    next();
  };
}
// The routes where no account is known yet, or where one call opens a costly thing: sign-in, codes, recovery, upload start.
// A refresh is a bearer's call and counts as one.
const BY_ADDRESS = /^\/api\/v1\/(?:auth\/(?!refresh\/?$).+|recovery-requests\/?|dramas\/[^/]+\/uploads\/?)$/i;

/** A home or a phone holds a whole /64 of IPv6 addresses, so those count as one. */
export function network(ip: string): string {
  const v4 = /^::ffff:([\d.]+)$/i.exec(ip)?.[1];
  if (v4 || !ip.includes(":")) return v4 ?? ip;
  const [head = "", tail] = ip.split("::");
  const left = head.split(":").filter(Boolean), right = (tail ?? "").split(":").filter(Boolean);
  const gap = Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0");
  return [...left, ...gap, ...right].slice(0, 4).map((part) => Number.parseInt(part, 16)).join(":");
}

// A whole mobile network can stand behind one address, so sign-in is not refused at this many an hour: somebody is told, once.
const ALARM_PER_HOUR = 3_000;
/** One budget per account and two per address, for this process: `bearer` counts the opaque ones that open nothing. */
export function requestLimits(cfg: Config, clock = systemClock) {
  const keys = whole(cfg, "RATE_LIMIT_MAX_KEYS");
  const perMinute = (limit: number) => new WindowLimiter(limit, 60_000, keys, clock);
  const perHour = (limit: number) => new WindowLimiter(limit, 3_600_000, keys, clock);
  return { account: perMinute(whole(cfg, "RATE_LIMIT_PER_MIN")), address: perMinute(whole(cfg, "RATE_LIMIT_IP_PER_MIN")),
    bearer: perMinute(whole(cfg, "RATE_LIMIT_IP_PER_MIN")), lines: perMinute(REFUSED_LINES),
    busy: perHour(ALARM_PER_HOUR), told: perHour(1) };
}
type Limits = ReturnType<typeof requestLimits>;
const limited = (res: Response, next: NextFunction, wait: number): void =>
  wait ? sendProblem(res, "RATE_LIMITED", {}, { "retry-after": String(wait) }) : next();
/**
 * Runs before identity. Many people share one mobile address, so an address is counted only on the routes above and for a
 * bearer that costs a database lookup: a flood of random tokens ends here. Everything else is the edge's to stop. The two
 * counts are apart, so junk at the sign-in doors does not end the neighbours' refreshes.
 */
export const addressLimit = ({ address, bearer, busy, told }: Pick<Limits, "address" | "bearer" | "busy" | "told">): Mw => (req, res, next) => {
  const guarded = BY_ADDRESS.test(req.path);
  if (isPublic(req) || !(guarded || isOpaque(req))) return next();
  const from = network(req.ip ?? "");
  const wait = isOpaque(req) ? bearer.hit(from) : 0;
  // No address in the log: the edge's own log has it, at the time of this line.
  if (guarded && busy.hit(from) && !told.hit(from)) log("address_alarm", { perHour: ALARM_PER_HOUR });
  limited(res, next, wait || (guarded ? address.hit(from) : 0));
};
/** Runs after identity (V-33): every token of one account shares one budget, whatever address it comes from. */
export const accountLimit = ({ account, bearer }: Pick<Limits, "account" | "bearer">): Mw => (req, res, next) => {
  const session = res.locals.session as Session | undefined;
  if (session && isOpaque(req)) bearer.giveBack(network(req.ip ?? ""));  // it opened a session, so it was no guess
  limited(res, next, session ? account.hit(session.accountId) : 0);
};
// One media list for both admission and parsing, including structured JSON (P002 O).
const jsonTypes = ["application/json", "application/*+json"];
const parserOf = (limit: number) => json({
  type: jsonTypes,
  limit,
  // P004 O needs the original bytes for the provider. Never log them.
  verify: (req, _res, buf) => {
    (req as unknown as { rawBody: Buffer }).rawBody = Buffer.from(buf);
  },
});
const parser = parserOf(65_536);
// VD-603.01: the texts of a hundred episodes in one save. Only a signed-in caller may send that much.
const SAVES = /^\/api\/v1\/dramas\/[^/]+\/episodes\/save\/?$/i, savesParser = parserOf(524_288);
const parserFor = (req: Request, res: Response) => (res.locals.session && SAVES.test(req.path) ? savesParser : parser);
const hasBody = (req: Request) =>
  Number(req.headers["content-length"] || 0) > 0 || req.headers["transfer-encoding"] !== undefined;
export const body: Mw = (req, res, next) => {
  if (hasBody(req) && !req.is(jsonTypes)) return sendProblem(res, "UNSUPPORTED_MEDIA_TYPE");
  parseJson(req, res, next);
};
const parseJson: Mw = (req, res, next) => parserFor(req, res)(req, res, (err?: { type?: string; limit?: number }) => {
  if (!err) return next();
  if (err.type === "entity.too.large") return sendProblem(res, "BODY_TOO_LARGE", { limit_bytes: err.limit });
  return sendProblem(res, "BAD_JSON");
});
