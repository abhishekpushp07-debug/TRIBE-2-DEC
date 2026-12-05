// Tribe 18 P1/P2 (REQ-18w-1, mirrors mobile features/relationships/card-screen.tsx): another member's card at
// /u/:handle, rendered from the card endpoint (the policy decides what shows, never the app). More → Block, with a
// confirm that says what block does; More → Mute opens the duration choice; Unmute shows while I have them muted.
import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import { getCard } from "./api";
import { CardMenu } from "./card-menu";
import { cardState } from "./logic";
import { Loading, Page } from "../auth/manage";
import { Button, ErrorText } from "../auth/ui";
import { useAuth } from "../auth/session";
import { MemberCard } from "./member-card";
import { t } from "../../i18n";

/** The card for this account and handle: { status: loading | shown | unavailable | error, card }. A reload keeps the
 * last answer on screen until the next one arrives (as the Expo query does on invalidate). */
function useCard(account, handle) {
  const [q, setQ] = useState({ key: null, status: "loading", card: null });
  const [tick, setTick] = useState(0);
  const key = `${account}/${handle}`;
  useEffect(() => {
    if (!account || !handle) return undefined;
    let alive = true;
    void getCard(handle).then((r) => {
      if (!alive) return;
      const s = cardState(r);
      setQ({ key, status: s, card: s === "shown" ? r.data : null });
    });
    return () => { alive = false; };
  }, [account, handle, key, tick]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { ...(q.key === key ? q : { status: "loading", card: null }), reload };
}

export function MemberCardScreen() {
  const { handle = "" } = useParams();
  const account = useAuth().account?.id ?? "";
  const q = useCard(account, handle);
  return (
    <Page testId="member-card" title={t("relationships.card.title")}>
      <CardMenu key={`${account}/${handle}`} handle={handle} serverMuted={!!q.card?.muted} onChanged={q.reload} />
      {q.status === "loading" ? <Loading testId="member-card-loading" /> : null}
      {q.status === "error" ? (
        <div className="flex flex-col gap-2">
          <ErrorText testId="member-card-error" text={t("relationships.card.failed")} />
          <Button testId="member-card-retry-button" label={t("profile.retry")} onClick={q.reload} />
        </div>
      ) : null}
      {q.status === "unavailable" ? (
        <p data-testid="member-card-unavailable" className="tr-type-ui tr-fg-text-muted">{t("relationships.card.unavailable")}</p>
      ) : null}
      {q.card ? <MemberCard card={q.card} /> : null}
    </Page>
  );
}
