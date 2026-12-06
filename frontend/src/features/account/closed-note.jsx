// Tribe 18 P3c (mirrors mobile features/account/closed-note.tsx): Welcome after the erase. Once the erase starts every
// session is revoked, so the next call gets a 401 and the T9-R1 path signs this browser out (state cleared, back to
// Welcome). If the remembered deletion date has passed, Welcome says so, neutrally. It never offers to restore.
import { useState } from "react";

import { remembered } from "./api";
import { closedNote } from "./logic";
import { t } from "../../i18n";

export function ClosedNote() {
  const [show] = useState(() => closedNote(remembered(), Date.now()));
  if (!show) return null;
  return <p data-testid="welcome-account-closed" role="alert" className="tr-type-ui tr-fg-text-secondary">{t("account.closed")}</p>;
}
