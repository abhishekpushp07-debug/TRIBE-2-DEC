// Tribe 19 P3b (REQ-19w-4, REQ-19w-5, mirrors mobile features/safety/case-screen.tsx): the claimed case. Severity
// and a live countdown, categories with counts, notes, the subject (avatar from memory only), and the actions the
// server offers for this role. Every action takes a reason (the server's codes) and an optional note, then a confirm
// step. A 409 shows its own message and reloads the case, keeping the choice; any 404 means the claim or grant is
// gone: back to the queues. The claim renews halfway to `claim.until`; leaving without acting releases it.
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { Actions, Confirm } from "./case-actions";
import { Facts, Header, Subject } from "./case-parts";
import { LegalPanel } from "./legal-panel";
import { legalVocab } from "./legal-logic";
import { act, readCase, release, renew } from "./console-api";
import { actionOutcome, keepChoice, renewDelay } from "./console-logic";
import { Loading, Page } from "../auth/manage";
import { Button, ErrorText } from "../auth/ui";
import { useAuth } from "../auth/session";
import { t } from "../../i18n";

/** The case read: { status: loading | ok | gone | error, data }. A reload keeps the case on screen until it answers. */
function useCase(account, id) {
  const [q, setQ] = useState({ status: "loading", data: undefined });
  const load = useCallback(async () => {
    const r = await readCase(id);
    const next = !r.ok && r.problem.status === 404 ? { status: "gone", data: null } : r.ok ? { status: "ok", data: r.data } : { status: "error", data: undefined };
    setQ(next);
    return next;
  }, [id]);
  useEffect(() => {
    if (account && id) void load();
  }, [account, id, load]);
  return { ...q, refetch: load };
}

/** Leaving a claimed case without acting hands the claim back, so it is not stuck with this moderator until it
 * expires. The release waits one tick: React's development StrictMode unmounts and remounts once, and that is not a
 * leave. Shared by the report and appeal case pages. */
export function useReleaseOnLeave(id, settled) {
  const leaving = useRef(null);
  useEffect(() => {
    if (leaving.current?.id === id) {
      clearTimeout(leaving.current.h);
      leaving.current = null;
    }
    return () => {
      const h = setTimeout(() => {
        leaving.current = null;
        // eslint-disable-next-line react-hooks/exhaustive-deps -- the latest value is wanted: settled at the time of leaving
        if (!settled.current && id) void release(id);
      }, 0);
      leaving.current = { id, h };
    };
  }, [id, settled]);
}

export function CaseScreen() {
  const navigate = useNavigate();
  const id = useSearchParams()[0].get("case_id") ?? "";
  const account = useAuth().account?.id ?? "";
  const q = useCase(account, id);
  const data = q.data;
  const [choice, setChoice] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [err, setErr] = useState(null);
  const settled = useRef(false); // acted, released or lost: nothing left to hand back
  const toQueues = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/moderation", { replace: true }));
  const lost = () => {
    settled.current = true;
    navigate("/moderation?lost=1", { replace: true });
  };

  useReleaseOnLeave(id, settled);
  useEffect(() => {
    if (q.status === "gone") lost();
  }, [q.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // the claim renews while the page is open, halfway to the server's `claim.until`
  const until = data?.claim.until;
  useEffect(() => {
    if (!until) return undefined;
    const h = setTimeout(async () => {
      const r = await renew(id);
      if (!r.ok && r.problem.status === 404) return lost();
      void q.refetch();
    }, renewDelay(until, Date.now()));
    return () => clearTimeout(h);
  }, [until, id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function onConfirm() {
    if (!data || !choice) return;
    setBusy(true);
    setErr(null);
    setMsg(null);
    const r = await act(data, choice);
    setBusy(false);
    if (r.ok) {
      settled.current = true;
      return toQueues(); // the queues page asks the server again when it opens
    }
    const o = actionOutcome(r.problem.status, r.problem.code);
    if (o.kind === "lost") return lost();
    setConfirming(false);
    if (o.kind === "failed") return setErr(t(o.key));
    setMsg(t(o.key));
    const fresh = await q.refetch(); // REQ-151: reload the case, keep what was chosen while the server still offers it
    setChoice((prev) => keepChoice(prev, fresh.data?.vocab));
  }

  async function onRelease() {
    setBusy(true);
    settled.current = true;
    await release(id);
    setBusy(false);
    toQueues();
  }

  return (
    <Page testId="moderation-case" title={t("safety.console.case")}>
      {q.status === "loading" ? <Loading testId="moderation-case-loading" /> : null}
      {q.status === "error" ? (
        <div className="flex flex-col gap-2">
          <ErrorText testId="moderation-case-error" text={t("safety.console.caseFailed")} />
          <Button testId="moderation-case-retry-button" label={t("profile.retry")} onClick={q.refetch} />
        </div>
      ) : null}
      {data ? (
        <>
          <Header data={data} />
          <LegalPanel data={data} />
          <Facts data={data} />
          <Subject data={data} />
          {confirming && choice ? (
            <Confirm choice={choice} busy={busy} err={err} onConfirm={onConfirm} onBack={() => setConfirming(false)} />
          ) : (
            <Actions data={data.legal ? { ...data, vocab: legalVocab(data) } : data} choice={choice} setChoice={setChoice} err={err} msg={msg} onNext={() => { setErr(null); setConfirming(true); }} />
          )}
        </>
      ) : null}
      {data || q.status === "error" ? (
        <Button testId="moderation-case-release-button" label={t("safety.console.release")} busy={busy && !confirming} onClick={onRelease} />
      ) : null}
    </Page>
  );
}
