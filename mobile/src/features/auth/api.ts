// Auth API client (Tribe 8 P6).
// - **Native:** the access and refresh tokens are stored with expo-secure-store, through `@/src/utils/storage`'s
//   secure* helpers, and sent as Bearer.
// - **Web:** the session lives only in the server's HTTP-only cookies. `credentials: "include"` sends them, and the
//   session-bound CSRF token goes in `X-CSRF-Token` on state-changing requests.
// Tokens and codes are never logged.
import Constants from "expo-constants";

import { noteResponse } from "./client-build";
import { newIdempotencyKey, withRetry } from "./retry";

export const WEB = process.env.EXPO_OS === "web";
const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;
const APP_VERSION = Constants.expoConfig?.version ?? "0.0.0";

export type Account = { id: string; email_masked: string; age_state: string };
export type SessionOut = {
  access_token?: string;
  refresh_token?: string;
  csrf_token?: string;
  expires_in: number;
  session_id: string;
  account: Account;
  created: boolean;
};
export type Verified = { status: "verified"; ticket: string; needs_age_confirmation: boolean };
export type Problem = {
  status: number; // 0 = network failure
  title: string;
  retry_after?: number | null;
  reason?: string; // e.g. code_wrong, code_expired, limited, send_failed
  needs_age_confirmation?: boolean;
  under_18?: boolean;
  locked?: boolean; // Tribe 9 P2: the account is locked (shown only after the proof)
  code?: string; // Tribe 11: rate_limited, overloaded, idempotency_conflict, invalid_cursor, ...
  busy?: boolean; // Tribe 11 P4: still shed after the retries: show "Try again in a moment"
};
export type Method = "GET" | "POST" | "PATCH" | "DELETE" | "PUT";
/** T17 P3: a byte body (the avatar upload) or a byte answer (a media read), with extra headers (grants). */
export type Raw = { body?: Blob | ArrayBuffer | Uint8Array; contentType?: string; headers?: Record<string, string>; bytes?: boolean };
export type Result<T> = { ok: true; data: T } | { ok: false; problem: Problem };

export async function call<T>(
  path: string,
  opts: { method?: Method; body?: unknown; token?: string | null; csrf?: string | null; idempotencyKey?: string; raw?: Raw } = {},
): Promise<Result<T>> {
  const method = opts.method ?? "GET";
  const headers: Record<string, string> = { "x-tribe-app-version": APP_VERSION };
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.raw?.contentType) headers["content-type"] = opts.raw.contentType;
  Object.assign(headers, opts.raw?.headers ?? {});
  if (WEB) headers["x-tribe-transport"] = "cookie";
  const os = process.env.EXPO_OS; // T12 REQ-1: the build's platform, so the registry can tell ios / android / web apart
  if (os === "ios" || os === "android" || os === "web") headers["x-tribe-platform"] = os;
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  if (opts.csrf) headers["x-csrf-token"] = opts.csrf;
  // T11 REQ-17: one key per user action, the same on every retry below (the server ignores it on code requests)
  if (method !== "GET") headers["idempotency-key"] = opts.idempotencyKey ?? newIdempotencyKey();
  const send = async () => {
    try {
      // T17 P2: a path that starts with /api/ is another module's route (profile); auth paths stay relative
      const res = await fetch(`${BASE}${path.startsWith("/api/") ? path : `/api/v1/auth${path}`}`, {
        method,
        headers,
        body: (opts.raw?.body as BodyInit | undefined) ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
        credentials: WEB ? "include" : "omit",
        cache: "no-store",
      });
      // T17 P3: a byte answer stays in memory as an ArrayBuffer (never a file, never a URL)
      const data = opts.raw?.bytes && res.ok ? await res.arrayBuffer() : await res.json().catch(() => ({}));
      const ra = Number(res.headers.get("retry-after"));
      const code = typeof data?.code === "string" ? data.code : undefined;
      noteResponse(res.status, code, res.headers.has("deprecation")); // T12 REQ-14: 426 screen, deprecation notice
      return { status: res.status, ok: res.ok, data, code, retryAfter: Number.isFinite(ra) && ra > 0 ? ra : null };
    } catch {
      return { status: 0, ok: false, data: {}, code: undefined, retryAfter: null };
    }
  };
  // T11 REQ-18: a shed (429/503) or an in-flight duplicate waits Retry-After + jitter, at most 2 retries
  const { last, busy } = await withRetry(path, send);
  if (last.ok) return { ok: true, data: last.data as T };
  if (last.status === 0) return { ok: false, problem: { status: 0, title: "" } };
  return { ok: false, problem: { status: last.status, title: String(last.data?.title ?? ""), ...last.data, busy } };
}
