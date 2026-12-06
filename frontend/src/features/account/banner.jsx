// Tribe 18 P3c (REQ-18w-4, mirrors mobile features/account/banner.tsx): the pending banner. A sign-in during the grace
// period shows it, with Cancel; signing in never cancels a deletion by itself; only a tap on Cancel does. T18-R2 (the
// T12 DeprecationFrame pattern): an inline strip at the top of the page flow that pushes everything down and never
// covers content. Under the deprecation notice the two stack. Not on Delete account itself, whose pending card has the
// same Cancel (as on Expo, where that screen has no banner).
import { useState } from "react";
import { useLocation } from "react-router-dom";

import { cancelDeletion } from "./api";
import { deletionMessageKey, dueDate } from "./logic";
import { useDeletion } from "./store";
import { useAuth } from "../auth/session";
import { Small } from "../auth/manage";
import { ErrorText } from "../auth/ui";
import { isOn, useFlags } from "../../flags";
import { language, t } from "../../i18n";

export const LOCALE = language === "hi" ? "hi-IN" : "en-IN";

function Banner({ id, q }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  async function cancel() { // the member's own tap: a sign-in alone never cancels
    setBusy(true);
    setErr(null);
    const r = await cancelDeletion(q.data.rev);
    setBusy(false);
    if (r.ok) return q.settle(r.data);
    setErr(t(deletionMessageKey("cancel", r.problem)));
    if (r.problem.status === 409 && r.problem.state === "pending") await q.reload();
  }
  return (
    <div className="flex flex-col gap-1">
      <div data-testid={`${id}-deletion-banner`} role="alert" className="tr-bg-surface tr-bd-danger flex flex-wrap items-center gap-2 rounded-[var(--radius-card)] border p-3">
        <p data-testid={`${id}-deletion-banner-text`} className="tr-type-ui tr-fg-text-primary min-w-0 flex-1">
          {t("account.delete.banner").replace("{date}", dueDate(q.data.effective_at, LOCALE))}
        </p>
        <Small testId={`${id}-deletion-banner-cancel-button`} label={t("account.delete.cancel")} busy={busy} onClick={cancel} />
      </div>
      <ErrorText testId={`${id}-deletion-banner-error`} text={err} />
    </div>
  );
}

/** Around every routed page (inside the T12 DeprecationFrame). The children never remount when the strip appears. */
export function DeletionFrame({ children }) {
  const { pathname } = useLocation();
  const auth = useAuth();
  const flags = useFlags();
  const shown = auth.status === "signed_in" && isOn(flags, "identity.erasure") && pathname !== "/delete-account";
  const q = useDeletion(shown);
  const pending = shown && q.data?.state === "pending";
  const id = pathname === "/profile" ? "profile" : "tabs";
  return (
    <>
      {pending ? (
        <div data-testid="tabs-deletion-slot" className="tr-bg-ground tr-bd-hairline border-b px-5 pb-2 pt-[calc(env(safe-area-inset-top)+8px)]">
          <div className="mx-auto w-full max-w-[680px]"><Banner id={id} q={q} /></div>
        </div>
      ) : null}
      {children}
    </>
  );
}
