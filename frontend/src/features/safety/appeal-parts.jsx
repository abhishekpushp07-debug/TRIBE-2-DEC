// The parts of the appeal case page (mirrors Original, Decide and Confirm in mobile appeal-case-screen.tsx): lane A
// with a live countdown, the original decision, the evidence snapshot taken at the decision, the member's
// statement; then Uphold or Reverse with a reason (both lists from the server vocab), a note and a confirm step.
import { clsx as cn } from "clsx";
import { useEffect, useState } from "react";

import { appealReady, istDate, snapshotFields } from "./appeal-logic";
import { Chip } from "./case-actions";
import { CARD } from "./case-parts";
import { countdown } from "./console-logic";
import { NOTE_MAX, noteLength } from "./logic";
import { NOTICE_LOCALE } from "./notices-screen";
import { Button, ErrorText } from "../auth/ui";
import { t, tMaybe } from "../../i18n";

const H2 = "tr-type-ui-strong tr-fg-text-primary";

export function Original({ data }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const h = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(h);
  }, []);
  const cd = countdown(data.due_at, now);
  const o = data.original;
  const snap = snapshotFields(data.evidence.fields);
  return (
    <>
      <section className={CARD}>
        <div className="flex items-center justify-between gap-2">
          <p data-testid="moderation-appeal-lane" className="tr-type-title tr-fg-text-primary">A</p>
          <p data-testid="moderation-appeal-countdown" aria-live="polite" className={cn("tr-type-ui-strong tabular-nums", cd.overdue ? "tr-fg-danger" : "tr-fg-accent")}>
            {cd.overdue ? t("safety.console.overdue").replace("{time}", cd.text) : t("safety.console.dueIn").replace("{time}", cd.text)}
          </p>
        </div>
        {data.lead_only ? <p data-testid="moderation-appeal-lead-only" className="tr-type-meta tr-fg-danger">{t("safety.appeal.leadOnly")}</p> : null}
      </section>
      <h2 className={H2}>{t("safety.appeal.original")}</h2>
      <section data-testid="moderation-appeal-original" className={CARD}>
        <p data-testid="moderation-appeal-original-action" className={H2}>
          {tMaybe(`safety.console.action.${o.action}`, o.action)}{o.fields.length ? ` · ${o.fields.map((f) => tMaybe(`profile.field.${f}`, f)).join(", ")}` : ""}
        </p>
        <p data-testid="moderation-appeal-original-reason" className="tr-type-ui tr-fg-text-secondary">
          {t("safety.console.reasonIs").replace("{reason}", tMaybe(`safety.console.reasonCode.${o.reason_code}`, o.reason_code))}
        </p>
        <p data-testid="moderation-appeal-original-date" className="tr-type-meta tr-fg-text-muted">{istDate(o.decided_at, NOTICE_LOCALE, true)}</p>
      </section>
      <h2 className={H2}>{t("safety.appeal.snapshot")}</h2>
      <section data-testid="moderation-appeal-snapshot" className={CARD}>
        {snap.length ? snap.map((f) => (
          <div key={f.field} data-testid={`moderation-appeal-snapshot-${f.field}`}>
            <p className="tr-type-meta tr-fg-text-muted">{tMaybe(`profile.field.${f.field}`, f.field)}</p>
            <p className="tr-type-ui tr-fg-text-primary break-words">{f.value}</p>
          </div>
        )) : <p data-testid="moderation-appeal-snapshot-empty" className="tr-type-meta tr-fg-text-muted">{t("safety.console.subjectEmpty")}</p>}
        {data.evidence.avatar ? <p data-testid="moderation-appeal-snapshot-avatar" className="tr-type-meta tr-fg-text-muted">{t("safety.appeal.hadPhoto")}</p> : null}
        {data.subject.changed_since_decision ? <p data-testid="moderation-appeal-changed" className="tr-type-meta tr-fg-text-secondary">{t("safety.appeal.changed")}</p> : null}
      </section>
      <h2 className={H2}>{t("safety.appeal.statement")}</h2>
      <section data-testid="moderation-appeal-statement" className={CARD}>
        <p className={cn("tr-type-ui whitespace-pre-wrap break-words", data.statement ? "tr-fg-text-primary" : "tr-fg-text-muted")}>{data.statement || t("safety.appeal.noStatement")}</p>
        <p className="tr-type-meta tr-fg-text-muted">{istDate(data.received_at, NOTICE_LOCALE, true)}</p>
      </section>
    </>
  );
}

export function Decide({ data, choice, setChoice, err, msg, onNext }) {
  const v = data.vocab;
  const n = noteLength(choice?.note ?? "");
  return (
    <section data-testid="moderation-appeal-decide" className={CARD}>
      <h2 className={H2}>{t("safety.appeal.decision")}</h2>
      <div className="flex flex-wrap gap-1">
        {v.decisions.map((d) => (
          <Chip key={d} testId={`moderation-appeal-decision-${d}`} label={tMaybe(`safety.appeal.decision.${d}`, d)} on={choice?.decision === d}
            onClick={() => setChoice({ decision: d, reason: choice?.reason ?? null, note: choice?.note ?? "" })} />
        ))}
      </div>
      {choice ? (
        <>
          <p className="tr-type-meta tr-fg-text-muted">{t("safety.console.reason")}</p>
          <div data-testid="moderation-appeal-reason-picker" role="group" aria-label={t("safety.console.reason")} className="flex flex-wrap gap-1">
            {v.reason_codes.map((r) => (
              <Chip key={r} testId={`moderation-appeal-reason-${r}`} label={tMaybe(`safety.console.reasonCode.${r}`, r)} on={choice.reason === r} onClick={() => setChoice({ ...choice, reason: r })} />
            ))}
          </div>
          <label htmlFor="moderation-appeal-note-input" className="tr-type-meta tr-fg-text-muted">{t("safety.console.note")}</label>
          <textarea id="moderation-appeal-note-input" data-testid="moderation-appeal-note-input" value={choice.note} maxLength={NOTE_MAX + 50}
            onChange={(e) => setChoice({ ...choice, note: e.target.value })} placeholder={t("safety.console.notePlaceholder")}
            className="tr-type-ui tr-fg-text-primary tr-bg-sunken min-h-[88px] rounded-[var(--radius-card)] p-4" />
          <p data-testid="moderation-appeal-note-counter" aria-live="polite" className={cn("tr-type-meta self-end", n > NOTE_MAX ? "tr-fg-danger" : "tr-fg-text-muted")}>{`${n}/${NOTE_MAX}`}</p>
        </>
      ) : null}
      {msg ? <p data-testid="moderation-appeal-conflict" role="alert" className="tr-type-ui-strong tr-fg-danger">{msg}</p> : null}
      <ErrorText testId="moderation-appeal-action-error" text={err} />
      <Button testId="moderation-appeal-next-button" label={t("safety.console.next")} primary disabled={!appealReady(choice, n, NOTE_MAX)} onClick={onNext} />
    </section>
  );
}

export function Confirm({ choice, busy, err, onConfirm, onBack }) {
  return (
    <section data-testid="moderation-appeal-confirm" role="alertdialog" aria-label={t("safety.appeal.confirmTitle")} className={cn(CARD, "tr-bd-accent")}>
      <h2 className={H2}>{t("safety.appeal.confirmTitle")}</h2>
      <p data-testid="moderation-appeal-confirm-decision" className="tr-type-ui tr-fg-text-primary">{tMaybe(`safety.appeal.decision.${choice.decision}`, choice.decision)}</p>
      <p data-testid="moderation-appeal-confirm-reason" className="tr-type-meta tr-fg-text-secondary">
        {t("safety.console.reasonIs").replace("{reason}", tMaybe(`safety.console.reasonCode.${choice.reason}`, choice.reason ?? ""))}
      </p>
      <ErrorText testId="moderation-appeal-confirm-error" text={err} />
      <Button testId="moderation-appeal-confirm-button" label={t("safety.console.confirm")} primary busy={busy} onClick={onConfirm} />
      <Button testId="moderation-appeal-confirm-back-button" label={t("safety.console.back")} onClick={onBack} />
    </section>
  );
}
