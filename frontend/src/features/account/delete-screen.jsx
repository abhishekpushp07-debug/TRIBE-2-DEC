// Tribe 18 P3c (REQ-18w-3, mirrors mobile features/account/delete-screen.tsx): Profile → Delete account.
// - Explain what is deleted and what is kept, and why, then "Delete my account".
// - That first tries without a code: a sign-in on this browser under 10 minutes old is proof enough. Otherwise (403)
//   it emails a purpose-bound code and asks for it. The code can't be used to sign in.
// - Pending: the date and Cancel (DELETE ?rev=). A 409 means the erase began ("Deletion has already started"), unless
//   the server still says pending (another device moved the rev): then the status reloads.
import { useState } from "react";

import { cancelDeletion, requestDeletion, sendCode } from "./api";
import { LOCALE } from "./banner";
import { CodeStep } from "./code-step";
import { DELETED, deletionMessageKey, dueDate, KEPT, stepFor } from "./logic";
import { useDeletion } from "./store";
import { Group, Loading, Page } from "../auth/manage";
import { Button, ErrorText } from "../auth/ui";
import { t } from "../../i18n";

function List({ title, items, testId }) {
  return (
    <section data-testid={testId} className="flex flex-col gap-2">
      <h2 className="tr-type-ui-strong tr-fg-text-primary">{t(title)}</h2>
      <Group>
        {items.map((k, i) => (
          <li key={k}>
            {i > 0 ? <div aria-hidden="true" className="tr-bg-hairline h-px" /> : null}
            <p className="tr-type-ui tr-fg-text-secondary px-4 py-3">{t(k)}</p>
          </li>
        ))}
      </Group>
    </section>
  );
}

function Pending({ d, busy, onCancel }) {
  return (
    <section data-testid="delete-account-pending" className="tr-bg-surface tr-bd-hairline flex flex-col gap-4 rounded-[var(--radius-card)] border p-4">
      <h2 className="tr-type-title tr-fg-text-primary">{t("account.delete.pendingTitle")}</h2>
      <p data-testid="delete-account-pending-date" className="tr-type-ui tr-fg-text-secondary">
        {t("account.delete.pendingBody").replace("{date}", dueDate(d.effective_at, LOCALE))}
      </p>
      <Button testId="delete-account-cancel-button" label={t("account.delete.cancel")} primary busy={busy} onClick={onCancel} />
    </section>
  );
}

export function DeleteAccountScreen() {
  const q = useDeletion();
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [note, setNote] = useState(null);
  const step = stepFor(q.data, codeSent);
  const ok = q.status === "ok";

  async function emailCode(resend = false) {
    setErr(null);
    const r = await sendCode();
    if (!r.ok) return setErr(t(deletionMessageKey("code", r.problem)));
    setCodeSent(true);
    if (resend) setNote(t("account.delete.resent"));
  }

  async function start() {
    setBusy(true);
    setErr(null);
    setNote(null);
    const r = await requestDeletion();
    if (r.ok) q.settle(r.data);
    else if (r.problem.status === 403) await emailCode(); // no fresh sign-in here: confirm with the emailed code
    else setErr(t(deletionMessageKey("request", r.problem)));
    setBusy(false);
  }

  async function confirm(value) {
    if (busy || value.length !== 6) return false;
    setBusy(true);
    setErr(null);
    const r = await requestDeletion(value);
    setBusy(false);
    if (r.ok) {
      setCodeSent(false);
      q.settle(r.data);
      return true;
    }
    setErr(t(deletionMessageKey("request", r.problem)));
    return false;
  }

  async function cancel() {
    if (!q.data) return;
    setBusy(true);
    setErr(null);
    setNote(null);
    const r = await cancelDeletion(q.data.rev);
    setBusy(false);
    if (r.ok) {
      setNote(t("account.delete.cancelled"));
      return q.settle(r.data);
    }
    setErr(t(deletionMessageKey("cancel", r.problem)));
    if (r.problem.status === 409 && r.problem.state === "pending") await q.reload();
  }

  return (
    <Page testId="delete-account" title={t("account.delete")}>
      {q.status === "loading" ? <Loading testId="delete-account-loading" /> : null}
      {q.status === "error" ? (
        <div className="flex flex-col gap-2">
          <ErrorText testId="delete-account-status-error" text={t("account.delete.statusFailed")} />
          <Button testId="delete-account-retry-button" label={t("profile.retry")} onClick={q.reload} />
        </div>
      ) : null}
      {ok && step === "pending" ? <Pending d={q.data} busy={busy} onCancel={cancel} /> : null}
      {ok && step !== "pending" ? (
        <>
          <p data-testid="delete-account-intro" className="tr-type-body tr-fg-text-primary">{t("account.delete.intro")}</p>
          <List testId="delete-account-deleted" title="account.delete.goneTitle" items={DELETED} />
          <List testId="delete-account-kept" title="account.delete.keptTitle" items={KEPT} />
          <p className="tr-type-meta tr-fg-text-muted">{t("account.delete.otherDevices")}</p>
        </>
      ) : null}
      {ok && step === "explain" ? <Button testId="delete-account-confirm-button" label={t("account.delete.confirm")} primary busy={busy} onClick={start} /> : null}
      {ok && step === "code" ? <CodeStep busy={busy} invalid={!!err} onConfirm={confirm} onResend={() => emailCode(true)} onEdit={() => setErr(null)} /> : null}
      <ErrorText id="delete-account-error" testId="delete-account-error" text={err} />
      {note && !err ? <p data-testid="delete-account-note" role="status" className="tr-type-meta tr-fg-text-muted">{note}</p> : null}
    </Page>
  );
}
