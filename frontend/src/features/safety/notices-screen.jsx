// Tribe 20 P2b (REQ-20w-1, mirrors mobile features/safety/notices-screen.tsx): Profile → Account notices. Each
// restrictive decision about me: the action, the reason, the date and the "Appeal by" date in IST, then an Appeal
// form (a statement with a 1,000-character counter) or the appeal's status (Submitted, In review, Upheld, Reversed)
// with its date. Never who reported or decided. Loading, empty, error with Retry, Show more.
import { clsx as cn } from "clsx";
import { useCallback, useEffect, useState } from "react";

import { listNotices, submitAppeal } from "./appeal-api";
import { appealBy, appealResult, istDate, mergeNotices, nextKey, noticeView, STATEMENT_MAX, statementLength } from "./appeal-logic";
import { Loading, Page } from "../auth/manage";
import { newIdempotencyKey } from "../auth/retry";
import { useAuth } from "../auth/session";
import { Button, ErrorText } from "../auth/ui";
import { language, t, tMaybe } from "../../i18n";

export const NOTICE_LOCALE = language === "hi" ? "hi-IN" : "en-IN";

/** My notices for this account (the web stand-in for mobile's infinite query): the first page on open, Show more by
 * cursor, and a quiet reload that keeps the cards (and any typed statement) on screen until the answer arrives. */
export function useNotices() {
  const account = useAuth().account?.id ?? "";
  const [s, setS] = useState({ account: null, pages: [], next: null, status: "loading", fetching: false });
  const first = useCallback(async (quiet) => {
    if (!quiet) setS({ account, pages: [], next: null, status: "loading", fetching: false });
    const r = await listNotices(null);
    setS((p) => (r.ok ? { account, pages: [r.data.notices], next: r.data.next_cursor, status: "ok", fetching: false }
      : quiet ? p : { account, pages: [], next: null, status: "error", fetching: false }));
  }, [account]);
  useEffect(() => {
    if (account) void first(false);
  }, [account, first]);
  async function more() {
    if (!s.next || s.fetching) return;
    setS((p) => ({ ...p, fetching: true }));
    const r = await listNotices(s.next);
    setS((p) => (r.ok ? { ...p, pages: [...p.pages, r.data.notices], next: r.data.next_cursor, fetching: false } : { ...p, status: "error", fetching: false }));
  }
  const mine = s.account === account ? s : { pages: [], next: null, status: "loading", fetching: false };
  return { ...mine, rows: mergeNotices(mine.pages), more, retry: () => first(false), reload: () => first(true) };
}

export function NoticesScreen() {
  const q = useNotices();
  return (
    <Page testId="account-notices" title={t("safety.notices.title")}>
      <p className="tr-type-meta tr-fg-text-muted">{t("safety.notices.intro")}</p>
      {q.status === "loading" ? <Loading testId="account-notices-loading" /> : null}
      {q.status === "error" ? (
        <div className="flex flex-col gap-2">
          <ErrorText testId="account-notices-error" text={t("safety.notices.failed")} />
          <Button testId="account-notices-retry-button" label={t("profile.retry")} onClick={q.retry} />
        </div>
      ) : null}
      {q.status === "ok" && q.rows.length === 0 ? (
        <p data-testid="account-notices-empty" className="tr-type-ui tr-fg-text-muted">{t("safety.notices.empty")}</p>
      ) : null}
      {q.rows.map((n) => <NoticeCard key={n.decision_id} n={n} onChanged={q.reload} />)}
      {q.next && q.status !== "error" ? (
        <Button testId="account-notices-more-button" label={t("safety.notices.more")} busy={q.fetching} onClick={q.more} />
      ) : null}
    </Page>
  );
}

function NoticeCard({ n, onChanged }) {
  const [now] = useState(() => Date.now());
  const v = noticeView(n, now);
  const id = n.decision_id;
  return (
    <section data-testid={`notice-${id}`} className="tr-bg-surface tr-bd-hairline flex flex-col gap-1 rounded-[var(--radius-card)] border-2 p-4">
      <h2 data-testid={`notice-action-${id}`} className="tr-type-ui-strong tr-fg-text-primary">{tMaybe(v.actionKey, n.action)}</h2>
      <p data-testid={`notice-reason-${id}`} className="tr-type-ui tr-fg-text-secondary">
        {t("safety.notices.reason").replace("{reason}", tMaybe(v.reasonKey, n.reason_code))}
      </p>
      <p data-testid={`notice-date-${id}`} className="tr-type-meta tr-fg-text-muted">
        {t("safety.notices.date").replace("{date}", istDate(n.decided_at, NOTICE_LOCALE))}
      </p>
      {n.appeal ? (
        <p data-testid={`notice-status-${id}`} className={cn("tr-type-ui-strong", n.appeal.status === "reversed" ? "tr-fg-accent" : "tr-fg-text-primary")}>
          {t(v.statusKey ?? "safety.notices.status.submitted")} · {istDate(v.statusAt, NOTICE_LOCALE, true)}
        </p>
      ) : (
        <p data-testid={`notice-appeal-by-${id}`} className={cn("tr-type-meta", v.left ? "tr-fg-text-secondary" : "tr-fg-text-muted")}>
          {v.left ? t("safety.notices.appealBy").replace("{date}", appealBy(n.appeal_window_ends_at, NOTICE_LOCALE))
            .replace("{d}", String(v.left.days)).replace("{h}", String(v.left.hours)) : t("safety.notices.windowClosed")}
        </p>
      )}
      {v.canAppeal ? <AppealForm n={n} onChanged={onChanged} /> : null}
    </section>
  );
}

function AppealForm({ n, onChanged }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState(null);
  const [last, setLast] = useState(null);
  const len = statementLength(text);
  const id = n.decision_id;
  if (!open) return <Button testId={`notice-appeal-open-${id}`} label={t("safety.notices.appeal")} onClick={() => setOpen(true)} />;

  async function submit() {
    const k = nextKey(key, last, () => newIdempotencyKey()); // the same key after a retryable answer (REQ-168)
    setKey(k);
    setBusy(true);
    const r = await submitAppeal(id, text, k);
    setBusy(false);
    const res = appealResult(r.ok, r.ok ? 201 : r.problem.status, r.ok ? undefined : r.problem.code);
    setLast(res);
    if (res.kind === "done" || res.kind === "closed") await onChanged(); // the statement stays as typed
  }
  const msg = last && last.kind !== "done" ? t(last.key) : null;
  const inputId = `notice-appeal-input-${id}`;
  return (
    <div data-testid={`notice-appeal-form-${id}`} className="flex flex-col gap-1">
      <label htmlFor={inputId} className="tr-type-meta tr-fg-text-muted">{t("safety.notices.statement")}</label>
      <textarea id={inputId} data-testid={`notice-appeal-input-${id}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={STATEMENT_MAX + 100}
        placeholder={t("safety.notices.statementPlaceholder")} className="tr-type-ui tr-fg-text-primary tr-bg-sunken min-h-[88px] rounded-[var(--radius-card)] p-4" />
      <p data-testid={`notice-appeal-counter-${id}`} aria-live="polite" className={cn("tr-type-meta self-end", len > STATEMENT_MAX ? "tr-fg-danger" : "tr-fg-text-muted")}>
        {`${len}/${STATEMENT_MAX}`}
      </p>
      {msg ? <p data-testid={`notice-appeal-error-${id}`} role="alert" className="tr-type-ui tr-fg-danger">{msg}</p> : null}
      <Button testId={`notice-appeal-submit-${id}`} label={last?.kind === "retry" ? t("safety.notices.retrySubmit") : t("safety.notices.submit")}
        primary busy={busy} disabled={len > STATEMENT_MAX || last?.kind === "closed"} onClick={submit} />
    </div>
  );
}
