// The signed-in state: one external store, like the flags client (mirrors mobile session.ts, web branch).
// REQ-11: nothing is written to localStorage or sessionStorage. The CSRF token lives in memory only and is
// re-issued by GET /me after a reload; the access and refresh tokens are HTTP-only cookies JS cannot read.
// 9w REQ-1 (docs/evidence/tribe/phase-009/p0-web-reload.md): when /me is 401 on load, one cookie refresh (Origin +
// x-tribe-transport, no CSRF needed) restores the session and a fresh CSRF token; /me is then asked once more.
import { useSyncExternalStore } from "react";

import { call } from "./api";
import { newIdempotencyKey } from "./retry";

let state = { status: "loading", account: null };
const listeners = new Set();
const leaving = new Set();
let csrf = null;
let refreshing = null;

function set(next) {
  // T9-R1: leaving signed_in drops every per-account value held in memory (the sign-in flow registers its reset)
  if (state.status === "signed_in" && next.status !== "signed_in") leaving.forEach((f) => f());
  state = next;
  listeners.forEach((l) => l());
}

/** Register a reset that runs whenever the signed-in state ends (sign-out, session lost or locked). */
export function onLeave(f) {
  leaving.add(f);
}

function subscribe(l) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useAuth() {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

export function establish(s) {
  csrf = s.csrf_token ?? null;
  set({ status: "signed_in", account: s.account });
}

/** One refresh at a time: concurrent 401s share it. No body; a CSRF token we still hold is sent and must match. */
function refresh() {
  refreshing ??= (async () => {
    const r = await call("/refresh", { method: "POST", csrf });
    if (!r.ok) {
      // T9-R1: a definitive refusal (session ended elsewhere, or the account locked) signs this browser out
      if (r.problem.status !== 0 && state.status === "signed_in") {
        csrf = null;
        set({ status: "signed_out", account: null });
      }
      return false;
    }
    establish(r.data);
    return true;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export async function authed(path, opts = {}) {
  // T11 REQ-17: the replay after a refresh is the same user action, so it carries the same Idempotency-Key.
  // T20 P2b: a caller that retries one user action across taps (an appeal after a timeout) passes its own key.
  const idempotencyKey = opts.method && opts.method !== "GET" ? (opts.idempotencyKey ?? newIdempotencyKey()) : undefined;
  let r = await call(path, { ...opts, csrf, idempotencyKey });
  if (!r.ok && r.problem.status === 401 && (await refresh())) r = await call(path, { ...opts, csrf, idempotencyKey });
  return r;
}

export async function bootstrap() {
  const me = await authed("/me");
  if (me.ok) {
    if (me.data.csrf_token) csrf = me.data.csrf_token;
    return set({ status: "signed_in", account: me.data.account });
  }
  csrf = null;
  set({ status: "signed_out", account: null });
}

export async function signOut() {
  await authed("/signout", { method: "POST" }); // whatever the answer, this browser forgets the session
  csrf = null;
  set({ status: "signed_out", account: null });
}

/** Sign-in is switched off (identity flags off): there is no session to look for. */
export function skipAuth() {
  if (state.status === "loading") set({ status: "signed_out", account: null });
}
