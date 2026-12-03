// Small shell primitives: the semantic icon, the Fraunces wordmark, the audience stamp, the honest empty state and
// the per-route document title. Colours come from the generated token classes only.
import { useEffect } from "react";

import { icons } from "../generated/icons.js";
import { layout } from "../generated/tokens.js";
import { t } from "../i18n";
import { clsx as cn } from "clsx";

/** Lucide glyph by semantic name: the token stroke (absolute) at every size, 22 px by default, coloured by text role. */
export function Icon({ name, size = layout.iconSize, className, testId }) {
  const Glyph = icons[name];
  return (
    <Glyph data-testid={testId} aria-hidden="true" focusable="false" size={size} strokeWidth={layout.iconStroke}
      absoluteStrokeWidth className={cn("shrink-0", className)} />
  );
}

/** The wordmark: the only place Fraunces appears in the shell. */
export function Wordmark({ testId = "wordmark" }) {
  return <span data-testid={testId} className="tr-brand tr-fg-text-primary block">Tribe</span>;
}

/** The audience stamp: 1 px ink border, radius 4, muted stamp ink, upright. */
export function AudienceStamp({ audience = "audience.campus", testId }) {
  return (
    <span data-testid={testId} className="tr-type-stamp tr-fg-stamp-ink tr-bd-stamp-ink inline-flex self-start rounded-[var(--radius-stamp)] border px-1.5 py-px">
      <span className="sr-only">{t("audience.label")}: </span>
      {t(audience)}
    </span>
  );
}

/** One 24 icon unboxed, two lines (what's missing, what will be here). Left-aligned on the reading line. */
export function EmptyState({ icon, line1, line2, testId }) {
  return (
    <div data-testid={testId} className="flex max-w-[520px] flex-col gap-2 py-6">
      <Icon name={icon} size={24} className="tr-fg-text-muted" />
      <p data-testid={`${testId}-line1`} className="tr-type-ui-strong tr-fg-text-primary mt-1">{t(line1)}</p>
      <p data-testid={`${testId}-line2`} className="tr-type-ui tr-fg-text-secondary">{t(line2)}</p>
    </div>
  );
}

export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · ${t("wordmark.label")}` : t("wordmark.label");
  }, [title]);
}
