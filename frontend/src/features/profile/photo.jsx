// Tribe 17 P3 (REQ-17w-5, mirrors mobile photo-row.tsx): choose a photo (a file input on the web), the upload steps,
// the result, and Remove. On any failure the current photo stays and the message says so.
import { useRef, useState } from "react";

import { removeAvatar, uploadAvatar } from "./api";
import { AvatarImage } from "./avatar";
import { avatarId, photoMessageKey } from "./logic";
import { Button, ErrorText } from "../auth/ui";
import { t } from "../../i18n";

const TYPES = ["image/jpeg", "image/png", "image/webp"];

export function PhotoRow({ server, onUpdated }) {
  const [step, setStep] = useState("idle");
  const [err, setErr] = useState(null);
  const [note, setNote] = useState(null);
  const input = useRef(null);
  const current = avatarId(server.fields.avatar?.value);
  const busy = step === "uploading" || step === "checking";

  const picked = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // the same file can be picked again
    if (!file) return;
    setErr(null);
    setNote(null);
    const r = await uploadAvatar(file, TYPES.includes(file.type) ? file.type : "image/jpeg", server.profile_rev, setStep);
    if (r.ok) {
      setStep("done");
      setNote("profile.photo.done");
      return onUpdated(r.data);
    }
    setStep("failed");
    setErr(photoMessageKey(r.problem));
  };
  const remove = async () => {
    setErr(null);
    setNote(null);
    const r = await removeAvatar(server.profile_rev);
    if (r.ok) {
      setNote("profile.photo.removed");
      return onUpdated(r.data);
    }
    setErr(photoMessageKey(r.problem));
  };
  const name = server.fields.display_name?.value;

  return (
    <div data-testid="profile-photo-row" aria-label={t("profile.photo")} role="group" className="flex flex-col gap-2">
      <div className="flex items-center gap-4">
        <AvatarImage testId="profile-photo-image" assetId={current} size={72} initial={typeof name === "string" ? name : ""} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {!current ? <p data-testid="profile-photo-none" className="tr-type-ui tr-fg-text-secondary">{t("profile.photo.none")}</p> : null}
          {busy ? (
            <p data-testid={`profile-photo-step-${step}`} aria-live="polite" className="tr-type-meta tr-fg-accent">
              {t(step === "uploading" ? "profile.photo.uploading" : "profile.photo.checking")}
            </p>
          ) : null}
          {note ? <p data-testid="profile-photo-note" aria-live="polite" className="tr-type-meta tr-fg-accent">{t(note)}</p> : null}
          <p className="tr-type-meta tr-fg-text-muted">{t("profile.photo.note")}</p>
        </div>
      </div>
      <ErrorText testId="profile-photo-error" text={err ? t(err) : null} />
      <input ref={input} data-testid="profile-photo-file-input" type="file" accept={TYPES.join(",")} onChange={picked}
        className="sr-only" tabIndex={-1} aria-hidden="true" />
      <Button testId="profile-photo-choose-button" label={t("profile.photo.choose")} busy={busy} onClick={() => input.current?.click()} />
      {current ? <Button testId="profile-photo-remove-button" label={t("profile.photo.remove")} disabled={busy} onClick={remove} /> : null}
    </div>
  );
}
