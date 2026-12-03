// Shell screen bodies: the four destination tabs, the stacked empty screens and the not-available screen.
import { Link } from "react-router-dom";

import { useWide } from "./media";
import { EmptyState, Icon, useDocumentTitle } from "./parts";
import { stacked, tabStatus, tabs } from "./registry";
import { StackedHeader, TitleBar } from "./title-bar";
import { useShellTabs } from "./use-shell-tabs";
import { t } from "../i18n";

const column = "mx-auto w-full max-w-[680px] px-4";

export function TabScreen({ id }) {
  const wide = useWide();
  const entry = tabs.find((x) => x.id === id);
  const title = t(entry.labelKey);
  const status = tabStatus(id, useShellTabs());
  useDocumentTitle(status === "show" ? title : t("missing.title"));
  if (status === "unavailable") return <NotAvailable />;
  return (
    <div data-testid={`screen-${id}`} className="flex flex-1 flex-col">
      <TitleBar id={id} wide={wide} title={title} />
      <main data-testid={`${id}-scroll`} className={`${column} flex-1 pb-6`}>
        {!wide ? <h1 data-testid={`${id}-title`} className="tr-type-large-title tr-fg-text-primary pt-6">{title}</h1> : null}
        <EmptyState testId={`${id}-empty-state`} icon={entry.icon} line1={`empty.${id}.1`} line2={`empty.${id}.2`} />
      </main>
    </div>
  );
}

/** Search, Inbox and (signed out) Profile: a stacked screen with Back, the title and the honest empty state. */
export function StackedScreen({ id, children }) {
  const title = t(stacked[id].labelKey);
  useDocumentTitle(title);
  return (
    <div data-testid={`screen-${id}`} className="flex min-h-dvh flex-col">
      <StackedHeader id={id} title={title} />
      <main className="flex flex-1 flex-col">
        {children ?? (
          <div className={`${column} pt-2`}>
            <EmptyState testId={`${id}-empty-state`} icon={stacked[id].icon} line1={`empty.${id}.1`} line2={`empty.${id}.2`} />
          </div>
        )}
      </main>
    </div>
  );
}

export function NotAvailable() {
  useDocumentTitle(t("missing.title"));
  return (
    <main data-testid="not-available-screen" className="min-h-dvh pb-[env(safe-area-inset-bottom)] pt-[calc(env(safe-area-inset-top)+48px)]">
      <div className="mx-auto flex w-full max-w-[680px] flex-col items-start gap-2 px-5">
        <Icon name="unavailable" size={24} className="tr-fg-text-muted" />
        <h1 data-testid="not-available-title" className="tr-type-title tr-fg-text-primary mt-1">{t("missing.title")}</h1>
        <p className="tr-type-ui tr-fg-text-secondary">{t("missing.body")}</p>
        <Link to="/home" replace data-testid="not-available-home-button"
          className="tr-press tr-bg-accent tr-fg-on-accent tr-type-ui-strong mt-6 inline-flex min-h-12 items-center justify-center rounded-[var(--radius-control)] px-6">
          {t("action.backHome")}
        </Link>
      </div>
    </main>
  );
}

/** Route error element: the same reload screen as mobile's app-level ErrorBoundary. */
export function ErrorScreen() {
  return (
    <main data-testid="error-fallback" className="tr-bg-surface flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="tr-fg-text-primary text-[22px] font-semibold">Something went wrong</h1>
      <p className="tr-fg-text-muted text-[15px]">Please reload the app to continue.</p>
      <button type="button" data-testid="error-fallback-reload" onClick={() => window.location.reload()}
        className="tr-press tr-bg-accent tr-fg-on-accent mt-2 min-w-[180px] rounded-[var(--radius-card)] px-6 py-3.5 text-[15px] font-semibold">
        Reload app
      </button>
    </main>
  );
}
