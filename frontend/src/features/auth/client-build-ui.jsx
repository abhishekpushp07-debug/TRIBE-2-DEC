// Tribe 12 P4 (REQ-14, REQ-16, D-35), mirrored from mobile client-build-ui.tsx: the plain upgrade screen (426) and
// the one-per-session deprecation notice. On the web, updating means a hard reload, so the screen offers Reload.
import { useState, useSyncExternalStore } from "react";

import { dismissDeprecation, getClientBuild, showDeprecationNotice, subscribeClientBuild } from "./client-build";
import { signOut, useAuth } from "./session";
import { Spinner } from "./ui";
import { t, tWeb } from "../../i18n";

const button = "tr-press tr-hover tr-bd-hairline tr-type-ui tr-fg-text-primary inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-lg border px-4";

function useClientBuild() {
  return useSyncExternalStore(subscribeClientBuild, getClientBuild, getClientBuild);
}

/** Hard reload: refresh the cached page itself first, then load it again (new bundle names come with it). */
async function hardReload() {
  try {
    await fetch(window.location.href, { cache: "reload", credentials: "same-origin" });
  } catch {
    // offline: the plain reload below still tries
  }
  window.location.reload();
}

/** While this build is blocked, the upgrade screen replaces the app; Reload and sign-out stay reachable. */
export function UpgradeGate({ children }) {
  const build = useClientBuild();
  const auth = useAuth();
  const [busy, setBusy] = useState(false);
  if (!build.upgradeRequired) return children;
  const out = () => {
    setBusy(true);
    void signOut().finally(() => setBusy(false));
  };
  return (
    <main data-testid="upgrade-required-screen" className="tr-bg-ground min-h-dvh px-5 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-[calc(env(safe-area-inset-top)+32px)]">
      <div className="mx-auto flex w-full max-w-[680px] flex-col gap-4">
        <h1 data-testid="upgrade-required-title" className="tr-type-title tr-fg-text-primary">{t("update.title")}</h1>
        <p data-testid="upgrade-required-body" className="tr-type-body tr-fg-text-secondary">{tWeb("update.web.body")}</p>
        <button type="button" data-testid="upgrade-required-reload-button" onClick={hardReload} className={button}>
          {tWeb("update.web.reload")}
        </button>
        {auth.status === "signed_in" ? (
          <button type="button" data-testid="upgrade-required-sign-out-button" aria-busy={busy || undefined} onClick={busy ? undefined : out} className={button}>
            {busy ? <Spinner /> : null}
            {t("auth.signOut")}
          </button>
        ) : null}
      </div>
    </main>
  );
}

/** One dismissible notice per session while the server says this build is deprecated. T12-R2 (as Expo's
 *  DeprecationFrame): an inline banner in the page flow, above everything else. It never sits over the headers, Back,
 *  the tab bar or the rail; scrolling takes it away and the sticky headers keep the top. */
export function DeprecationFrame({ children }) {
  const build = useClientBuild();
  if (!showDeprecationNotice(build)) return children;
  return (
    <>
      <div data-testid="deprecation-notice" role="status"
        className="tr-bg-surface tr-bd-hairline flex items-center gap-2 border-b pl-5 pt-[env(safe-area-inset-top)]">
        <p className="tr-type-body tr-fg-text-primary flex-1">{t("update.notice")}</p>
        <button type="button" data-testid="deprecation-notice-dismiss-button" onClick={dismissDeprecation}
          className="tr-press tr-hover tr-type-ui tr-fg-text-primary flex min-h-11 min-w-11 items-center justify-center rounded-lg px-4">
          {t("update.dismiss")}
        </button>
      </div>
      {children}
    </>
  );
}
