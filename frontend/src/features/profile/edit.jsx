// Tribe 17 P2 (REQ-17w-2/3, mirrors mobile edit-screen.tsx): Profile → Edit profile. Three fields, each with its own
// audience: Only me, Your campus (after verification), Public (a confirm step; unavailable with a reason while the
// account isn't eligible). Save sends the profile_rev last seen and only what changed. A 409 keeps every typed
// character and offers Reload. Messages come from problem codes, never from values.
import { useEffect, useState } from "react";

import { getMe, saveMe } from "./api";
import { PhotoRow } from "./photo";
import { Chip } from "./preview";
import { changes, FIELDS, kindAvailable, KINDS, MAX, messageKey, onConflict, onReload, onSaved, start } from "./logic";
import { Loading, Page, input } from "../auth/manage";
import { Button, ErrorText } from "../auth/ui";
import { t } from "../../i18n";

const KIND_LABEL = { owner: "profile.audience.owner", campus: "profile.audience.campus", public: "profile.audience.public" };
const card = "tr-bg-surface tr-bd-hairline flex flex-col gap-2 rounded-[var(--radius-card)] border p-4";

export function EditProfileScreen() {
  const [load, setLoad] = useState({ state: "loading" });
  const [s, setS] = useState(null);
  const [assented, setAssented] = useState(new Set());
  const [confirming, setConfirming] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [saved, setSaved] = useState(false);
  const fetchMe = () => {
    setLoad({ state: "loading" });
    void getMe().then((r) => {
      if (!r.ok) return setLoad({ state: "error" });
      setLoad({ state: "ok" });
      setS(start(r.data));
    });
  };
  useEffect(fetchMe, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (load.state === "error") {
    return (
      <Page testId="profile-edit" title={t("profile.edit")}>
        <ErrorText testId="profile-edit-load-error" text={t("profile.loadFailed")} />
        <Button testId="profile-edit-retry-button" label={t("profile.retry")} onClick={fetchMe} />
      </Page>
    );
  }
  if (!s) {
    return (
      <Page testId="profile-edit" title={t("profile.edit")}>
        <div data-testid="profile-edit-loading" className="flex flex-col items-center gap-2 py-6">
          <Loading testId="profile-edit-spinner" />
          <p className="tr-type-meta tr-fg-text-muted">{t("profile.loading")}</p>
        </div>
      </Page>
    );
  }

  const eligible = s.server.public_eligible === true;
  const setField = (f, patch) => {
    setSaved(false);
    setS((cur) => ({ ...cur, draft: { ...cur.draft, [f]: { ...cur.draft[f], ...patch } } }));
  };
  const pick = (f, k) => {
    if (!kindAvailable(k, eligible)) return;
    if (k === "public" && s.draft[f].audience !== "public") return setConfirming(f);
    setField(f, { audience: k });
  };
  const save = async () => {
    const body = changes(s.draft, s.server, assented);
    if (Object.keys(body).length === 0) return setSaved(true);
    setBusy(true);
    setMsg(null);
    const r = await saveMe(s.server.profile_rev, body);
    setBusy(false);
    if (r.ok) {
      setS(onSaved(r.data));
      setAssented(new Set());
      return setSaved(true);
    }
    if (r.problem.code === "profile_conflict") return setS(onConflict(s));
    setMsg(messageKey(r.problem));
  };
  const reload = async () => {
    setBusy(true);
    const r = await getMe();
    setBusy(false);
    if (!r.ok) return setMsg(messageKey(r.problem));
    setS(onReload(s, r.data));
  };

  return (
    <Page testId="profile-edit" title={t("profile.edit")}>
      {s.reloaded ? <p data-testid="profile-reloaded-note" className="tr-type-meta tr-fg-text-muted">{t("profile.reloaded")}</p> : null}
      {FIELDS.map((f) => (
        <section key={f} data-testid={`profile-field-${f}`} className={card} aria-labelledby={`profile-label-${f}`}>
          {f === "avatar" ? <p id={`profile-label-${f}`} className="tr-type-meta tr-fg-text-muted">{t(`profile.field.${f}`)}</p> : (
            <label id={`profile-label-${f}`} htmlFor={`profile-input-${f}`} className="tr-type-meta tr-fg-text-muted">{t(`profile.field.${f}`)}</label>
          )}
          {f === "avatar" ? (
            <PhotoRow server={s.server} onUpdated={(p) => setS((cur) => ({ ...cur, server: p }))} />
          ) : (
            <input id={`profile-input-${f}`} data-testid={`profile-input-${f}`} value={s.draft[f].value} maxLength={MAX[f] + 20}
              onChange={(e) => setField(f, { value: e.target.value })} className={`${input} min-h-11`} />
          )}
          {msg?.field === f ? <ErrorText testId={`profile-error-${f}`} text={t(msg.key)} /> : null}
          <p id={`profile-audience-label-${f}`} className="tr-type-meta tr-fg-text-muted">{t("profile.audience")}</p>
          <div role="group" aria-labelledby={`profile-audience-label-${f}`} className="flex flex-wrap gap-2">
            {KINDS.map((k) => (
              <Chip key={k} testId={`profile-audience-${f}-${k}`} label={t(KIND_LABEL[k])} on={s.draft[f].audience === k}
                disabled={!kindAvailable(k, eligible)} onClick={() => pick(f, k)} />
            ))}
          </div>
          {!eligible ? <p data-testid={`profile-public-unavailable-${f}`} className="tr-type-meta tr-fg-text-muted">{t("profile.public.unavailable")}</p> : null}
          {confirming === f ? (
            <div data-testid={`profile-public-confirm-${f}`} className="tr-bd-hairline flex flex-col gap-2 rounded-[var(--radius-card)] border-2 p-4">
              <p className="tr-type-ui tr-fg-text-primary font-medium">{t("profile.public.confirmTitle")}</p>
              <p className="tr-type-meta tr-fg-text-secondary">{t("profile.public.confirmBody")}</p>
              <Button testId={`profile-public-confirm-yes-${f}`} label={t("profile.public.confirm")} primary onClick={() => {
                setAssented(new Set([...assented, f]));
                setField(f, { audience: "public" });
                setConfirming(null);
              }} />
              <Button testId={`profile-public-confirm-no-${f}`} label={t("profile.public.cancel")} onClick={() => setConfirming(null)} />
            </div>
          ) : null}
        </section>
      ))}
      {msg && !msg.field ? <ErrorText testId="profile-save-error" text={t(msg.key)} /> : null}
      {saved ? <p data-testid="profile-saved-note" aria-live="polite" className="tr-type-meta tr-fg-accent">{t("profile.saved")}</p> : null}
      {s.conflict ? (
        <div data-testid="profile-conflict-prompt" role="alert" className="tr-bg-surface tr-bd-danger flex flex-col gap-2 rounded-[var(--radius-card)] border-2 p-4">
          <p className="tr-type-ui tr-fg-text-primary">{t("profile.conflict")}</p>
          <Button testId="profile-conflict-reload-button" label={t("profile.reload")} onClick={reload} busy={busy} />
        </div>
      ) : null}
      <Button testId="profile-save-button" label={t("profile.save")} primary busy={busy} disabled={s.conflict} onClick={save} />
    </Page>
  );
}
