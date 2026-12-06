// Tribe 20 P2b (REQ-20w-4, mirrors mobile features/safety/appeal-case-screen.tsx): the console's appeal case (lane
// A). The original decision, the evidence snapshot and the member's statement; Uphold or Reverse with a reason from
// the server vocab, an optional note and a confirm step. A 409 shows its own message and reloads the case, keeping
// the choice; any 404 means the claim or grant is gone: back to the queues, which say "This case is no longer
// yours". The claim renews halfway to `claim.until`; leaving without deciding releases it.
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { decideAppeal, readAppeal } from "./appeal-api";
import { appealDecisionOutcome, keepAppealChoice } from "./appeal-logic";
import { Confirm, Decide, Original } from "./appeal-parts";
import { useReleaseOnLeave } from "./case-screen";
import { release, renew } from "./console-api";
import { renewDelay } from "./console-logic";
import { Loading, Page } from "../auth/manage";
import { useAuth } from "../auth/session";
import { Button, ErrorText } from "../auth/ui";
import { t } from "../../i18n";

function useAppeal(account, id) {
  const [q, setQ] = useState({ status: "loading", data: undefined });
  const load = useCallback(async () => {
    const r = await readAppeal(id);
    const next = !r.ok && r.problem.status === 404 ? { status: "gone", data: null } : r.ok ? { status: "ok", data: r.data } : { status: "error", data: undefined };
    setQ(next);
    return next;
  }, [id]);
  useEffect(() => {
    if (account && id) void load();
  }, [account, id, load]);
  return { ...q, refetch: load };
}

export function AppealCaseScreen() {
  const navigate = useNavigate();
  const id = useSearchParams()[0].get("case_id") ?? "";
  const account = useAuth().account?.id ?? "";
  const q = useAppeal(account, id);
  const data = q.data;
  const [choice, setChoice] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [err, setErr] = useState(null);
  const settled = useRef(false);
  useReleaseOnLeave(id, settled);
  const toQueues = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/moderation", { replace: true }));
  const lost = () => {
    settled.current = true;
    navigate("/moderation?lost=1", { replace: true });
  };
  useEffect(() => {
    if (q.status === "gone") lost();
  }, [q.status]); // eslint-disable-line react-hooks/exhaustive-deps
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
    const r = await decideAppeal(data, choice);
    setBusy(false);
    if (r.ok) {
      settled.current = true;
      return toQueues();
    }
    const o = appealDecisionOutcome(r.problem.status, r.problem.code);
    if (o.kind === "lost") return lost();
    setConfirming(false);
    if (o.kind === "failed") return setErr(t(o.key));
    setMsg(t(o.key));
    const fresh = await q.refetch(); // reload, keep the decision and reason while the server still offers them
    if (fresh.status === "gone") return lost();
    setChoice((prev) => keepAppealChoice(prev, fresh.data?.vocab));
  }

  async function onRelease() {
    setBusy(true);
    settled.current = true;
    await release(id);
    setBusy(false);
    toQueues();
  }

  return (
    <Page testId="moderation-appeal" title={t("safety.appeal.title")}>
      {q.status === "loading" ? <Loading testId="moderation-appeal-loading" /> : null}
      {q.status === "error" ? (
        <div className="flex flex-col gap-2">
          <ErrorText testId="moderation-appeal-error" text={t("safety.console.caseFailed")} />
          <Button testId="moderation-appeal-retry-button" label={t("profile.retry")} onClick={q.refetch} />
        </div>
      ) : null}
      {data ? (
        <>
          <Original data={data} />
          {confirming && choice ? (
            <Confirm choice={choice} busy={busy} err={err} onConfirm={onConfirm} onBack={() => setConfirming(false)} />
          ) : (
            <Decide data={data} choice={choice} setChoice={setChoice} err={err} msg={msg} onNext={() => { setErr(null); setConfirming(true); }} />
          )}
          <Button testId="moderation-appeal-release-button" label={t("safety.console.release")} busy={busy && !confirming} onClick={onRelease} />
        </>
      ) : null}
    </Page>
  );
}
