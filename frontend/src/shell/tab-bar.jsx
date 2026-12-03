// Bottom bar (< 1024 px) or side rail (>= 1024 px): the five registry entries in the same order (REQ-1, REQ-2).
// Destinations are links (browser Back returns to the previous tab); Create is a button that opens the sheet
// without changing the selected tab (REQ-3).
import { NavLink } from "react-router-dom";

import { Icon, Wordmark } from "./parts";
import { clsx as cn } from "clsx";
import { t } from "../i18n";

function itemClass(wide, selected) {
  return cn(
    "tr-press group min-h-11 min-w-11 rounded-[var(--radius-control)]",
    wide
      ? cn("tr-hover flex min-h-12 items-center gap-3 px-3", selected && "tr-bg-sunken")
      : "flex shrink grow basis-auto flex-col items-center justify-center gap-0.5 px-1 pb-1 pt-1.5 min-w-0",
  );
}

function ItemBody({ entry, wide, selected }) {
  const label = t(entry.labelKey);
  return (
    <>
      <Icon name={entry.icon} className={selected ? "tr-fg-accent" : "tr-fg-text-muted"} />
      <span className={cn("max-w-full truncate", wide ? "tr-type-ui-strong" : "tr-type-tab",
        selected ? "tr-fg-accent" : wide ? "tr-fg-text-secondary" : "tr-fg-text-muted")}>
        {label}
      </span>
    </>
  );
}

export function ShellBar({ entries, wide, onCreate, createRef }) {
  const items = entries.map((e) =>
    e.kind === "action" ? (
      <button key={e.id} ref={createRef} type="button" data-testid={`tab-${e.id}`} onClick={onCreate} className={itemClass(wide, false)}>
        <ItemBody entry={e} wide={wide} selected={false} />
      </button>
    ) : (
      <NavLink key={e.id} to={e.route} data-testid={`tab-${e.id}`} className={({ isActive }) => itemClass(wide, isActive)}>
        {({ isActive }) => <ItemBody entry={e} wide={wide} selected={isActive} />}
      </NavLink>
    ),
  );
  if (wide) {
    return (
      <nav data-testid="side-rail" aria-label={t("nav.primary")}
        className="tr-bg-surface tr-bd-hairline sticky top-0 col-start-1 row-start-1 flex h-dvh w-[232px] flex-col gap-1 border-r px-3 pt-6">
        <div className="px-3 pb-6"><Wordmark testId="rail-wordmark" /></div>
        {items}
      </nav>
    );
  }
  return (
    <nav data-testid="bottom-tab-bar" aria-label={t("nav.primary")}
      className="tr-bg-surface tr-bd-hairline sticky bottom-0 z-10 flex border-t px-1 pb-[env(safe-area-inset-bottom)]">
      {items}
    </nav>
  );
}
