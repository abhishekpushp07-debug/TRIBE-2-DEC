// Tribe 18 P1 (REQ-18w-2, mirrors mobile features/relationships/blocked-screen.tsx): Profile → Blocked accounts. Only
// the people I blocked, never who blocked me. Unblock per row; empty, loading and error states; more pages by cursor.
// T19 P1b: Report per row opens the report form under that row (a block never removes reporting).
import { useState } from "react";

import { listBlocked, unblock } from "./api";
import { ListStates, MoreButton, Row } from "./list-parts";
import { blockMessageKey, mergePages } from "./logic";
import { usePages } from "./use-pages";
import { ReportSheet } from "../safety/report-sheet";
import { Page, Small } from "../auth/manage";
import { ErrorText } from "../auth/ui";
import { useAuth } from "../auth/session";
import { t } from "../../i18n";

export function BlockedAccountsScreen() {
  const account = useAuth().account?.id ?? "";
  const list = usePages(listBlocked, "blocks", account);
  const [removed, setRemoved] = useState(new Set());
  const [busy, setBusy] = useState(null);
  const [reporting, setReporting] = useState(null);
  const [err, setErr] = useState(null);
  const rows = mergePages(list.pages, removed);

  async function onUnblock(handle) {
    setBusy(handle);
    setErr(null);
    const r = await unblock(handle);
    setBusy(null);
    if (!r.ok && r.problem.status !== 404) return setErr(t(blockMessageKey("unblock", r.problem.status)));
    setRemoved((s) => new Set([...s, handle])); // 404: already gone (another device); either way it is not blocked
  }

  return (
    <Page testId="blocked-accounts" title={t("relationships.blockedAccounts")}>
      <p className="tr-type-meta tr-fg-text-muted">{t("relationships.blockedAccounts.note")}</p>
      <ListStates id="blocked-accounts" list={list} rows={rows} failedKey="relationships.blockedAccounts.failed" emptyKey="relationships.blockedAccounts.empty">
        {rows.map((b, i) => (
          <Row key={b.handle} testId={`blocked-row-${b.handle}`} first={i === 0} below={reporting === b.handle ? (
            <div className="p-2"><ReportSheet testId={`blocked-report-sheet-${b.handle}`} handle={b.handle} onClose={() => setReporting(null)} /></div>
          ) : null}>
            <span className="tr-type-ui tr-fg-text-primary min-w-0 flex-1 truncate">{b.handle}</span>
            <Small testId={`blocked-report-${b.handle}`} label={t("safety.report")} onClick={() => setReporting(b.handle)} />
            <Small testId={`blocked-unblock-${b.handle}`} label={t("relationships.unblock")} busy={busy === b.handle} onClick={() => onUnblock(b.handle)} />
          </Row>
        ))}
      </ListStates>
      <ErrorText testId="blocked-accounts-unblock-error" text={err} />
      <MoreButton id="blocked-accounts" list={list} />
    </Page>
  );
}
