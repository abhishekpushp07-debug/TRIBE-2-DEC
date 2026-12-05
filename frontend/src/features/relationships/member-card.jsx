// The shown card on /u/:handle (mirrors the `member-card-shown` block of mobile card-screen.tsx).
import { clsx as cn } from "clsx";

import { AvatarImage } from "../profile/avatar";
import { TEXT_FIELDS } from "../profile/logic";
import { t } from "../../i18n";

export function MemberCard({ card }) {
  const f = card.fields;
  return (
    <section data-testid="member-card-shown" aria-label={t("profile.card.label")}
      className="tr-bg-surface tr-bd-hairline flex flex-col gap-3 rounded-[var(--radius-card)] border p-4">
      <p className="tr-type-stamp tr-fg-stamp-ink">{t("profile.card.label")}</p>
      {f.avatar?.asset_id ? <AvatarImage testId="member-card-photo" assetId={f.avatar.asset_id} size={64} /> : null}
      {TEXT_FIELDS.filter((k) => f[k]).map((k) => (
        <div key={k} data-testid={`member-card-field-${k}`} className="flex flex-col gap-0.5">
          <p className="tr-type-meta tr-fg-text-muted">{t(`profile.field.${k}`)}</p>
          <p className={cn(k === "display_name" ? "tr-type-title" : "tr-type-ui", "tr-fg-text-primary break-words")}>{String(f[k])}</p>
        </div>
      ))}
    </section>
  );
}
