// The choice and confirm parts of the claimed case (mirrors Chip, Actions and Confirm in mobile case-screen.tsx).
// The actions, reasons, clearable fields and lanes are ONLY those the server's `vocab` lists (D-79); a label comes
// from the strings when there is one, else the server's code as sent.
import { clsx as cn } from "clsx";

import { CARD } from "./case-parts";
import { ready } from "./console-logic";
import { NOTE_MAX, noteLength } from "./logic";
import { Button, ErrorText } from "../auth/ui";
import { t, tMaybe } from "../../i18n";

export function Chip({ testId, label, on, onClick }) {
  return (
    <button type="button" data-testid={testId} aria-pressed={on} onClick={onClick}
      className={cn("tr-press tr-hover tr-type-ui inline-flex min-h-11 items-center rounded-[var(--radius-card)] border-2 px-4 py-2",
        on ? "tr-bd-accent tr-fg-accent" : "tr-bd-hairline tr-fg-text-primary")}>
      {label}
    </button>
  );
}

function Pick({ testId, label, children }) {
  return (
    <>
      <p className="tr-type-meta tr-fg-text-muted">{label}</p>
      <div data-testid={testId} role="group" aria-label={label} className="flex flex-wrap gap-1">{children}</div>
    </>
  );
}

export function Actions({ data, choice, setChoice, err, msg, onNext }) {
  const v = data.vocab;
  const n = noteLength(choice?.note ?? "");
  const pick = (action) => setChoice({ action, reason: choice?.reason ?? null, lane: null, fields: [], note: choice?.note ?? "" });
  const toggle = (f) => setChoice({ ...choice, fields: choice.fields.includes(f) ? choice.fields.filter((x) => x !== f) : [...choice.fields, f] });
  return (
    <section data-testid="moderation-case-actions" className={CARD}>
      <h2 className="tr-type-ui-strong tr-fg-text-primary">{t("safety.console.actions")}</h2>
      <div className="flex flex-wrap gap-1">
        {v.actions.map((a) => <Chip key={a} testId={`moderation-action-${a}`} label={tMaybe(`safety.console.action.${a}`, a)} on={choice?.action === a} onClick={() => pick(a)} />)}
      </div>
      {choice?.action === "escalate" ? (
        <Pick testId="moderation-lane-picker" label={t("safety.console.lanePick")}>
          {v.escalate_lanes.map((l) => <Chip key={l} testId={`moderation-lane-${l}`} label={l} on={choice.lane === l} onClick={() => setChoice({ ...choice, lane: l })} />)}
        </Pick>
      ) : null}
      {choice?.action === "clear_fields" ? (
        <Pick testId="moderation-field-picker" label={t("safety.console.fieldsPick")}>
          {v.clearable_fields.map((f) => <Chip key={f} testId={`moderation-field-${f}`} label={tMaybe(`profile.field.${f}`, f)} on={choice.fields.includes(f)} onClick={() => toggle(f)} />)}
        </Pick>
      ) : null}
      {choice ? (
        <>
          <Pick testId="moderation-reason-picker" label={t("safety.console.reason")}>
            {v.reason_codes.map((r) => <Chip key={r} testId={`moderation-reason-${r}`} label={tMaybe(`safety.console.reasonCode.${r}`, r)} on={choice.reason === r} onClick={() => setChoice({ ...choice, reason: r })} />)}
          </Pick>
          <label htmlFor="moderation-note-input" className="tr-type-meta tr-fg-text-muted">{t("safety.console.note")}</label>
          <textarea id="moderation-note-input" data-testid="moderation-note-input" value={choice.note} maxLength={NOTE_MAX + 50}
            onChange={(e) => setChoice({ ...choice, note: e.target.value })} placeholder={t("safety.console.notePlaceholder")}
            className="tr-type-ui tr-fg-text-primary tr-bg-sunken min-h-[88px] rounded-[var(--radius-card)] p-4" />
          <p data-testid="moderation-note-counter" aria-live="polite" className={cn("tr-type-meta self-end", n > NOTE_MAX ? "tr-fg-danger" : "tr-fg-text-muted")}>{`${n}/${NOTE_MAX}`}</p>
        </>
      ) : null}
      {msg ? <p data-testid="moderation-case-conflict" role="alert" className="tr-type-ui-strong tr-fg-danger">{msg}</p> : null}
      <ErrorText testId="moderation-action-error" text={err} />
      <Button testId="moderation-next-button" label={t("safety.console.next")} primary disabled={!ready(choice, n, NOTE_MAX)} onClick={onNext} />
    </section>
  );
}

export function Confirm({ choice, busy, err, onConfirm, onBack }) {
  const detail = [choice.lane, ...choice.fields.map((f) => tMaybe(`profile.field.${f}`, f))].filter(Boolean).join(", ");
  return (
    <section data-testid="moderation-confirm" role="alertdialog" aria-label={t("safety.console.confirmTitle")} className={cn(CARD, "tr-bd-accent")}>
      <h2 className="tr-type-ui-strong tr-fg-text-primary">{t("safety.console.confirmTitle")}</h2>
      <p data-testid="moderation-confirm-action" className="tr-type-ui tr-fg-text-primary">
        {tMaybe(`safety.console.action.${choice.action}`, choice.action)}{detail ? ` · ${detail}` : ""}
      </p>
      <p data-testid="moderation-confirm-reason" className="tr-type-meta tr-fg-text-secondary">
        {t("safety.console.reasonIs").replace("{reason}", tMaybe(`safety.console.reasonCode.${choice.reason}`, choice.reason ?? ""))}
      </p>
      <ErrorText testId="moderation-confirm-error" text={err} />
      <Button testId="moderation-confirm-button" label={t("safety.console.confirm")} primary busy={busy} onClick={onConfirm} />
      <Button testId="moderation-confirm-back-button" label={t("safety.console.back")} onClick={onBack} />
    </section>
  );
}
