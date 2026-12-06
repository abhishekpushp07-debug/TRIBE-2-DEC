// Tribe 18 P3c (CS-024): Welcome after the erase. Once the erase starts every session is revoked, so the next call
// gets a 401 and the T9-R1 path signs this device out (cache cleared, back to Welcome). If the remembered deletion
// date has passed, Welcome says so, neutrally. It never offers to restore the old account.
import { useEffect, useState } from "react";
import { Text } from "react-native";

import { type, useColors } from "@/src/design";
import { t } from "@/src/i18n";

import { remembered } from "./api";
import { closedNote } from "./logic";

export function ClosedNote() {
  const c = useColors();
  const [show, setShow] = useState(false);
  useEffect(() => {
    void remembered().then((iso) => setShow(closedNote(iso, Date.now())));
  }, []);
  if (!show) return null;
  return <Text testID="welcome-account-closed" accessibilityRole="alert" style={[type.ui, { color: c.textSecondary }]}>{t("account.closed")}</Text>;
}
