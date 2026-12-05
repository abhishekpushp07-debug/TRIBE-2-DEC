// Auth API client (mirrors mobile/src/features/auth/api.ts, web branch). The session lives only in the server's
// HTTP-only cookies: `x-tribe-transport: cookie` asks for them, `credentials: "include"` sends them, and the
// session-bound CSRF token goes in `X-CSRF-Token` on state-changing requests. Tokens and codes are never logged.
import { APP_VERSION } from "../../generated/flags.js";
import { noteResponse } from "./client-build";
import { newIdempotencyKey, withRetry } from "./retry";

const BASE = process.env.REACT_APP_BACKEND_URL;

/** Returns { ok: true, data } or { ok: false, problem: { status (0 = network), title, busy, ...RFC 9457 extras } }.
 * A replayed answer (`Idempotent-Replayed: true`) carries the stored status and body, so a replayed success is a success.
 * T17 (as mobile api.ts): a path starting with /api/ is used as is, else it is an auth route. `opts.raw` sends bytes
 * ({ body, contentType, headers }) or reads them ({ bytes: true } -> data is a Blob, kept in memory only). */
export async function call(path, opts = {}) {
  const method = opts.method ?? "GET";
  const headers = { "x-tribe-app-version": APP_VERSION, "x-tribe-platform": "web", "x-tribe-transport": "cookie" }; // T12 REQ-1
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.raw?.contentType) headers["content-type"] = opts.raw.contentType;
  Object.assign(headers, opts.raw?.headers ?? {}); // grants travel in headers, never in the URL (D-57)
  if (opts.csrf) headers["x-csrf-token"] = opts.csrf;
  // T11 REQ-17: one key per user action, the same on every retry below (the server ignores it on code requests)
  if (method !== "GET") headers["idempotency-key"] = opts.idempotencyKey ?? newIdempotencyKey();
  const send = async () => {
    try {
      const res = await fetch(`${BASE}${path.startsWith("/api/") ? path : `/api/v1/auth${path}`}`, {
        method,
        headers,
        body: opts.raw?.body ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
        credentials: "include",
        cache: "no-store",
      });
      const data = opts.raw?.bytes && res.ok ? await res.blob() : await res.json().catch(() => ({}));
      const ra = Number(res.headers.get("retry-after"));
      const code = typeof data?.code === "string" ? data.code : undefined;
      noteResponse(res.status, code, res.headers.has("deprecation")); // T12 REQ-14/16: 426 screen, deprecation notice
      return { status: res.status, ok: res.ok, data, code, retryAfter: Number.isFinite(ra) && ra > 0 ? ra : null };
    } catch {
      return { status: 0, ok: false, data: {}, code: undefined, retryAfter: null };
    }
  };
  // T11 REQ-18: a shed (429/503) or an in-flight duplicate waits Retry-After + jitter, at most 2 retries
  const { last, busy } = await withRetry(path, send);
  if (last.ok) return { ok: true, data: last.data };
  if (last.status === 0) return { ok: false, problem: { status: 0, title: "" } };
  return { ok: false, problem: { status: last.status, title: String(last.data?.title ?? ""), ...last.data, busy } };
}
