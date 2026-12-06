// Tribe 20 P2b (mirrors mobile features/safety/appeal-logic.ts; parity test in scripts/__tests__/appeals.test.mjs):
// pure helpers for Account notices, the inline Profile notice and (20w-b) the console's appeal case. The server
// decides everything: the window, the statuses, the decisions and the reason codes come from its answers. Dates are
// shown in IST (Asia/Kolkata, UTC+05:30), whatever the browser's zone.
import { actionOutcome } from "./console-logic";
import { noteLength } from "./logic";

export const STATEMENT_MAX = 1000;

export const STATUS_KEY = {
  submitted: "safety.notices.status.submitted", in_review: "safety.notices.status.in_review",
  upheld: "safety.notices.status.upheld", reversed: "safety.notices.status.reversed",
};

/** The statement's length the way the server counts it: NFC, trimmed, in code points. */
export const statementLength = (s) => noteLength(s);

const IST_MS = (5 * 60 + 30) * 60 * 1000;

/** A date (and optionally the time) in IST, whatever the browser's zone: shift to IST and format as UTC. */
export function istDate(iso, locale, withTime = false) {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  const d = new Date(ms + IST_MS);
  return d.toLocaleString(locale, {
    timeZone: "UTC", day: "numeric", month: "short", year: "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
  });
}

/** The last moment to appeal: the window is `[decision, decision + 14 days)`, so one millisecond before its end. */
export function appealBy(endsIso, locale) {
  const ms = Date.parse(endsIso);
  return Number.isNaN(ms) ? "" : istDate(new Date(ms - 1).toISOString(), locale, true);
}

/** Time left to appeal: `{days, hours}` while open (counted down, whole units), null once closed. */
export function windowLeft(endsIso, nowMs) {
  const ms = Date.parse(endsIso) - nowMs;
  if (!(ms > 0)) return null;
  const h = Math.floor(ms / 3_600_000);
  return { days: Math.floor(h / 24), hours: h % 24 };
}

/** One notice as the page shows it. `canAppeal`: no appeal yet and the window still open. */
export function noticeView(n, nowMs) {
  const left = windowLeft(n.appeal_window_ends_at, nowMs);
  return {
    id: n.decision_id,
    actionKey: `safety.notices.action.${n.action}`,
    reasonKey: `safety.console.reasonCode.${n.reason_code}`,
    left,
    canAppeal: !n.appeal && !!left,
    statusKey: n.appeal ? STATUS_KEY[n.appeal.status] ?? null : null,
    statusAt: n.appeal ? n.appeal.decided_at ?? n.appeal.in_review_at ?? n.appeal.submitted_at : null,
  };
}

/** The inline Profile notice: a restriction still open to appeal, or one under appeal (Submitted, In review). */
export function hasActiveNotice(notices, nowMs) {
  return notices.some((n) => (n.appeal ? n.appeal.status === "submitted" || n.appeal.status === "in_review"
    : !!windowLeft(n.appeal_window_ends_at, nowMs)));
}

/** Pages of notices, in order, without duplicates. */
export function mergeNotices(pages) {
  const seen = new Set();
  return pages.flat().filter((n) => !seen.has(n.decision_id) && !!seen.add(n.decision_id));
}

/** What an appeal answer means. A timeout, a lost connection, a 5xx or an in-flight 409 is the same action again. */
export function appealResult(ok, status, code) {
  if (ok) return { kind: "done" };
  if (status === 409 && code === "appeal_window_closed") return { kind: "closed", key: "safety.notices.err.closed" };
  if (status === 0 || status === 408 || status >= 500 || (status === 409 && code === "idempotency_in_progress")) {
    return { kind: "retry", key: "safety.notices.err.retry" };
  }
  if (status === 404) return { kind: "failed", key: "safety.notices.err.gone" };
  if (status === 422) return { kind: "failed", key: "safety.notices.err.invalid" };
  return { kind: "failed", key: "safety.notices.err.failed" };
}

/** The Idempotency-Key for the next Submit: the same key after a retryable answer, a fresh one otherwise. */
export function nextKey(current, last, fresh) {
  return current && last?.kind === "retry" ? current : fresh();
}

// ---------------------------------------------------------------- the console's appeal case (REQ-175, 20w-b)
/** An appeal claim goes to the appeal case page; every other lane to the report case page. */
export const caseRoute = (severity) => (severity === "A" ? "/moderation-appeal" : "/moderation-case");

/** REQ-175: each 409 has its own message (restricted_by_policy means a lead must decide); any 404 means lost. */
export function appealDecisionOutcome(status, code) {
  if (status === 409 && code === "restricted_by_policy") return { kind: "conflict", key: "safety.appeal.err.restricted" };
  return actionOutcome(status, code);
}

/** After a reload, keep the decision and reason while the server still offers them (REQ-175). */
export function keepAppealChoice(prev, vocab) {
  if (!prev || !vocab || !vocab.decisions.includes(prev.decision)) return null;
  return { ...prev, reason: prev.reason && vocab.reason_codes.includes(prev.reason) ? prev.reason : null };
}

export const appealReady = (ch, noteLen, noteMax) => !!ch && !!ch.reason && noteLen <= noteMax;

export function appealBody(c, ch) {
  return { decision: ch.decision, reason_code: ch.reason, expected_rev: c.rev, ...(ch.note.trim() ? { note: ch.note } : {}) };
}

/** The evidence snapshot's shown text fields, in a stable order. */
export const snapshotFields = (f) =>
  Object.entries(f).filter(([k, v]) => k !== "avatar" && typeof v === "string" && v).map(([k, v]) => ({ field: k, value: v }));
