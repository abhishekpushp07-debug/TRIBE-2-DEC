// Tribe 20 P2b (REQ-20w-2, mirrors mobile features/safety/notice-inline.tsx): the inline notice on my own Profile
// while a restriction is still open to appeal or under appeal. In the page flow (the deletion banner pattern), never
// an overlay, stacked under the T12 and deletion notices above it. Asked again on every Profile visit.
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { hasActiveNotice } from "./appeal-logic";
import { useNotices } from "./notices-screen";
import { Button } from "../auth/ui";
import { t } from "../../i18n";

export function NoticeInline() {
  const navigate = useNavigate();
  const q = useNotices();
  const [now] = useState(() => Date.now()); // fresh on every Profile visit (the page remounts)
  if (!hasActiveNotice(q.rows, now)) return null;
  return (
    <div className="mx-auto w-full max-w-[680px] px-5 pt-4">
      <div data-testid="profile-notice-inline" role="alert" className="tr-bg-surface tr-bd-accent flex flex-col gap-2 rounded-[var(--radius-card)] border-2 p-4">
        <p data-testid="profile-notice-inline-text" className="tr-type-ui tr-fg-text-primary">{t("safety.notices.inline")}</p>
        <Button testId="profile-notice-inline-open-button" label={t("safety.notices.open")} onClick={() => navigate("/account-notices")} />
      </div>
    </div>
  );
}
