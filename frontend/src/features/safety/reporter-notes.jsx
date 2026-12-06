// Tribe 20 P1 (REQ-20w-3, mirrors mobile features/safety/reporter-notes.tsx): the case read carries only the note
// count. "Show reporter notes" makes the purpose-coded evidence read (`review`), which the server audits. The notes
// live in this component's state only: never cached, never in storage, and gone when the case page closes.
import { useState } from "react";

import { readEvidence } from "./console-api";
import { Button, ErrorText } from "../auth/ui";
import { t, tMaybe } from "../../i18n";

export function ReporterNotes({ caseId, count }) {
  const [notes, setNotes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function show() {
    setBusy(true);
    setError(null);
    const r = await readEvidence(caseId, "review");
    setBusy(false);
    if (r.ok) setNotes(r.data.notes);
    else setError(t(r.problem.status === 404 ? "safety.console.lost" : "safety.console.notesFailed"));
  }

  return (
    <section data-testid="moderation-reporter-notes" className="flex flex-col gap-2">
      <h2 className="tr-type-ui-strong tr-fg-text-primary">{t("safety.console.notes")}</h2>
      <p data-testid="moderation-note-count" className="tr-type-meta tr-fg-text-muted">
        {count ? t("safety.console.noteCount").replace("{n}", String(count)) : t("safety.console.noNotes")}
      </p>
      {count && notes === null ? <Button testId="moderation-show-notes-button" label={t("safety.console.showNotes")} busy={busy} onClick={show} /> : null}
      <ErrorText testId="moderation-notes-error" text={error} />
      {notes ? (
        <>
          {notes.map((n, i) => (
            <div key={`${n.received_at}-${i}`} data-testid={`moderation-case-note-${i}`} className="tr-bg-sunken tr-bd-hairline flex flex-col gap-1 rounded-[var(--radius-card)] border-2 p-4">
              <p className="tr-type-meta tr-fg-text-muted">{tMaybe(`safety.category.${n.category}`, n.category)}</p>
              <p className="tr-type-ui tr-fg-text-primary whitespace-pre-wrap break-words">{n.note}</p>
            </div>
          ))}
          <Button testId="moderation-hide-notes-button" label={t("safety.console.hideNotes")} onClick={() => setNotes(null)} />
        </>
      ) : null}
    </section>
  );
}
