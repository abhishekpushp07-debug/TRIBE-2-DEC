// Profile's account section (mirrors mobile account-section.tsx): the masked email and "Sign out", which returns
// to Welcome (REQ-12).
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { signOut, useAuth } from "./session";
import { Spinner } from "./ui";
import { isOn, useFlags } from "../../flags";
import { t } from "../../i18n";

export function AccountSection() {
  const navigate = useNavigate();
  const auth = useAuth();
  const flags = useFlags();
  const [busy, setBusy] = useState(false);
  if (auth.status !== "signed_in") return null;
  // 9w REQ-2 (mobile REQ-26): each row shows only while its flag is on
  const links = [
    isOn(flags, "identity.devices") ? { id: "devices", to: "/devices", label: t("profile.devices") } : null,
    isOn(flags, "identity.backup_email") ? { id: "methods", to: "/sign-in-methods", label: t("profile.methods") } : null,
  ].filter((x) => x !== null);

  const out = async () => {
    setBusy(true);
    await signOut();
    setBusy(false);
    navigate("/welcome", { replace: true });
  };

  return (
    <div data-testid="profile-account" className="mx-auto w-full max-w-[680px] px-5 pt-6">
      <div className="tr-bg-surface tr-bd-hairline overflow-hidden rounded-[var(--radius-card)] border">
        <div className="flex flex-col gap-0.5 px-4 py-3">
          <span className="tr-type-meta tr-fg-text-muted">{t("auth.account.signedInAs")}</span>
          <span data-testid="profile-masked-email" className="tr-type-ui tr-fg-text-primary break-all">{auth.account?.email_masked ?? ""}</span>
        </div>
        {links.map((l) => (
          <div key={l.id}>
            <div aria-hidden="true" className="tr-bg-hairline h-px" />
            <Link to={l.to} data-testid={`profile-${l.id}-row`} className="tr-press tr-hover tr-type-ui tr-fg-text-primary flex min-h-12 w-full items-center gap-2 px-4">
              {l.label}
            </Link>
          </div>
        ))}
        <div aria-hidden="true" className="tr-bg-hairline h-px" />
        <button type="button" data-testid="profile-sign-out-button" onClick={busy ? undefined : out} aria-busy={busy || undefined}
          className="tr-press tr-hover tr-type-ui tr-fg-danger flex min-h-12 w-full items-center gap-2 px-4 text-left">
          {busy ? <Spinner /> : null}
          {t("auth.signOut")}
        </button>
      </div>
    </div>
  );
}
