// Profile (mirrors mobile app/profile.tsx): signed in, the card rows, Blocked/Muted accounts (T18), the account section and the Tools row; signed out, the honest
// empty state with the Tools row at the foot of the screen.
import { AccountSection } from "../features/auth/account-section";
import { ProfileRows } from "../features/profile/rows";
import { BlockedRow } from "../features/relationships/rows";
import { ModerationRow } from "../features/safety/moderation-row";
import { NoticeInline } from "../features/safety/notice-inline";
import { useAuth } from "../features/auth/session";
import { ToolsRow } from "../features/aitools-link/tools-row";
import { stacked } from "../shell/registry";
import { EmptyState, useDocumentTitle } from "../shell/parts";
import { StackedHeader } from "../shell/title-bar";
import { t } from "../i18n";

export function ProfileScreen() {
  const auth = useAuth();
  useDocumentTitle(t("action.profile"));
  const signedIn = auth.status === "signed_in";
  return (
    <div data-testid="screen-profile" className="flex min-h-dvh flex-col">
      <StackedHeader id="profile" title={t("action.profile")} />
      <main className="flex flex-1 flex-col">
        {signedIn ? <><NoticeInline /><ProfileRows /><BlockedRow /><ModerationRow /><AccountSection /></> : (
          <div className="mx-auto w-full max-w-[680px] flex-1 px-4 pt-2">
            <EmptyState testId="profile-empty-state" icon={stacked.profile.icon} line1="empty.profile.1" line2="empty.profile.2" />
          </div>
        )}
        <ToolsRow />
      </main>
    </div>
  );
}
