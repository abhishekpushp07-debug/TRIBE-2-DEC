// Tribe 17 P2 (REQ-17w-4, mirrors mobile preview-screen.tsx): Profile → Preview my card. A toggle between a guest
// and a same-campus member; the card is rendered exactly as the server's preview answers (the policy decides).
import { useEffect, useState } from "react";
import { clsx as cn } from "clsx";

import { getPreview } from "./api";
import { AvatarImage } from "./avatar";
import { avatarId, TEXT_FIELDS } from "./logic";
import { Loading, Page } from "../auth/manage";
import { Button, ErrorText } from "../auth/ui";
import { t } from "../../i18n";

export function Chip({ testId, label, on, disabled, onClick }) {
  return (
    <button type="button" data-testid={testId} aria-pressed={on} disabled={disabled} onClick={onClick}
      className={cn("tr-press tr-hover tr-type-meta inline-flex min-h-9 items-center rounded-full border-2 px-3",
        on ? "tr-bd-accent tr-bg-sunken tr-fg-accent" : "tr-bd-hairline tr-bg-surface tr-fg-text-primary", disabled && "opacity-50")}>
      {label}
    </button>
  );
}

export function PreviewCardScreen() {
  const [as, setAs] = useState("guest");
  const [q, setQ] = useState({ as: null, data: null, error: false });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setQ({ as, data: null, error: false });
    void getPreview(as).then((r) => alive && setQ({ as, data: r.ok ? r.data : null, error: !r.ok }));
    return () => { alive = false; };
  }, [as, tick]);
  const data = q.as === as ? q.data : null;
  const shown = TEXT_FIELDS.filter((f) => data?.fields[f] !== undefined);
  const photo = avatarId(data?.fields.avatar);
  return (
    <Page testId="profile-preview" title={t("profile.preview")}>
      <p className="tr-type-meta tr-fg-text-muted">{t("profile.preview.as")}</p>
      <div className="flex flex-wrap gap-2">
        {["guest", "campus"].map((k) => (
          <Chip key={k} testId={`profile-preview-as-${k}`} label={t(`profile.preview.${k}`)} on={as === k} onClick={() => setAs(k)} />
        ))}
      </div>
      {!data && !q.error ? <Loading testId="profile-preview-loading" /> : null}
      {q.error ? (
        <div className="flex flex-col gap-2">
          <ErrorText testId="profile-preview-error" text={t("profile.loadFailed")} />
          <Button testId="profile-preview-retry-button" label={t("profile.retry")} onClick={() => setTick(tick + 1)} />
        </div>
      ) : null}
      {data ? (
        <section data-testid={`profile-preview-card-${as}`} aria-label={t("profile.card.label")}
          className="tr-bg-surface tr-bd-hairline flex flex-col gap-3 rounded-[var(--radius-card)] border p-4">
          <p className="tr-type-stamp tr-fg-stamp-ink">{t("profile.card.label")}</p>
          {photo ? <AvatarImage testId="profile-preview-photo" assetId={photo} size={64} /> : null}
          {shown.length === 0 && !photo ? (
            <p data-testid="profile-preview-empty" className="tr-type-ui tr-fg-text-muted">{t("profile.preview.empty")}</p>
          ) : shown.map((f) => (
            <div key={f} data-testid={`profile-preview-field-${f}`} className="flex flex-col gap-0.5">
              <p className="tr-type-meta tr-fg-text-muted">{t(`profile.field.${f}`)}</p>
              <p className={cn(f === "display_name" ? "tr-type-title" : "tr-type-ui", "tr-fg-text-primary break-words")}>{String(data.fields[f] ?? "")}</p>
            </div>
          ))}
        </section>
      ) : null}
      <p className="tr-type-meta tr-fg-text-muted">{t("profile.preview.note")}</p>
    </Page>
  );
}
