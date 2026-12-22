// Express-level guards that run before any route (P002 J, M, N, O): correlation id + request log, drain on shutdown,
// security headers and CORS allowlist, per-IP and per-actor rate limit, and the 64 KB JSON body limit.
import { createHash, randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { json } from "express";
import { SlidingLimiter, systemClock, type Config } from "@tribe/policy";
import { log } from "./log";
import { sendProblem } from "./problem";
type Mw = (req: Request, res: Response, next: NextFunction) => void;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const state = { draining: false, inflight: 0 };

export const correlation: Mw = (req, res, next) => {
  const incoming = String(req.headers["x-correlation-id"] ?? "");
  const id = UUID.test(incoming) ? incoming.toLowerCase() : randomUUID();
  res.locals.correlationId = id; res.setHeader("x-correlation-id", id);
  const t0 = process.hrtime.bigint();
  // Only admitted work belongs to the grace wait. A late 503 can still be open.
  const admitted = !state.draining;
  if (admitted) state.inflight++;
  res.once("close", () => {
    if (admitted) state.inflight--;
    log("request", { correlationId: id, method: req.method, route: req.route?.path ?? "[unmatched]", status: res.statusCode, ms: Number(process.hrtime.bigint() - t0) / 1e6 });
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
/** Public answers are the same for everyone (plan 07, VD-104). Routes match in any letter case, so this does too. */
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
      res.setHeader("access-control-allow-headers", "content-type,authorization,idempotency-key,if-match,x-correlation-id");
      res.setHeader("access-control-max-age", "600");
      return void res.status(204).end();
    }
    next();
  };
}
// D-143 (REQ-1320): exact sliding windows, 300/min per actor and a 1200/min ceiling per IP (P004).
export function requestLimits({ account = 300, address = 1_200, maxKeys = 10_000, clock = systemClock } = {}) {
  return {
    actor: new SlidingLimiter(account, 60_000, maxKeys, clock),
    ip: new SlidingLimiter(address, 60_000, maxKeys, clock),
  };
}
export function rateLimit({ actor, ip } = requestLimits()): Mw {
  return (req, res, next) => {
    if (req.path === "/api/health") return next();  // Readiness checks do not consume a request budget.
    // P007 (REQ-1620, V-33): the actor is the validated session's account, so every token of one account shares a budget.
    const s = res.locals.session as { accountId: string } | undefined;
    const who = s ? `account:${s.accountId}` : null;
    const ik = `ip:${req.ip}`, ak = who ? `actor:${createHash("sha256").update(String(who)).digest("hex").slice(0, 32)}` : null;
    // Check both first, then record both: a request refused by one limit uses no slot of the other.
    const wait = ip.peek(ik) || (ak ? actor.peek(ak) : 0);
    if (wait) return sendProblem(res, "RATE_LIMITED", {}, { "retry-after": String(wait) });
    ip.hit(ik); if (ak) actor.hit(ak);
    next();
  };
}
// One media list for both admission and parsing, including structured JSON (P002 O).
const jsonTypes = ["application/json", "application/*+json"];
const parser = json({
  type: jsonTypes,
  limit: "64kb",
  // P004 O needs the original bytes for the provider. Never log them.
  verify: (req, _res, buf) => {
    (req as unknown as { rawBody: Buffer }).rawBody = Buffer.from(buf);
  },
});
const hasBody = (req: Request) =>
  Number(req.headers["content-length"] || 0) > 0 || req.headers["transfer-encoding"] !== undefined;
export const body: Mw = (req, res, next) => {
  if (hasBody(req) && !req.is(jsonTypes)) return sendProblem(res, "UNSUPPORTED_MEDIA_TYPE");
  parseJson(req, res, next);
};
const parseJson: Mw = (req, res, next) => parser(req, res, (err?: { type?: string }) => {
  if (!err) return next();
  if (err.type === "entity.too.large") return sendProblem(res, "BODY_TOO_LARGE", { limit_bytes: 65536 });
  return sendProblem(res, "BAD_JSON");
});
