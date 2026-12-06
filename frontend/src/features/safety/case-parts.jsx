// The read-only parts of the claimed case (mirrors Header, Facts and Subject in mobile case-screen.tsx): severity and
// a live countdown, categories with counts, the reporters' notes, and the subject as shared beyond Owner. The
// subject's avatar comes through the staff read grant as a Blob and is shown from a memory-only object URL, revoked
// when the case is left and on sign-out (D-57): nothing goes to Web Storage, IndexedDB or the Cache API.
import { clsx as cn } from "clsx";
import { useEffect, useState } from "react";

import { caseAvatarBlob } from "./console-api";
import { countdown, subjectView } from "./console-logic";
import { Group } from "../auth/manage";
import { onLeave } from "../auth/session";
import { t, tMaybe } from "../../i18n";

export const CARD = "tr-bg-surface tr-bd-hairline flex flex-col gap-2 rounded-[var(--radius-card)] border-2 p-4";
const live = new Set();
onLeave(() => {
  for (const u of live) URL.revokeObjectURL(u);
  live.clear();
});

export function Header({ data }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const h = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(h);
  }, []);
  const cd = countdown(data.due_at, now);
  return (
    <section className={CARD}>
      <div className="flex items-center justify-between gap-2">
        <h2 data-testid="moderation-case-severity" className="tr-type-title tr-fg-text-primary">{data.severity}</h2>
        <p data-testid="moderation-case-countdown" aria-live="polite" className={cn("tr-type-ui-strong tabular-nums", cd.overdue ? "tr-fg-danger" : "tr-fg-accent")}>
          {cd.overdue ? t("safety.console.overdue").replace("{time}", cd.text) : t("safety.console.dueIn").replace("{time}", cd.text)}
        </p>
      </div>
      <p className="tr-type-meta tr-fg-text-muted">{t("safety.console.reports").replace("{n}", String(data.report_count))}</p>
    </section>
  );
}

export function Facts({ data }) {
  return (
    <>
      <h2 className="tr-type-ui-strong tr-fg-text-primary">{t("safety.console.categories")}</h2>
      <Group testId="moderation-case-categories">
        {Object.entries(data.categories).map(([k, n], i) => (
          <li key={k}>
            {i > 0 ? <div aria-hidden="true" className="tr-bg-hairline h-px" /> : null}
            <div data-testid={`moderation-case-category-${k}`} className="flex min-h-11 items-center gap-2 px-4">
              <span className="tr-type-ui tr-fg-text-primary flex-1">{tMaybe(`safety.category.${k}`, k)}</span>
              <span className="tr-type-ui-strong tr-fg-text-secondary">{n}</span>
            </div>
          </li>
        ))}
      </Group>
      <h2 className="tr-type-ui-strong tr-fg-text-primary">{t("safety.console.notes")}</h2>
      {data.notes.length ? data.notes.map((n, i) => (
        <div key={`${n.received_at}-${i}`} data-testid={`moderation-case-note-${i}`} className="tr-bg-sunken tr-bd-hairline flex flex-col gap-1 rounded-[var(--radius-card)] border-2 p-4">
          <p className="tr-type-meta tr-fg-text-muted">{tMaybe(`safety.category.${n.category}`, n.category)}</p>
          <p className="tr-type-ui tr-fg-text-primary whitespace-pre-wrap break-words">{n.note}</p>
        </div>
      )) : <p data-testid="moderation-case-no-notes" className="tr-type-meta tr-fg-text-muted">{t("safety.console.noNotes")}</p>}
    </>
  );
}

function useAvatarUrl(avatar) {
  const [url, setUrl] = useState(null);
  const asset = avatar?.assetId;
  const grant = avatar?.grant;
  useEffect(() => {
    if (!asset || !grant) return undefined;
    let made = null;
    let alive = true;
    void caseAvatarBlob(asset, grant).then((b) => {
      if (!alive || !b) return;
      made = URL.createObjectURL(b);
      live.add(made);
      setUrl(made);
    });
    return () => {
      alive = false;
      setUrl(null);
      if (made) {
        URL.revokeObjectURL(made);
        live.delete(made);
      }
    };
  }, [asset, grant]);
  return url;
}

export function Subject({ data }) {
  const s = subjectView(data.subject.fields);
  const url = useAvatarUrl(s.avatar);
  const box = "tr-bd-hairline size-16 shrink-0 rounded-full border";
  return (
    <>
      <h2 className="tr-type-ui-strong tr-fg-text-primary">{t("safety.console.subject")}</h2>
      <section data-testid="moderation-case-subject" className={cn(CARD, "flex-row items-start gap-4")}>
        {url ? <img data-testid="moderation-case-avatar" src={url} alt="" className={cn(box, "tr-bg-sunken object-cover")} />
          : <div data-testid="moderation-case-avatar-placeholder" className={cn(box, "tr-bg-sunken")} />}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {s.text.length ? s.text.map((f) => (
            <div key={f.field} data-testid={`moderation-case-field-${f.field}`}>
              <p className="tr-type-meta tr-fg-text-muted">{tMaybe(`profile.field.${f.field}`, f.field)}</p>
              <p className="tr-type-ui tr-fg-text-primary break-words">{f.value}</p>
            </div>
          )) : <p data-testid="moderation-case-subject-empty" className="tr-type-meta tr-fg-text-muted">{t("safety.console.subjectEmpty")}</p>}
        </div>
      </section>
    </>
  );
}
