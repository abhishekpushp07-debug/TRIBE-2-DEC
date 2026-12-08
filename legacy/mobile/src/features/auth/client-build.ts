// The client-build state the server reports (Tribe 12 P4, REQ-14). Pure: no React, so it runs under `node --test`.
// - **426 upgrade_required:** this build is blocked for writes. The app shows the upgrade screen, where sign-out stays
//   reachable because the server never blocks it.
// - **Deprecation header:** this build is deprecated. One dismissible notice per session; the dismissal lives in memory
//   only, so the next app launch shows it again.

export type ClientBuild = { upgradeRequired: boolean; deprecated: boolean; dismissed: boolean };

let state: ClientBuild = { upgradeRequired: false, deprecated: false, dismissed: false };
const listeners = new Set<() => void>();

function set(next: Partial<ClientBuild>): void {
  const merged = { ...state, ...next };
  if (merged.upgradeRequired === state.upgradeRequired && merged.deprecated === state.deprecated
      && merged.dismissed === state.dismissed) return;
  state = merged;
  for (const l of listeners) l();
}

export function noteResponse(status: number, code: string | undefined, deprecation: boolean): void {
  if (status === 426 && code === "upgrade_required") set({ upgradeRequired: true });
  if (deprecation) set({ deprecated: true });
}

export function dismissDeprecation(): void {
  set({ dismissed: true });
}

export function showDeprecationNotice(s: ClientBuild = state): boolean {
  return s.deprecated && !s.dismissed && !s.upgradeRequired;
}

export function getClientBuild(): ClientBuild {
  return state;
}

export function subscribeClientBuild(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Tests only. */
export function resetClientBuild(): void {
  state = { upgradeRequired: false, deprecated: false, dismissed: false };
}
