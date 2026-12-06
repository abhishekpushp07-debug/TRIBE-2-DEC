// Tribe 19 P3b (REQ-19w-4, mirrors mobile features/safety/queues-screen.tsx): Profile → Moderation. The five queues
// with their open count, oldest-case age, due-soon and past-due counts, "Claim next", Reload (Expo's pull to
// refresh). "Nothing waiting in your queues" when the claim finds nothing. A 404 means the grant is gone: back to
// Profile, silently (unless back from a lost case, to say so).
import { clsx as cn } from "clsx";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { claimNext, queues } from "./console-api";
import { caseRoute } from "./appeal-logic";
import { age, queueRows } from "./console-logic";
import { queuesBanner } from "./legal-logic";
import { Group, Loading, Page } from "../auth/manage";
import { Button, ErrorText } from "../auth/ui";
import { useAuth } from "../auth/session";
import { t, tMaybe } from "../../i18n";

export function ageText(a) {
  return a ? t(`safety.console.age.${a.unit}`).replace("{n}", String(a.n)) : t("safety.console.age.none");
}

function useQueues(account) {
  const [q, setQ] = useState({ status: "loading", data: undefined, refetching: false });
  const load = useCallback(async () => {
    setQ((p) => ({ ...p, refetching: p.status !== "loading" }));
    const r = await queues();
    if (!r.ok && r.problem.status === 404) return setQ({ status: "gone", data: null, refetching: false }); // the grant is gone
    setQ(r.ok ? { status: "ok", data: r.data, refetching: false } : { status: "error", data: undefined, refetching: false });
  }, []);
  useEffect(() => {
    if (account) void load();
  }, [account, load]);
  return { ...q, refetch: load };
}

function QueueRow({ r, first }) {
  return (
    <li>
      {first ? null : <div aria-hidden="true" className="tr-bg-hairline h-px" />}
      <div data-testid={`moderation-queue-${r.lane}`} className="flex min-h-16 items-center gap-4 px-4 py-2">
        <div className="flex w-[92px] flex-col gap-0.5">
          <span className="tr-type-ui-strong tr-fg-text-primary">{r.lane}</span>
          <span className="tr-type-meta tr-fg-text-muted">{tMaybe(`safety.console.lane.${r.lane}`, "")}</span>
        </div>
        <div className="flex flex-1 flex-col items-end gap-0.5">
          <span data-testid={`moderation-queue-${r.lane}-open`} className="tr-type-ui-strong tr-fg-text-primary">{t("safety.console.open").replace("{n}", String(r.open))}</span>
          <span data-testid={`moderation-queue-${r.lane}-oldest`} className="tr-type-meta tr-fg-text-secondary">{t("safety.console.oldest").replace("{age}", ageText(r.age))}</span>
          <span data-testid={`moderation-queue-${r.lane}-due`} className={cn("tr-type-meta", r.pastDue ? "tr-fg-danger" : "tr-fg-text-muted")}>
            {t("safety.console.due").replace("{soon}", String(r.dueSoon)).replace("{past}", String(r.pastDue))}
          </span>
        </div>
      </div>
    </li>
  );
}

export function QueuesScreen() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const lostParam = params.get("lost");
  const account = useAuth().account?.id ?? "";
  const [claiming, setClaiming] = useState(false);
  const [notice, setNotice] = useState(null);
  const [err, setErr] = useState(null);
  const q = useQueues(account);
  const back = useCallback(() => navigate("/profile", { replace: true }), [navigate]); // Profile asks staff/me again

  useEffect(() => {
    if (q.status === "gone" && !lostParam) back(); // after a lost case, stay to say so (the grant itself may be gone)
  }, [q.status, lostParam, back]);

  async function onClaim() {
    setClaiming(true);
    setErr(null);
    setNotice(null);
    if (lostParam) setParams({}, { replace: true });
    const r = await claimNext();
    setClaiming(false);
    if (!r.ok) {
      if (r.problem.status === 404) return back();
      return setErr(t("safety.console.err.failed"));
    }
    if (!r.data.claim) {
      setNotice(t("safety.console.nothing"));
      return q.refetch();
    }
    navigate(`${caseRoute(r.data.claim.severity)}?case_id=${encodeURIComponent(r.data.claim.case_id)}`); // lane A: the appeal page
  }

  const rows = queueRows(q.data ?? undefined);
  const shown = notice ?? (lostParam ? t("safety.console.lost") : null); // back from a case whose claim or grant is gone
  return (
    <Page testId="moderation" title={t("safety.console.title")} refresh={{ label: t("profile.reload"), refreshing: q.refetching, onRefresh: q.refetch }}>
      {queuesBanner(q.data?.queues) ? <p data-testid="moderation-deadline-banner" role="alert" className="tr-type-ui-strong tr-fg-danger">{t("safety.legal.queuesBanner")}</p> : null}
      {shown ? <p data-testid="moderation-notice" role="alert" className="tr-type-ui-strong tr-fg-text-primary">{shown}</p> : null}
      {q.status === "loading" ? <Loading testId="moderation-loading" /> : null}
      {q.status === "error" ? (
        <div className="flex flex-col gap-2">
          <ErrorText testId="moderation-error" text={t("safety.console.queuesFailed")} />
          <Button testId="moderation-retry-button" label={t("profile.retry")} onClick={q.refetch} />
        </div>
      ) : null}
      {rows.length ? <Group testId="moderation-queues">{rows.map((r, i) => <QueueRow key={r.lane} r={r} first={i === 0} />)}</Group> : null}
      <ErrorText testId="moderation-claim-error" text={err} />
      <Button testId="moderation-claim-button" label={t("safety.console.claim")} primary busy={claiming} disabled={!q.data} onClick={onClaim} />
    </Page>
  );
}
