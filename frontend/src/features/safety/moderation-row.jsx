// Tribe 19 P3b (REQ-19w-3, mirrors mobile features/safety/moderation-row.tsx): Profile → Moderation, only when
// `GET /api/v1/safety/staff/me` answers 200. A 404 (not staff, grant revoked, console off) hides the row silently:
// no error, no hint that a console exists. Asked again each time Profile opens, for this account only.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { staffMe } from "./console-api";
import { useAuth } from "../auth/session";
import { t } from "../../i18n";

export function useStaff() {
  const account = useAuth().account?.id ?? "";
  const [me, setMe] = useState({ account: null, data: null });
  useEffect(() => {
    if (!account) return undefined;
    let alive = true;
    void staffMe().then((r) => alive && setMe({ account, data: r.ok ? r.data : null })); // a 404 is "not staff", never an error
    return () => { alive = false; };
  }, [account]);
  return me.account === account ? me.data : null;
}

export function ModerationRow() {
  const me = useStaff();
  if (!me) return null;
  return (
    <div className="mx-auto w-full max-w-[680px] px-5 pt-4">
      <div className="tr-bg-surface tr-bd-hairline overflow-hidden rounded-[var(--radius-card)] border">
        <Link to="/moderation" data-testid="profile-moderation-row" className="tr-press tr-hover flex min-h-12 w-full items-center gap-2 px-4">
          <span className="tr-type-ui tr-fg-text-primary flex-1">{t("safety.console.title")}</span>
          <span data-testid="profile-moderation-role" className="tr-type-meta tr-fg-text-muted">
            {t(me.role === "lead" ? "safety.console.role.lead" : "safety.console.role.moderator")}
          </span>
        </Link>
      </div>
    </div>
  );
}
