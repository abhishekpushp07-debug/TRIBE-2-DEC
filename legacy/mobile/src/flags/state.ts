// Built-in defaults: used when nothing verified is available. The five shell tabs are on; everything else is off
// (unknown keys are off by construction). Pure, so the client tests run in Node.
export const SHELL_KEYS = ["shell.home", "shell.colleges", "shell.tribes", "shell.connections", "shell.create"] as const;

export const builtInDefaults: Readonly<Record<string, boolean>> = Object.freeze(
  Object.fromEntries(SHELL_KEYS.map((k) => [k, true])),
);

export type FlagSource = "server" | "cache" | "defaults";
export type FlagState = { source: FlagSource; flags: Readonly<Record<string, boolean>>; issuedAt: string | null };

/** A cached signed copy older than this (or dated in the future) is not trusted: replaying an old copy cannot pin a
 * client to stale flags forever. */
export const MAX_CACHE_AGE_MS = 7 * 24 * 3600 * 1000;
const MAX_SKEW_MS = 5 * 60 * 1000;

export function freshEnough(issuedAt: string, nowMs: number): boolean {
  const t = Date.parse(issuedAt);
  return Number.isFinite(t) && t <= nowMs + MAX_SKEW_MS && nowMs - t <= MAX_CACHE_AGE_MS;
}

export const initialState: FlagState = { source: "defaults", flags: builtInDefaults, issuedAt: null };

export function isOn(state: FlagState, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(state.flags, key) && state.flags[key] === true;
}

/**
 * Decide the next state from what the network and the cache produced (each already verified, or null).
 * A failed or untrusted fetch never changes the state for the better: it keeps the last verified copy, else defaults.
 */
export function nextState(current: FlagState, fetched: { flags: Record<string, boolean>; issued_at: string } | null,
  cached: { flags: Record<string, boolean>; issued_at: string } | null, nowMs: number = Date.now()): FlagState {
  if (fetched) return { source: "server", flags: fetched.flags, issuedAt: fetched.issued_at };
  if (current.source !== "defaults") return current;
  if (cached && freshEnough(cached.issued_at, nowMs)) return { source: "cache", flags: cached.flags, issuedAt: cached.issued_at };
  return initialState;
}
