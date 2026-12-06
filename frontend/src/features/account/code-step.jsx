// The code step of Delete account (mirrors the `delete-account-code-step` block of mobile delete-screen.tsx): six
// digits, sent on the sixth or with the button; a failed code clears the field. Resend emails a new code.
import { clsx as cn } from "clsx";
import { useState } from "react";

import { digits } from "./logic";
import { Button, field } from "../auth/ui";
import { t } from "../../i18n";

export function CodeStep({ busy, invalid, onConfirm, onResend, onEdit }) {
  const [code, setCode] = useState("");
  async function send(v) {
    if (!(await onConfirm(v))) setCode("");
  }
  function onChange(v) {
    const d = digits(v);
    setCode(d);
    onEdit();
    if (d.length === 6) void send(d);
  }
  return (
    <form data-testid="delete-account-code-step" className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void send(code); }}>
      <h2 className="tr-type-ui-strong tr-fg-text-primary">{t("account.delete.codeTitle")}</h2>
      <p className="tr-type-meta tr-fg-text-muted">{t("account.delete.codeHint")}</p>
      <label htmlFor="delete-account-code-input" className="sr-only">{t("account.delete.codeLabel")}</label>
      <input id="delete-account-code-input" data-testid="delete-account-code-input" name="one-time-code" type="text" inputMode="numeric"
        autoComplete="one-time-code" autoFocus maxLength={12} placeholder="000000" value={code} readOnly={busy}
        aria-invalid={invalid || undefined} aria-describedby={invalid ? "delete-account-error" : undefined} onChange={(e) => onChange(e.target.value)}
        className={cn(field, "text-[24px] leading-8 tracking-[6px] tabular-nums", invalid ? "tr-bd-danger" : "tr-bd-hairline")} />
      <Button type="submit" testId="delete-account-code-submit-button" label={t("account.delete.confirm")} primary busy={busy} disabled={code.length !== 6} />
      <button type="button" data-testid="delete-account-resend-button" onClick={onResend}
        className="tr-press tr-type-ui tr-fg-accent inline-flex min-h-11 items-center self-start rounded-[var(--radius-control)] px-1">
        {t("account.delete.resend")}
      </button>
    </form>
  );
}
