// The client-build state the server reports (Tribe 12 P4, REQ-14), mirrored from mobile/src/features/auth/client-build.ts
// line for line (scripts/__tests__/client-build.test.mjs compares the two). Pure: no React, so it runs under `node --test`.
// - **426 upgrade_required:** this build is blocked for writes. The app shows the upgrade screen, where sign-out stays
//   reachable because the server never blocks it.
// - **Deprecation header:** this build is deprecated. One dismissible notice per session; the dismissal lives in memory
//   only, so the next page load shows it again.

let state = { upgradeRequired: false, deprecated: false, dismissed: false };
const listeners = new Set();

function set(next) {
  const merged = { ...state, ...next };
  if (merged.upgradeRequired === state.upgradeRequired && merged.deprecated === state.deprecated
      && merged.dismissed === state.dismissed) return;
  state = merged;
  for (const l of listeners) l();
}

export function noteResponse(status, code, deprecation) {
  if (status === 426 && code === "upgrade_required") set({ upgradeRequired: true });
  if (deprecation) set({ deprecated: true });
}

export function dismissDeprecation() {
  set({ dismissed: true });
}

export function showDeprecationNotice(s = state) {
  return s.deprecated && !s.dismissed && !s.upgradeRequired;
}

export function getClientBuild() {
  return state;
}

export function subscribeClientBuild(l) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Tests only. */
export function resetClientBuild() {
  state = { upgradeRequired: false, deprecated: false, dismissed: false };
}
