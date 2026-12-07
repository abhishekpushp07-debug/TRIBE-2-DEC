// Express-level guards that run before any route (P002 J, M, N, O): correlation id + request log, drain on shutdown,
// security headers and CORS allowlist, per-IP and per-actor rate limit, and the 64 KB JSON body limit.
import { createHash, randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { json } from "express";
import type { Config } from "@tribe/policy";
import { log } from "./log";
import { sendProblem } from "./problem";
type Mw = (req: Request, res: Response, next: NextFunction) => void;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const state = { draining: false, inflight: 0 };
export const rateKeys = new Map<string, { n: number; reset: number }>();

export const correlation: Mw = (req, res, next) => {
  const incoming = String(req.headers["x-correlation-id"] ?? "");
  const id = UUID.test(incoming) ? incoming.toLowerCase() : randomUUID();
  res.locals.correlationId = id; res.setHeader("x-correlation-id", id);
  const t0 = process.hrtime.bigint(); state.inflight++;
  res.on("close", () => {
    state.inflight--;
    log("request", { correlationId: id, method: req.method, route: req.route?.path ?? req.path, status: res.statusCode, ms: Number(process.hrtime.bigint() - t0) / 1e6 });
  });
  next();
};
export const drain: Mw = (_req, res, next) => {
  if (!state.draining) return next();
  res.setHeader("connection", "close");
  sendProblem(res, "SHUTTING_DOWN", {}, { "retry-after": "5" });
};
export function headers(cfg: Config): Mw {
  const allow = new Set(cfg.CORS_ALLOWLIST.split(",").map((s) => s.trim()).filter(Boolean));
  return (req, res, next) => {
    res.setHeader("cache-control", "no-store");
    res.setHeader("x-content-type-options", "nosniff");
    res.setHeader("referrer-policy", "no-referrer");
    const origin = req.headers.origin;
    if (origin && allow.has(origin)) {
      res.setHeader("access-control-allow-origin", origin); res.setHeader("access-control-allow-credentials", "true"); res.vary("Origin");
    }
    if (req.method === "OPTIONS" && req.headers["access-control-request-method"]) {
      if (!origin || !allow.has(origin)) return sendProblem(res, "CORS_REFUSED");
      res.setHeader("access-control-allow-methods", "GET,POST,PUT,PATCH,DELETE");
      res.setHeader("access-control-allow-headers", "content-type,authorization,idempotency-key,x-correlation-id");
      res.setHeader("access-control-max-age", "600");
      return void res.status(204).end();
    }
    next();
  };
}
export function rateLimit(cfg: Config): Mw {
  const per = Number(cfg.RATE_LIMIT_PER_MIN), max = Number(cfg.RATE_LIMIT_MAX_KEYS);
  const hit = (key: string, now: number) => {
    let b = rateKeys.get(key);
    if (!b || b.reset <= now) { rateKeys.delete(key); b = { n: 0, reset: now + 60_000 }; rateKeys.set(key, b); }
    while (rateKeys.size > max) rateKeys.delete(rateKeys.keys().next().value as string); // bounded: the oldest goes
    b.n++; return b;
  };
  return (req, res, next) => {
    const now = Date.now();
    const keys = [`ip:${req.ip}`];
    const auth = req.headers.authorization;
    if (auth) keys.push(`actor:${createHash("sha256").update(auth).digest("hex").slice(0, 32)}`);
    for (const k of keys) {
      const b = hit(k, now);
      if (b.n > per) return sendProblem(res, "RATE_LIMITED", {}, { "retry-after": String(Math.max(1, Math.ceil((b.reset - now) / 1000))) });
    }
    next();
  };
}
const parser = json({ limit: "64kb" });
const hasBody = (req: Parameters<Mw>[0]) => Number(req.headers["content-length"] || 0) > 0 || req.headers["transfer-encoding"] !== undefined;
export const body: Mw = (req, res, next) => {
  if (hasBody(req) && !/^application\/(?:[\w.-]+\+)?json\s*(?:;|$)/i.test(String(req.headers["content-type"] || ""))) return sendProblem(res, "UNSUPPORTED_MEDIA_TYPE");
  parseJson(req, res, next);
};
const parseJson: Mw = (req, res, next) => parser(req, res, (err?: { type?: string }) => {
  if (!err) return next();
  if (err.type === "entity.too.large") return sendProblem(res, "BODY_TOO_LARGE", { limit_bytes: 65536 });
  return sendProblem(res, "BAD_JSON");
});
