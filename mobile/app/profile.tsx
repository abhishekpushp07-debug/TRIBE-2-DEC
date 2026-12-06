import { View } from "react-native";

import { gutter, layout, space, useColors } from "@/src/design";
import { DeletionBanner } from "@/src/features/account/banner";
import { AccountSection } from "@/src/features/auth/account-section";
import { useAuth } from "@/src/features/auth/session";
import { ToolsRow } from "@/src/features/aitools-link/tools-row";
import { ProfileRows } from "@/src/features/profile/rows";
import { BlockedRow } from "@/src/features/relationships/blocked-row";
import { ModerationRow } from "@/src/features/safety/moderation-row";
import { NoticeInline } from "@/src/features/safety/notice-inline";
import { StackedScreen } from "@/src/shell/screens";

export default function Screen() {
  const c = useColors();
  const auth = useAuth();
  if (auth.status === "signed_in") {
    return (
      <View testID="screen-profile" style={{ flex: 1, backgroundColor: c.ground }}>
        <DeletionBanner id="profile" style={{ width: "100%", maxWidth: layout.contentMax, alignSelf: "center", paddingHorizontal: gutter.form, paddingTop: space.m }} />
        <NoticeInline style={{ width: "100%", maxWidth: layout.contentMax, alignSelf: "center", paddingHorizontal: gutter.form, paddingTop: space.m }} />
        <ProfileRows />
        <BlockedRow />
        <ModerationRow />
        <AccountSection />
        <ToolsRow />
      </View>
    );
  }
  return <><StackedScreen id="profile" /><ToolsRow /></>;
}
