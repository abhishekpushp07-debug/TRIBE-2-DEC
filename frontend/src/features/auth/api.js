// Auth API client (mirrors mobile/src/features/auth/api.ts, web branch). The session lives only in the server's
// HTTP-only cookies: `x-tribe-transport: cookie` asks for them, `credentials: "include"` sends them, and the
// session-bound CSRF token goes in `X-CSRF-Token` on state-changing requests. Tokens and codes are never logged.
import { APP_VERSION } from "../../generated/flags.js";

const BASE = process.env.REACT_APP_BACKEND_URL;

/** Returns { ok: true, data } or { ok: false, problem: { status (0 = network), title, ...RFC 9457 extras } }. */
export async function call(path, opts = {}) {
  const headers = { "x-tribe-app-version": APP_VERSION, "x-tribe-transport": "cookie" };
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.csrf) headers["x-csrf-token"] = opts.csrf;
  try {
    const res = await fetch(`${BASE}/api/v1/auth${path}`, {
      method: opts.method ?? "GET",
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      credentials: "include",
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, data };
    return { ok: false, problem: { status: res.status, title: String(data?.title ?? ""), ...data } };
  } catch {
    return { ok: false, problem: { status: 0, title: "" } };
  }
}
