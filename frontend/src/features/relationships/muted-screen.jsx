// Tribe 18 P2 (REQ-18w-2, mirrors mobile features/relationships/muted-screen.tsx): Profile → Muted accounts. Only my
// own mutes, each with the time left and Unmute; empty, loading and error states; more pages by cursor. Expiry is the
// server's (read time).
import { useState } from "react";

import { listMuted, unmute } from "./api";
import { ListStates, MoreButton, Row } from "./list-parts";
import { mergePages, timeLeft } from "./logic";
import { usePages } from "./use-pages";
import { Page, Small } from "../auth/manage";
import { ErrorText } from "../auth/ui";
import { useAuth } from "../auth/session";
import { t } from "../../i18n";

function leftText(seconds) {
  const l = timeLeft(seconds);
  return t(l.key).replace("{n}", String(l.n));
}

export function MutedAccountsScreen() {
  const account = useAuth().account?.id ?? "";
  const list = usePages(listMuted, "mutes", account);
  const [removed, setRemoved] = useState(new Set());
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);
  const rows = mergePages(list.pages, removed);

  async function onUnmute(handle) {
    setBusy(handle);
    setErr(null);
    const r = await unmute(handle);
    setBusy(null);
    if (!r.ok && r.problem.status !== 404) return setErr(t("relationships.unmuteFailed"));
    setRemoved((s) => new Set([...s, handle])); // 404: already gone (another device); either way it is not muted
  }

  return (
    <Page testId="muted-accounts" title={t("relationships.mutedAccounts")}>
      <p className="tr-type-meta tr-fg-text-muted">{t("relationships.mutedAccounts.note")}</p>
      <ListStates id="muted-accounts" list={list} rows={rows} failedKey="relationships.mutedAccounts.failed" emptyKey="relationships.mutedAccounts.empty">
        {rows.map((b, i) => (
          <Row key={b.handle} testId={`muted-row-${b.handle}`} first={i === 0}>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="tr-type-ui tr-fg-text-primary truncate">{b.handle}</span>
              <span data-testid={`muted-left-${b.handle}`} className="tr-type-meta tr-fg-text-muted">{leftText(b.seconds_left)}</span>
            </div>
            <Small testId={`muted-unmute-${b.handle}`} label={t("relationships.unmute")} busy={busy === b.handle} onClick={() => onUnmute(b.handle)} />
          </Row>
        ))}
      </ListStates>
      <ErrorText testId="muted-accounts-unblock-error" text={err} />
      <MoreButton id="muted-accounts" list={list} />
    </Page>
  );
}
