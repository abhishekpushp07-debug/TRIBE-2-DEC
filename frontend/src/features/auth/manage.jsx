// The plain page frame for Devices and Sign-in methods (mirrors mobile manage.tsx, D-35): back, title, one column.
import { clsx as cn } from "clsx";
import { useEffect, useRef } from "react";

import { Spinner } from "./ui";
import { useDocumentTitle } from "../../shell/parts";
import { BackButton } from "../../shell/title-bar";

/** `refresh` (T19 P3b, optional): the web stand-in for Expo's pull to refresh, a button in the header (the page passes
 * its label), on pages that list live data. Absent, the page is exactly as before. */
export function Page({ testId, title, children, refresh }) {
  useDocumentTitle(title);
  return (
    <div data-testid={testId} className="tr-bg-ground flex min-h-dvh flex-col">
      <header className="tr-bg-ground tr-bd-hairline sticky top-0 z-10 border-b pt-[env(safe-area-inset-top)]">
        <div className="flex min-h-[52px] items-center gap-2 pr-2">
          <BackButton testId={`${testId}-back-button`} />
          <h1 className="tr-type-title tr-fg-text-primary truncate">{title}</h1>
          {refresh ? <span className="flex-1" /> : null}
          {refresh ? <Small testId={`${testId}-refresh`} label={refresh.label} busy={refresh.refreshing} onClick={refresh.onRefresh} /> : null}
        </div>
      </header>
      <main className="flex-1 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-6">
        <div className="mx-auto flex w-full max-w-[680px] flex-col gap-6 px-5">{children}</div>
      </main>
    </div>
  );
}

export function Group({ testId, children }) {
  return <ul data-testid={testId} className="tr-bg-surface tr-bd-hairline overflow-hidden rounded-[var(--radius-card)] border">{children}</ul>;
}

export function Loading({ testId }) {
  return <div data-testid={testId} role="status" className="tr-fg-text-primary flex justify-center py-2"><Spinner className="size-5" /></div>;
}

/** The small bordered action (mobile devices.tsx Small, and the Remove control of methods.tsx). */
export function Small({ testId, label, onClick, danger, busy }) {
  return (
    <button type="button" data-testid={testId} onClick={busy ? undefined : onClick} aria-busy={busy || undefined}
      className={cn("tr-press tr-hover tr-bd-hairline tr-type-ui inline-flex min-h-11 items-center gap-1 rounded-[var(--radius-control)] border px-3",
        danger ? "tr-fg-danger" : "tr-fg-text-primary")}>
      {busy ? <Spinner /> : null}
      {label}
    </button>
  );
}

export const input = "tr-bg-sunken tr-fg-text-primary tr-type-ui w-full rounded-[var(--radius-control)] px-3";

/** The server's English problem titles for these screens, mapped once to the string table (same map as mobile). */
export const TITLE_KEYS = {
  "This email can't be added.": "methods.cantAdd",
  "You can have up to 2 emails and 1 Google sign-in.": "methods.cap",
  "You can't remove your only sign-in method.": "methods.last",
  "Something changed at the same time. Try again.": "methods.busy",
  "Use 1 to 40 characters for the name.": "devices.rename.invalid",
};

export function problemKey(p) {
  if (p.status === 0) return "auth.network";
  if (p.busy) return "common.tryAgainMoment"; // T11 REQ-18: still shed after the retries
  if (p.status === 429) return "auth.tryAgainIn";
  if (p.reason === "code_wrong") return "auth.code.wrong";
  if (p.reason === "code_expired") return "auth.code.expired";
  return TITLE_KEYS[p.title] ?? "devices.failed";
}

/** Put focus back on a control that re-appears after an inline form closes (keyboard users keep their place).
 * The returned `later(testId)` asks for it; the focus moves after the render in which the control exists again. */
export function useReturnFocus() {
  const pending = useRef(null);
  useEffect(() => {
    const el = pending.current && document.querySelector(`[data-testid="${pending.current}"]`);
    if (el) {
      el.focus();
      pending.current = null;
    }
  });
  return (testId) => { pending.current = testId; };
}
