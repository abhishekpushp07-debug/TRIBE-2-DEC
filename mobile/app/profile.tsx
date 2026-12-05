import { View } from "react-native";

import { useColors } from "@/src/design";
import { AccountSection } from "@/src/features/auth/account-section";
import { useAuth } from "@/src/features/auth/session";
import { ToolsRow } from "@/src/features/aitools-link/tools-row";
import { ProfileRows } from "@/src/features/profile/rows";
import { BlockedRow } from "@/src/features/relationships/blocked-row";
import { StackedScreen } from "@/src/shell/screens";

export default function Screen() {
  const c = useColors();
  const auth = useAuth();
  if (auth.status === "signed_in") {
    return (
      <View testID="screen-profile" style={{ flex: 1, backgroundColor: c.ground }}>
        <ProfileRows />
        <BlockedRow />
        <AccountSection />
        <ToolsRow />
      </View>
    );
  }
  return <><StackedScreen id="profile" /><ToolsRow /></>;
}
