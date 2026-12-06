// Tribe 20 P3b (REQ-20w-5, mirrors mobile features/safety/legal-panel.tsx): the legal instruction panel on the case
// page, inline (never an overlay): instruction, authority, received and due times in IST as the server sent them, a
// live countdown and the 50%/80% escalation banners. The reference is fetched only on request, with purpose `legal`,
// and kept in this component's memory only (no cache, no storage).
import { clsx as cn } from "clsx";
import { useEffect, useState } from "react";

import { CARD } from "./case-parts";
import { readEvidence } from "./console-api";
import { countdown } from "./console-logic";
import { escalation, legalView } from "./legal-logic";
import { Button } from "../auth/ui";
import { t, tMaybe } from "../../i18n";

export function LegalPanel({ data }) {
  const [now, setNow] = useState(() => Date.now());
  const [ref, setRef] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const h = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(h);
  }, []);
  if (!data.legal) return null;
  const v = legalView(data.legal, data.due_at_ist);
  const esc = escalation(data.legal.received_at, data.due_at, now);
  const cd = countdown(data.due_at, now);
  async function showReference() {
    setBusy(true);
    const r = await readEvidence(data.case_id, "legal");
    setBusy(false);
    if (r.ok && r.data.instruction) setRef(r.data.instruction.reference);
  }
  return (
    <div data-testid="moderation-legal" className="flex flex-col gap-2">
      {esc ? (
        <div data-testid={`moderation-legal-banner-${esc}`} role="alert" className={cn(CARD, esc === "p80" ? "tr-bd-danger" : "tr-bd-accent")}>
          <p className={cn("tr-type-ui-strong", esc === "p80" ? "tr-fg-danger" : "tr-fg-text-primary")}>{t(esc === "p80" ? "safety.legal.banner80" : "safety.legal.banner50")}</p>
        </div>
      ) : null}
      <section className={CARD}>
        <h2 data-testid="moderation-legal-instruction" className="tr-type-title tr-fg-text-primary">{tMaybe(v.instructionKey, data.legal.instruction)}</h2>
        <p data-testid="moderation-legal-authority" className="tr-type-ui tr-fg-text-secondary">{tMaybe(v.authorityKey, data.legal.authority)} · {tMaybe(v.stateKey, data.legal.state)}</p>
        <p data-testid="moderation-legal-received" className="tr-type-meta tr-fg-text-muted">{t("safety.legal.received").replace("{time}", v.received)}</p>
        <p data-testid="moderation-legal-due" className="tr-type-meta tr-fg-text-muted">{t("safety.legal.due").replace("{time}", v.due)}</p>
        <p data-testid="moderation-legal-countdown" aria-live="polite" className={cn("tr-type-ui-strong tabular-nums", cd.overdue ? "tr-fg-danger" : "tr-fg-accent")}>
          {cd.overdue ? t("safety.console.overdue").replace("{time}", cd.text) : t("safety.console.dueIn").replace("{time}", cd.text)}
        </p>
        {ref ? <p data-testid="moderation-legal-reference" className="tr-type-ui tr-fg-text-primary break-words">{ref}</p> : (
          <Button testId="moderation-legal-reference-button" label={t("safety.legal.showReference")} busy={busy} onClick={showReference} />
        )}
      </section>
    </div>
  );
}
