// Tribe 19 P1b (REQ-19w-2, mirrors mobile features/safety/my-reports-screen.tsx): Profile → My reports. My own
// receipts only: the status (Received, In review, Reviewed) and the date, never who was reported or what was done.
// Loading, empty, error with Retry, Show more.
import { listMine } from "./api";
import { mergeReports, receiptRef, STATE_KEY } from "./logic";
import { ListStates, MoreButton, Row } from "../relationships/list-parts";
import { usePages } from "../relationships/use-pages";
import { Page } from "../auth/manage";
import { useAuth } from "../auth/session";
import { language, t } from "../../i18n";

const date = (iso) => new Date(iso).toLocaleDateString(language === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric" });

export function MyReportsScreen() {
  const account = useAuth().account?.id ?? "";
  const list = usePages(listMine, "reports", account);
  const rows = mergeReports(list.pages);
  return (
    <Page testId="my-reports" title={t("safety.mine.title")}>
      <p className="tr-type-meta tr-fg-text-muted">{t("safety.mine.note")}</p>
      <ListStates id="my-reports" list={list} rows={rows} failedKey="safety.mine.failed" emptyKey="safety.mine.empty">
        {rows.map((r, i) => (
          <Row key={r.receipt_id} testId={`my-report-${r.receipt_id}`} first={i === 0}>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span data-testid={`my-report-state-${r.receipt_id}`} className="tr-type-ui-strong tr-fg-text-primary">{t(STATE_KEY[r.state] ?? STATE_KEY.received)}</span>
              <span className="tr-type-meta tr-fg-text-muted">{t("safety.report.reference").replace("{ref}", receiptRef(r.receipt_id))}</span>
            </div>
            <span data-testid={`my-report-date-${r.receipt_id}`} className="tr-type-meta tr-fg-text-secondary">{date(r.received_at)}</span>
          </Row>
        ))}
      </ListStates>
      <MoreButton id="my-reports" list={list} label={t("safety.mine.more")} />
    </Page>
  );
}
