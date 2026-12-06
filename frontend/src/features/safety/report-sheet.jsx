// Tribe 19 P1b (REQ-19w-1, mirrors mobile features/safety/report-sheet.tsx): the report form, opened from More →
// Report on a member's card and from a row in Blocked accounts. Category list, an optional note with a counter,
// Submit; then a neutral thanks with the receipt reference. A refusal keeps the category and the note as typed.
import { clsx as cn } from "clsx";
import { useState } from "react";

import { report } from "./api";
import { CATEGORIES, NOTE_MAX, noteLength, receiptRef, reportMessageKey } from "./logic";
import { Button, ErrorText } from "../auth/ui";
import { t } from "../../i18n";

const BOX = "tr-bg-surface tr-bd-hairline flex flex-col gap-2 rounded-[var(--radius-card)] border-2 p-4";

export function ReportSheet({ testId, handle, onClose }) {
  const [category, setCategory] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [done, setDone] = useState(null);
  const n = noteLength(note);
  const noteId = `${testId}-note-input`;

  async function onSubmit() {
    if (!category || n > NOTE_MAX || busy) return;
    setBusy(true);
    setErr(null);
    const r = await report(handle, category, note);
    setBusy(false);
    if (!r.ok) return setErr(t(reportMessageKey(r.problem.status, r.problem.code)));
    setDone(r.data.receipt_id); // My reports asks the server again whenever it opens
  }

  if (done) {
    return (
      <section data-testid={`${testId}-done`} role="alert" className={BOX}>
        <p data-testid={`${testId}-thanks`} className="tr-type-ui-strong tr-fg-text-primary">{t("safety.report.thanks")}</p>
        <p data-testid={`${testId}-receipt`} className="tr-type-meta tr-fg-text-secondary">{t("safety.report.reference").replace("{ref}", receiptRef(done))}</p>
        <Button testId={`${testId}-close-button`} label={t("action.close")} onClick={onClose} />
      </section>
    );
  }
  return (
    <section data-testid={testId} aria-label={t("safety.report.title")} className={BOX}>
      <h2 className="tr-type-ui-strong tr-fg-text-primary">{t("safety.report.title")}</h2>
      <p className="tr-type-meta tr-fg-text-secondary">{t("safety.report.body")}</p>
      <div role="radiogroup" aria-label={t("safety.report.title")} className="flex flex-col gap-1">
        {CATEGORIES.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={category === k} data-testid={`${testId}-category-${k}`} onClick={() => setCategory(k)}
            className={cn("tr-press tr-hover tr-type-ui flex min-h-11 items-center rounded-[var(--radius-card)] border-2 px-4 py-2 text-left",
              category === k ? "tr-bd-accent tr-fg-accent" : "tr-bd-hairline tr-fg-text-primary")}>
            {t(`safety.category.${k}`)}
          </button>
        ))}
      </div>
      <label htmlFor={noteId} className="tr-type-meta tr-fg-text-muted">{t("safety.report.note")}</label>
      <textarea id={noteId} data-testid={`${testId}-note-input`} value={note} maxLength={NOTE_MAX + 50} onChange={(e) => setNote(e.target.value)}
        placeholder={t("safety.report.notePlaceholder")}
        className="tr-type-ui tr-fg-text-primary tr-bg-sunken min-h-24 rounded-[var(--radius-card)] p-4" />
      <p data-testid={`${testId}-note-counter`} aria-live="polite" className={cn("tr-type-meta self-end", n > NOTE_MAX ? "tr-fg-danger" : "tr-fg-text-muted")}>
        {`${n}/${NOTE_MAX}`}
      </p>
      <ErrorText testId={`${testId}-error`} text={err} />
      <Button testId={`${testId}-submit-button`} label={t("safety.report.submit")} primary busy={busy} disabled={!category || n > NOTE_MAX} onClick={onSubmit} />
      <Button testId={`${testId}-cancel-button`} label={t("relationships.confirm.no")} onClick={onClose} />
    </section>
  );
}
