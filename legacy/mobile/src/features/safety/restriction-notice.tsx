// Tribe 21 P4b (CS-139, REQ-199, JRN-135): the inline notice on a blocked write screen (Edit profile, the photo,
// block and mute). It shows the capability and the until before the attempt when my notices already say so, and
// always after a `403 restricted` answer. Inline in the column, never an overlay; it links to Account notices. It
// never claims the write went through, and `safety.report` never shows it.
import { useState } from "react";

import { mergeNotices } from "./appeal-logic";
import { useNotices } from "./notices-screen";
import { RestrictionBanner } from "./restriction-banner";
import { activeFor, noticeFor, type Refusal } from "./restriction-logic";

export function RestrictionNotice({ capability, refusal, testID = "restriction-notice" }: {
  capability: string; refusal: Refusal | null; testID?: string;
}) {
  const q = useNotices();
  const [now] = useState(() => Date.now()); // fresh on every visit (the screen remounts)
  const read = activeFor(mergeNotices((q.data?.pages ?? []).map((p) => p.notices)) as never, capability, now);
  return <RestrictionBanner notice={noticeFor(refusal, read)} testID={testID} />;
}
