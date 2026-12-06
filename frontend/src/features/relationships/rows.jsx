// Tribe 18 P1/P2 (mirrors mobile features/relationships/blocked-row.tsx): the Profile entry points to Blocked accounts
// and Muted accounts, and (18w-b) Delete account, each shown while its flag is on. T19 P1b: My reports, always
// (reporting is never off).
import { Link } from "react-router-dom";

import { isOn, useFlags } from "../../flags";
import { t } from "../../i18n";

const ROWS = [
  { flag: "relationships.blocks", label: "relationships.blockedAccounts", to: "/blocked-accounts", testId: "profile-blocked-row" },
  { flag: "relationships.mutes", label: "relationships.mutedAccounts", to: "/muted-accounts", testId: "profile-muted-row" },
  { flag: null, label: "safety.mine.title", to: "/my-reports", testId: "profile-my-reports-row" }, // T19 P1b
  { flag: null, label: "safety.notices.title", to: "/account-notices", testId: "profile-account-notices-row" }, // T20 P2b
  { flag: "identity.erasure", label: "account.delete", to: "/delete-account", testId: "profile-delete-account-row" },
];

export function BlockedRow() {
  const flags = useFlags();
  const rows = ROWS.filter((r) => !r.flag || isOn(flags, r.flag));
  if (!rows.length) return null;
  return (
    <div data-testid="profile-relationship-rows" className="mx-auto w-full max-w-[680px] px-5 pt-4">
      <div className="tr-bg-surface tr-bd-hairline overflow-hidden rounded-[var(--radius-card)] border">
        {rows.map((r, i) => (
          <div key={r.to}>
            {i > 0 ? <div aria-hidden="true" className="tr-bg-hairline h-px" /> : null}
            <Link to={r.to} data-testid={r.testId} className="tr-press tr-hover tr-type-ui tr-fg-text-primary flex min-h-12 w-full items-center px-4">
              {t(r.label)}
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
