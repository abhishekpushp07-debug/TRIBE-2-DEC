// Tribe 17 P2 (REQ-17w-1, mirrors mobile features/profile/rows.tsx): Profile → Edit profile and Preview my card,
// with the photo and name on top; shown while profile.cards is on.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { getMe } from "./api";
import { AvatarImage } from "./avatar";
import { avatarId } from "./logic";
import { useAuth } from "../auth/session";
import { isOn, useFlags } from "../../flags";
import { t } from "../../i18n";

export function ProfileRows() {
  const flags = useFlags();
  const account = useAuth().account?.id ?? "";
  const on = isOn(flags, "profile.cards");
  const [me, setMe] = useState(null);
  useEffect(() => {
    if (!on || !account) return undefined;
    let alive = true;
    void getMe().then((r) => alive && setMe(r.ok ? r.data : null));
    return () => { alive = false; setMe(null); };
  }, [on, account]);
  if (!on) return null;
  const name = me?.fields.display_name?.value;
  const rows = [{ id: "edit", to: "/profile-edit", label: t("profile.edit") }, { id: "preview", to: "/profile-preview", label: t("profile.preview") }];
  return (
    <div data-testid="profile-card-rows" className="mx-auto flex w-full max-w-[680px] flex-col gap-4 px-5 pt-6">
      <div className="flex items-center gap-4">
        <AvatarImage testId="profile-tab-photo" assetId={avatarId(me?.fields.avatar?.value)} size={56} initial={typeof name === "string" ? name : ""} />
        {typeof name === "string" && name ? <p data-testid="profile-tab-name" className="tr-type-title tr-fg-text-primary break-words">{name}</p> : null}
      </div>
      <div className="tr-bg-surface tr-bd-hairline overflow-hidden rounded-[var(--radius-card)] border">
        {rows.map((r, i) => (
          <div key={r.id}>
            {i > 0 ? <div aria-hidden="true" className="tr-bg-hairline h-px" /> : null}
            <Link to={r.to} data-testid={`profile-${r.id}-row`} className="tr-press tr-hover tr-type-ui tr-fg-text-primary flex min-h-12 w-full items-center px-4">
              {r.label}
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
