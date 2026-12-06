// More on /u/:handle (mirrors mobile card-screen.tsx): Block behind a confirm with the Expo explanation, Mute with the
// four durations, or Unmute while muted; each shown while its flag is on. Cancel sends nothing.
// T19 P1b: More → Report opens the report form; reporting is always on, whatever the block state (so More always shows).
import { useEffect, useRef, useState } from "react";

import { block, mute, unmute } from "./api";
import { blockMessageKey, DURATIONS } from "./logic";
import { ReportSheet } from "../safety/report-sheet";
import { Button, ErrorText } from "../auth/ui";
import { isOn, useFlags } from "../../flags";
import { t } from "../../i18n";

function Prompt({ testId, title, body, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, []); // keyboard users land on the question they just opened
  return (
    <section ref={ref} tabIndex={-1} data-testid={testId} role="alertdialog" aria-label={title}
      className="tr-bg-surface tr-bd-hairline flex flex-col gap-2 rounded-[var(--radius-card)] border-2 p-4 outline-none">
      <h2 className="tr-type-ui-strong tr-fg-text-primary">{title}</h2>
      <p className="tr-type-meta tr-fg-text-secondary">{body}</p>
      {children}
    </section>
  );
}

export function CardMenu({ handle, serverMuted, onChanged }) {
  const flags = useFlags();
  const blocksOn = isOn(flags, "relationships.blocks");
  const mutesOn = isOn(flags, "relationships.mutes");
  const [open, setOpen] = useState(null); // null | "menu" | "confirm" | "mute"
  const [reporting, setReporting] = useState(false);
  const [mutedNow, setMutedNow] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(null);
  const [err, setErr] = useState(null);
  const isMuted = mutedNow ?? serverMuted;

  async function act(send, failKey, done) {
    setBusy(true);
    setErr(null);
    const r = await send();
    setBusy(false);
    const key = failKey(r);
    if (key) return setErr(t(key));
    setOpen(null);
    done();
    onChanged();
  }
  const onBlock = () => act(() => block(handle), (r) => (r.ok ? null : blockMessageKey("block", r.problem.status)), () => setNote(t("relationships.blocked")));
  const onMute = (d) => act(() => mute(handle, d), (r) => (r.ok ? null : r.problem.status === 404 ? "relationships.unavailable" : "relationships.muteFailed"),
    () => { setMutedNow(true); setNote(t("relationships.muted")); });
  const onUnmute = () => act(() => unmute(handle), (r) => (r.ok || r.problem.status === 404 ? null : "relationships.unmuteFailed"),
    () => { setMutedNow(false); setNote(t("relationships.unmuted")); });

  return (
    <>
      {reporting ? null : <div className="flex justify-end">
        <button type="button" data-testid="member-card-more-button" aria-expanded={open !== null} onClick={() => setOpen(open ? null : "menu")}
          className="tr-press tr-hover tr-bg-surface tr-bd-hairline tr-type-ui-strong tr-fg-text-primary inline-flex min-h-11 items-center rounded-[var(--radius-control)] border px-4">
          {t("relationships.more")}
        </button>
      </div>}
      {open ? (
        <div data-testid="member-card-menu" className="tr-bg-surface tr-bd-hairline flex flex-col gap-2 rounded-[var(--radius-card)] border p-4">
          {blocksOn ? <Button testId="member-card-block-button" label={t("relationships.block")} onClick={() => setOpen("confirm")} /> : null}
          {mutesOn && isMuted ? <Button testId="member-card-unmute-button" label={t("relationships.unmute")} busy={busy} onClick={onUnmute} /> : null}
          {mutesOn && !isMuted ? <Button testId="member-card-mute-button" label={t("relationships.mute")} onClick={() => setOpen("mute")} /> : null}
          <Button testId="member-card-report-button" label={t("safety.report")} onClick={() => { setOpen(null); setReporting(true); }} />
        </div>
      ) : null}
      {reporting ? <ReportSheet testId="member-card-report-sheet" handle={handle} onClose={() => setReporting(false)} /> : null}
      {open === "mute" ? (
        <Prompt testId="member-card-mute-sheet" title={t("relationships.mute.title")} body={t("relationships.mute.body")}>
          {DURATIONS.map((d) => <Button key={d} testId={`member-card-mute-${d}`} label={t(`relationships.mute.${d}`)} busy={busy} onClick={() => onMute(d)} />)}
          <Button testId="member-card-mute-cancel" label={t("relationships.confirm.no")} onClick={() => setOpen("menu")} />
        </Prompt>
      ) : null}
      {open === "confirm" ? (
        <Prompt testId="member-card-block-confirm" title={t("relationships.confirm.title")} body={t("relationships.confirm.body")}>
          <Button testId="member-card-block-confirm-yes" label={t("relationships.confirm.yes")} primary busy={busy} onClick={onBlock} />
          <Button testId="member-card-block-confirm-no" label={t("relationships.confirm.no")} onClick={() => setOpen("menu")} />
        </Prompt>
      ) : null}
      <ErrorText testId="member-card-block-error" text={err} />
      {note ? <p data-testid="member-card-blocked-note" role="status" className="tr-type-meta tr-fg-accent">{note}</p> : null}
    </>
  );
}
