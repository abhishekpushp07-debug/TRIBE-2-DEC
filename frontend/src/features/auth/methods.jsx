// Sign-in methods (mirrors mobile methods.tsx, REQ-4): each method masked (first letter + domain, or "Google"),
// "Add backup email" (email, then code) and "Remove" where the server allows it. Plain and functional (D-35).
import { useCallback, useEffect, useState } from "react";

import { Group, Loading, Page, Small, input, problemKey, useReturnFocus } from "./manage";
import { authed } from "./session";
import { Button, ErrorText } from "./ui";
import { t } from "../../i18n";

export function MethodsScreen() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const [step, setStep] = useState("list");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const refocus = useReturnFocus();

  const fail = (p) => setError(t(problemKey(p)));
  const apply = useCallback((r) => (r.ok ? setData(r.data) : setError(t(problemKey(r.problem)))), []);
  const load = async () => apply(await authed("/methods"));
  useEffect(() => {
    let live = true;
    void authed("/methods").then((r) => live && apply(r));
    return () => { live = false; };
  }, [apply]);

  const run = async (id, go) => {
    setBusy(id);
    setError(null);
    const r = await go();
    setBusy(null);
    if (!r.ok) {
      fail(r.problem);
      return null;
    }
    return r.data;
  };
  const remove = async (id) => {
    const r = await run(id, () => authed(`/methods/${encodeURIComponent(id)}`, { method: "DELETE" }));
    if (r) {
      setData(r);
      refocus("methods-add-button"); // the removed row's control is gone
    } else await load();
  };
  const send = async () => {
    if (await run("send", () => authed("/methods/email/request", { method: "POST", body: { email: email.trim() } }))) setStep("code");
  };
  const confirm = async () => {
    const r = await run("confirm", () => authed("/methods/email/verify", { method: "POST", body: { email: email.trim(), code } }));
    if (r) {
      setData(r);
      setStep("list");
      setEmail("");
      setCode("");
      refocus("methods-add-button");
    }
  };
  const back = () => { setStep("list"); refocus("methods-add-button"); };
  const submit = (go) => (e) => { e.preventDefault(); void go(); };

  return (
    <Page testId="screen-sign-in-methods" title={t("methods.title")}>
      <ErrorText testId="methods-error" text={error} />
      {data === null ? <Loading testId="methods-loading" /> : (
        <Group testId="methods-list">
          {data.methods.map((m, i) => (
            <li key={m.id} data-testid={`method-row-${m.id}`} className={`flex items-center gap-2 px-4 py-3 ${i > 0 ? "tr-bd-hairline border-t" : ""}`}>
              <span data-testid={`method-display-${m.id}`} className="tr-type-ui tr-fg-text-primary min-w-0 flex-1 break-all">
                {m.provider === "google" ? t("methods.google") : m.display}
              </span>
              {m.removable ? (
                <Small testId={`method-remove-${m.id}`} label={t("methods.remove")} danger busy={busy === m.id} onClick={busy ? undefined : () => remove(m.id)} />
              ) : null}
            </li>
          ))}
        </Group>
      )}
      {data?.can_add_email && step === "list" ? (
        <Button testId="methods-add-button" label={t("methods.add")} onClick={() => setStep("email")} />
      ) : null}
      {step === "email" ? (
        <form className="flex flex-col gap-3" onSubmit={submit(send)}>
          <p id="methods-add-hint" className="tr-type-meta tr-fg-text-muted">{t("methods.add.hint")}</p>
          <input data-testid="methods-email-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus
            autoCapitalize="none" autoComplete="email" inputMode="email" maxLength={254} enterKeyHint="send" aria-describedby="methods-add-hint"
            aria-label={t("auth.email.title")} placeholder={t("auth.email.placeholder")} className={`${input} min-h-12`} />
          <Button testId="methods-send-code-button" type="submit" label={t("methods.sendCode")} primary busy={busy === "send"} disabled={!email.includes("@")} />
          <Button testId="methods-cancel-button" label={t("devices.cancel")} onClick={back} />
        </form>
      ) : null}
      {step === "code" ? (
        <form className="flex flex-col gap-3" onSubmit={submit(confirm)}>
          <p id="methods-code-sent" data-testid="methods-code-sent-to" className="tr-type-meta tr-fg-text-muted break-all">{t("auth.code.sentTo")} {email.trim()}</p>
          <input data-testid="methods-code-input" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} autoFocus
            inputMode="numeric" autoComplete="one-time-code" maxLength={6} aria-label={t("auth.code.label")} aria-describedby="methods-code-sent"
            className={`${input} min-h-12`} />
          <Button testId="methods-confirm-button" type="submit" label={t("methods.confirm")} primary busy={busy === "confirm"} disabled={code.length !== 6} />
          <Button testId="methods-code-cancel-button" label={t("devices.cancel")} onClick={back} />
        </form>
      ) : null}
    </Page>
  );
}
