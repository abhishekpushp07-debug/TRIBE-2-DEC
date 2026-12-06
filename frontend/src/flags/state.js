// Built-in defaults and the next-state rule, mirrored from mobile/src/flags/state.ts (differential test in
// scripts/__tests__/flags.test.mjs). The five shell tabs are on; everything else is off.
import { MAX_CACHE_AGE_MS, SHELL_KEYS } from "../generated/flags.js";

export { MAX_CACHE_AGE_MS, SHELL_KEYS };

export const builtInDefaults = Object.freeze(Object.fromEntries(SHELL_KEYS.map((k) => [k, true])));

const MAX_SKEW_MS = 5 * 60 * 1000;

export function freshEnough(issuedAt, nowMs) {
  const t = Date.parse(issuedAt);
  return Number.isFinite(t) && t <= nowMs + MAX_SKEW_MS && nowMs - t <= MAX_CACHE_AGE_MS;
}

export const initialState = Object.freeze({ source: "defaults", flags: builtInDefaults, issuedAt: null });

export function isOn(state, key) {
  return Object.prototype.hasOwnProperty.call(state.flags, key) && state.flags[key] === true;
}

/** A failed or untrusted fetch never changes the state for the better: it keeps the last verified copy, else defaults. */
export function nextState(current, fetched, cached, nowMs = Date.now()) {
  if (fetched) return { source: "server", flags: fetched.flags, issuedAt: fetched.issued_at };
  if (current.source !== "defaults") return current;
  if (cached && freshEnough(cached.issued_at, nowMs)) return { source: "cache", flags: cached.flags, issuedAt: cached.issued_at };
  return initialState;
}
