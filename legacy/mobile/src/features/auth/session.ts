// The signed-in state (Tribe 8 P6): one external store, like the flags client.
// - `bootstrap()`: run once at launch.
// - `establish()`: after a sign-in.
// - `signOut()`: from Profile.
// - `authed()`: authenticated calls. It refreshes once on a 401.
import { Image } from "expo-image";
import { useSyncExternalStore } from "react";

import { queryClient } from "@/src/query-client";
import { storage } from "@/src/utils/storage";

import { call, WEB, type Account, type Method, type Raw, type Result, type SessionOut } from "./api";
import { newIdempotencyKey } from "./retry";

// expo-secure-store accepts only [A-Za-z0-9._-] in key names.
const ACCESS_KEY = "tribe_access_token";
const REFRESH_KEY = "tribe_refresh_token";
const CSRF_KEY = "tribe_csrf_token"; // web only: not a credential by itself (useless without the HTTP-only cookie)

export type AuthState = { status: "loading" | "signed_out" | "signed_in"; account: Account | null };
let state: AuthState = { status: "loading", account: null };
const listeners = new Set<() => void>();
let csrf: string | null = null;
let refreshing: Promise<boolean> | null = null;

function set(next: AuthState) {
  if (state.status === "signed_in" && next.status !== "signed_in") {
    queryClient.clear(); // T9-R1: no per-account cache survives
    void Image.clearMemoryCache(); // T18 P3c: nor any cached photo (after an erase, or any sign-out)
    void Image.clearDiskCache();
  }
  state = next;
  listeners.forEach((l) => l());
}

export function useAuth(): AuthState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}

async function access(): Promise<string | null> {
  return WEB ? null : storage.secureGet<string | null>(ACCESS_KEY, null);
}

async function clearLocal() {
  csrf = null;
  if (WEB) await storage.removeItem(CSRF_KEY);
  else await Promise.all([storage.secureRemove(ACCESS_KEY), storage.secureRemove(REFRESH_KEY)]);
}

export async function establish(s: SessionOut): Promise<void> {
  if (WEB) {
    csrf = s.csrf_token ?? null;
    await storage.setItem(CSRF_KEY, csrf);
  } else {
    await storage.secureSet(ACCESS_KEY, s.access_token ?? null);
    await storage.secureSet(REFRESH_KEY, s.refresh_token ?? null);
  }
  set({ status: "signed_in", account: s.account });
}

/** One refresh at a time: concurrent 401s share it (the server also forgives a lost response for 10 s). */
function refresh(): Promise<boolean> {
  refreshing ??= (async () => {
    const refreshToken = WEB ? undefined : await storage.secureGet<string | null>(REFRESH_KEY, null);
    if (!WEB && !refreshToken) return false;
    const r = await call<SessionOut>("/refresh", { method: "POST", body: WEB ? {} : { refresh_token: refreshToken }, csrf });
    if (!r.ok) {
      // T9-R1: a definitive refusal (session ended elsewhere, or the account locked) signs this device out
      if (r.problem.status !== 0 && state.status === "signed_in") {
        await clearLocal();
        set({ status: "signed_out", account: null });
      }
      return false;
    }
    await establish(r.data);
    return true;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export async function authed<T>(path: string, opts: { method?: Method; body?: unknown; raw?: Raw; idempotencyKey?: string } = {}): Promise<Result<T>> {
  // T11 REQ-17: the replay after a refresh is the same user action, so it carries the same Idempotency-Key.
  // T20 P2b: a caller that retries one user action across taps (an appeal after a timeout) passes its own key.
  const idempotencyKey = opts.method && opts.method !== "GET" ? (opts.idempotencyKey ?? newIdempotencyKey()) : undefined;
  let r = await call<T>(path, { ...opts, token: await access(), csrf, idempotencyKey });
  if (!r.ok && r.problem.status === 401 && (await refresh())) r = await call<T>(path, { ...opts, token: await access(), csrf, idempotencyKey });
  return r;
}

export async function bootstrap(): Promise<void> {
  if (WEB) csrf = await storage.getItem<string | null>(CSRF_KEY, null);
  else if (!(await access())) return set({ status: "signed_out", account: null });
  const me = await authed<{ account: Account; csrf_token?: string }>("/me");
  if (me.ok) {
    if (WEB && me.data.csrf_token) {
      csrf = me.data.csrf_token;
      await storage.setItem(CSRF_KEY, csrf);
    }
    return set({ status: "signed_in", account: me.data.account });
  }
  if (me.problem.status === 0 && !WEB && (await access())) {
    return set({ status: "signed_in", account: null }); // offline at launch: keep the session; the server decides later
  }
  await clearLocal();
  set({ status: "signed_out", account: null });
}

export async function signOut(): Promise<void> {
  await authed("/signout", { method: "POST" }); // whatever the answer, this device forgets the session
  await clearLocal();
  set({ status: "signed_out", account: null });
}

/** Sign-in is switched off (identity flags off): there is no session to look for. */
export function skipAuth(): void {
  if (state.status === "loading") set({ status: "signed_out", account: null });
}
