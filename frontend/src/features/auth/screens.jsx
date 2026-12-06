// Sign-in screens (mirrors mobile auth/screens.tsx): Welcome, email, the 6-digit code, 18+ and the Google callback.
// Quiet paper and ink; the one moment is the Fraunces wordmark on Welcome. Exact Expo copy from the string table.
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { exchangeGoogle, finish, flow, message, requestCode, sessionIdFrom, startGoogle, verifyCode } from "./flow";
import { Button, ErrorText, Shell, Spinner, field } from "./ui";
import { ClosedNote } from "../account/closed-note";
import { isOn, useFlags } from "../../flags";
import { t } from "../../i18n";
import { clsx as cn } from "clsx";
import { useDocumentTitle } from "../../shell/parts";
import { StackedHeader } from "../../shell/title-bar";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const textLink = "tr-press tr-type-ui tr-fg-accent self-start rounded py-1 min-h-11 inline-flex items-center underline-offset-4 hover:underline";

function useFinishRouter() {
  const navigate = useNavigate();
  return (f, setError) => {
    if (f.kind === "home") navigate("/", { replace: true });
    else if (f.kind === "age") navigate("/sign-in/age", { replace: true });
    else if (f.kind === "under18") navigate("/sign-in/age?declined=1", { replace: true });
    else setError(f.text);
  };
}

export function WelcomeScreen() {
  const flags = useFlags();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  useDocumentTitle("");
  const error = params.get("error") === "google" ? t("auth.googleFailed") : null;
  return (
    <Shell testId="welcome-screen">
      <div className="flex flex-1 flex-col justify-center gap-3 py-12">
        <h1 data-testid="welcome-wordmark" className="tr-brand tr-fg-text-primary text-[64px] leading-[72px]">Tribe</h1>
        <p className="tr-type-body tr-fg-text-secondary">{t("auth.welcome.line")}</p>
      </div>
      <div className="flex flex-col gap-3">
        {isOn(flags, "identity.google") ? (
          <Button testId="welcome-google-button" label={t("auth.google")} busy={busy} onClick={() => { setBusy(true); startGoogle(); }} />
        ) : null}
        {isOn(flags, "identity.email_otp") ? (
          <Button testId="welcome-email-button" label={t("auth.email")} primary onClick={() => navigate("/sign-in/email")} />
        ) : null}
        <ErrorText testId="welcome-error" text={error} />
        <ClosedNote />
      </div>
    </Shell>
  );
}

export function EmailScreen() {
  const navigate = useNavigate();
  const [email, setEmail] = useState(flow.email);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useDocumentTitle(t("auth.email.title"));

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const value = email.trim();
    if (!EMAIL_RE.test(value)) return setError(t("auth.email.invalid"));
    setError(null);
    setBusy(true);
    const r = await requestCode(value);
    setBusy(false);
    if (!r.ok) return setError(r.problem.status === 422 ? t("auth.email.invalid") : message(r.problem));
    flow.email = value;
    navigate("/sign-in/code");
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <StackedHeader id="sign-in-email" title="" />
      <Shell testId="email-screen" below>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <h1 className="tr-type-title tr-fg-text-primary"><label htmlFor="email-input">{t("auth.email.title")}</label></h1>
          <p id="email-hint" className="tr-type-ui tr-fg-text-secondary">{t("auth.email.hint")}</p>
          <input id="email-input" data-testid="email-input" name="email" type="email" inputMode="email" autoComplete="email"
            autoCapitalize="none" autoCorrect="off" spellCheck={false} autoFocus maxLength={254} enterKeyHint="send"
            placeholder={t("auth.email.placeholder")} value={email} aria-invalid={error ? true : undefined}
            aria-describedby={error ? "email-error email-hint" : "email-hint"}
            onChange={(e) => { setEmail(e.target.value); setError(null); }}
            className={cn(field, error ? "tr-bd-danger" : "tr-bd-hairline")} />
          <ErrorText id="email-error" testId="email-error" text={error} />
          <Button type="submit" testId="email-continue-button" label={t("auth.continue")} primary busy={busy} disabled={!email.trim()} />
        </form>
      </Shell>
    </div>
  );
}

export function CodeScreen() {
  const navigate = useNavigate();
  const go = useFinishRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [note, setNote] = useState(null);
  const sent = useRef(false);
  useDocumentTitle(t("auth.code.title"));

  useEffect(() => {
    if (!flow.email) navigate("/sign-in/email", { replace: true });
  }, [navigate]);

  const submit = async (value) => {
    if (busy || value.length !== 6) return;
    setError(null);
    setBusy(true);
    const r = await verifyCode(flow.email, value);
    if (!r.ok) {
      setBusy(false);
      setCode("");
      if (r.problem.reason === "code_expired") return setError(t("auth.code.expired"));
      return setError(r.problem.status === 400 ? t("auth.code.wrong") : message(r.problem));
    }
    flow.ticket = r.data.ticket;
    const f = r.data.needs_age_confirmation ? { kind: "age" } : await finish();
    setBusy(false);
    go(f, setError);
  };

  const onChange = (v) => {
    const digits = v.replace(/\D/g, "").slice(0, 6); // a pasted "123 456" or "Code: 123456" still works
    setCode(digits);
    setError(null);
    if (digits.length === 6 && !sent.current) {
      sent.current = true;
      void submit(digits).finally(() => { sent.current = false; });
    }
  };

  const resend = async () => {
    setError(null);
    const r = await requestCode(flow.email);
    if (r.ok) setNote(t("auth.code.resent"));
    else setError(message(r.problem));
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <StackedHeader id="sign-in-code" title="" />
      <Shell testId="code-screen" below>
        <form onSubmit={(e) => { e.preventDefault(); void submit(code); }} noValidate className="flex flex-col gap-4">
          <h1 className="tr-type-title tr-fg-text-primary">{t("auth.code.title")}</h1>
          <p data-testid="code-sent-to" className="tr-type-ui tr-fg-text-secondary break-words">{t("auth.code.sentTo")} {flow.email}</p>
          <label htmlFor="code-input" className="sr-only">{t("auth.code.label")}</label>
          <input id="code-input" data-testid="code-input" name="one-time-code" type="text" inputMode="numeric" autoComplete="one-time-code"
            autoFocus maxLength={12} placeholder="000000" value={code} readOnly={busy} aria-invalid={error ? true : undefined}
            aria-describedby={error ? "code-error" : undefined} onChange={(e) => onChange(e.target.value)}
            className={cn(field, "text-[24px] leading-8 tracking-[6px] tabular-nums", error ? "tr-bd-danger" : "tr-bd-hairline")} />
          <ErrorText id="code-error" testId="code-error" text={error} />
          {note && !error ? <p data-testid="code-note" role="status" className="tr-type-meta tr-fg-text-muted">{note}</p> : null}
          <Button type="submit" testId="code-continue-button" label={t("auth.continue")} primary busy={busy} disabled={code.length !== 6} />
          <button type="button" data-testid="code-resend-button" onClick={resend} className={textLink}>{t("auth.code.resend")}</button>
        </form>
      </Shell>
    </div>
  );
}

export function AgeScreen() {
  const [params] = useSearchParams();
  const go = useFinishRouter();
  const [busy, setBusy] = useState(null);
  const [declined, setDeclined] = useState(params.get("declined") === "1");
  const [error, setError] = useState(null);
  useDocumentTitle(t("auth.age.title"));

  const answer = async (yes) => {
    setError(null);
    setBusy(yes ? "yes" : "no");
    const f = await finish(yes);
    setBusy(null);
    if (f.kind === "under18") setDeclined(true);
    else go(f, setError);
  };

  if (declined) {
    return (
      <Shell testId="age-declined-screen">
        <h1 data-testid="age-declined-message" className="tr-type-title tr-fg-text-primary">{t("auth.age.declined")}</h1>
        <Link to="/welcome" replace data-testid="age-declined-back-button" className={textLink}>{t("auth.backToStart")}</Link>
      </Shell>
    );
  }
  return (
    <Shell testId="age-screen">
      <h1 className="tr-type-title tr-fg-text-primary">{t("auth.age.title")}</h1>
      <p className="tr-type-ui tr-fg-text-secondary">{t("auth.age.body")}</p>
      <div className="flex flex-col gap-3">
        <Button testId="age-confirm-button" label={t("auth.age.yes")} primary busy={busy === "yes"} disabled={busy === "no"} onClick={() => answer(true)} />
        <Button testId="age-decline-button" label={t("auth.age.no")} busy={busy === "no"} disabled={busy === "yes"} onClick={() => answer(false)} />
        <ErrorText testId="age-error" text={error} />
      </div>
    </Shell>
  );
}

/** Web return from the Google page: `/auth-callback#session_id=…`. The fragment never reaches any server log. */
export function CallbackScreen() {
  const navigate = useNavigate();
  const go = useFinishRouter();
  const done = useRef(false);
  useDocumentTitle(t("auth.finishing"));

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const sid = sessionIdFrom(window.location.hash || window.location.search);
    window.history.replaceState(window.history.state, "", window.location.pathname); // drop the one-time id from the address bar
    const failed = () => navigate("/welcome?error=google", { replace: true });
    if (!sid) return failed();
    void exchangeGoogle(sid).then((f) => go(f, failed));
  }, [navigate, go]);

  return (
    <main data-testid="auth-callback-screen" aria-busy="true" className="tr-bg-ground flex min-h-dvh flex-col items-center justify-center gap-2">
      <Spinner className="tr-fg-text-muted" />
      <p role="status" className="tr-type-meta tr-fg-text-muted">{t("auth.finishing")}</p>
    </main>
  );
}
