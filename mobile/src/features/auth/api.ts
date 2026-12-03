// Auth API client (Tribe 8 P6).
// - **Native:** the access and refresh tokens are stored with expo-secure-store, through `@/src/utils/storage`'s
//   secure* helpers, and sent as Bearer.
// - **Web:** the session lives only in the server's HTTP-only cookies. `credentials: "include"` sends them, and the
//   session-bound CSRF token goes in `X-CSRF-Token` on state-changing requests.
// Tokens and codes are never logged.
import Constants from "expo-constants";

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
};
export type Method = "GET" | "POST" | "PATCH" | "DELETE";
export type Result<T> = { ok: true; data: T } | { ok: false; problem: Problem };

export async function call<T>(
  path: string,
  opts: { method?: Method; body?: unknown; token?: string | null; csrf?: string | null } = {},
): Promise<Result<T>> {
  const headers: Record<string, string> = { "x-tribe-app-version": APP_VERSION };
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (WEB) headers["x-tribe-transport"] = "cookie";
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  if (opts.csrf) headers["x-csrf-token"] = opts.csrf;
  try {
    const res = await fetch(`${BASE}/api/v1/auth${path}`, {
      method: opts.method ?? "GET",
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      credentials: WEB ? "include" : "omit",
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, data: data as T };
    return { ok: false, problem: { status: res.status, title: String(data?.title ?? ""), ...data } };
  } catch {
    return { ok: false, problem: { status: 0, title: "" } };
  }
}
