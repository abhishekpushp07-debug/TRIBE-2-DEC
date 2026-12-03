// Built-in defaults: used when nothing verified is available. The five shell tabs are on; everything else is off
// (unknown keys are off by construction). Pure, so the client tests run in Node.
export const SHELL_KEYS = ["shell.home", "shell.colleges", "shell.tribes", "shell.connections", "shell.create"] as const;

export const builtInDefaults: Readonly<Record<string, boolean>> = Object.freeze(
  Object.fromEntries(SHELL_KEYS.map((k) => [k, true])),
);

export type FlagSource = "server" | "cache" | "defaults";
export type FlagState = { source: FlagSource; flags: Readonly<Record<string, boolean>>; issuedAt: string | null };

export const initialState: FlagState = { source: "defaults", flags: builtInDefaults, issuedAt: null };

export function isOn(state: FlagState, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(state.flags, key) && state.flags[key] === true;
}

/**
 * Decide the next state from what the network and the cache produced (each already verified, or null).
 * A failed or untrusted fetch never changes the state for the better: it keeps the last verified copy, else defaults.
 */
export function nextState(current: FlagState, fetched: { flags: Record<string, boolean>; issued_at: string } | null,
  cached: { flags: Record<string, boolean>; issued_at: string } | null): FlagState {
  if (fetched) return { source: "server", flags: fetched.flags, issuedAt: fetched.issued_at };
  if (current.source !== "defaults") return current;
  if (cached) return { source: "cache", flags: cached.flags, issuedAt: cached.issued_at };
  return initialState;
}
