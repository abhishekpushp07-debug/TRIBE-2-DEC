// Tribe 20 P2b (CS-137, REQ-173-REQ-175, JRN-122): pure helpers for Account notices, the inline Profile notice and
// the console's appeal case, testable in plain Node. The server decides everything: the window, the statuses, the
// decisions and the reason codes come from its answers. Dates are shown in IST (Asia/Kolkata, UTC+05:30).
import { actionOutcome, type ActionOutcome } from "./console-logic";
import { noteLength } from "./logic";

export const STATEMENT_MAX = 1000;
export type AppealStatus = "submitted" | "in_review" | "upheld" | "reversed";
export type Appeal = { appeal_id: string; status: AppealStatus; submitted_at: string; in_review_at: string | null; decided_at: string | null };
export type Notice = {
  decision_id: string; action: string; reason_code: string; decided_at: string; appeal_window_ends_at: string;
  appeal: Appeal | null;
};
export type NoticesPage = { notices: Notice[]; next_cursor: string | null };

export const STATUS_KEY = {
  submitted: "safety.notices.status.submitted", in_review: "safety.notices.status.in_review",
  upheld: "safety.notices.status.upheld", reversed: "safety.notices.status.reversed",
} as const;

/** The statement's length the way the server counts it: NFC, trimmed, in code points. */
export const statementLength = (s: string) => noteLength(s);

const IST_MS = (5 * 60 + 30) * 60 * 1000;

/** A date (and optionally the time) in IST, whatever the device's zone: shift to IST and format as UTC. */
export function istDate(iso: string | null, locale: string, withTime = false): string {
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
export function appealBy(endsIso: string, locale: string): string {
  const ms = Date.parse(endsIso);
  return Number.isNaN(ms) ? "" : istDate(new Date(ms - 1).toISOString(), locale, true);
}

/** Time left to appeal: `{days, hours}` while open (counted down, whole units), null once closed. */
export function windowLeft(endsIso: string, nowMs: number): { days: number; hours: number } | null {
  const ms = Date.parse(endsIso) - nowMs;
  if (!(ms > 0)) return null;
  const h = Math.floor(ms / 3_600_000);
  return { days: Math.floor(h / 24), hours: h % 24 };
}

/** One notice as the screen shows it. `canAppeal`: no appeal yet and the window still open. */
export function noticeView(n: Notice, nowMs: number) {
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
export function hasActiveNotice(notices: Notice[], nowMs: number): boolean {
  return notices.some((n) => n.appeal ? n.appeal.status === "submitted" || n.appeal.status === "in_review"
    : !!windowLeft(n.appeal_window_ends_at, nowMs));
}

/** Pages of notices, in order, without duplicates. */
export function mergeNotices(pages: Notice[][]): Notice[] {
  const seen = new Set<string>();
  return pages.flat().filter((n) => !seen.has(n.decision_id) && !!seen.add(n.decision_id));
}

export type AppealResult =
  | { kind: "done" }
  | { kind: "closed"; key: "safety.notices.err.closed" }
  | { kind: "retry"; key: "safety.notices.err.retry" }
  | { kind: "failed"; key: "safety.notices.err.invalid" | "safety.notices.err.failed" | "safety.notices.err.gone" };

/** What an appeal answer means. A timeout, a lost connection, a 5xx or an in-flight 409 is the same action again. */
export function appealResult(ok: boolean, status: number, code?: string): AppealResult {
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
export function nextKey(current: string | null, last: AppealResult | null, fresh: () => string): string {
  return current && last?.kind === "retry" ? current : fresh();
}

// ---------------------------------------------------------------- the console's appeal case (REQ-175)
export type AppealVocab = { decisions: string[]; reason_codes: string[] };
export type AppealCase = {
  case_id: string; kind: string; state: string; rev: number; due_at: string; received_at: string; lead_only: boolean;
  claim: { fence: number; until: string }; statement: string;
  original: { decision_id: string; action: string; reason_code: string; decided_at: string; fields: string[] };
  evidence: { fields: Record<string, unknown>; avatar: { asset_id: string } | null; reason_code: string | null; at: string | null };
  subject: { profile_rev: number; changed_since_decision: boolean };
  vocab: AppealVocab;
};
export type AppealChoice = { decision: string; reason: string | null; note: string };

/** An appeal claim goes to the appeal case screen; every other lane to the report case screen. */
export const caseRoute = (severity: string) => (severity === "A" ? "/moderation-appeal" : "/moderation-case");

/** REQ-175: each 409 has its own message (restricted_by_policy means a lead must decide); any 404 means lost. */
export function appealDecisionOutcome(status: number, code?: string): ActionOutcome | { kind: "conflict"; key: "safety.appeal.err.restricted" } {
  if (status === 409 && code === "restricted_by_policy") return { kind: "conflict", key: "safety.appeal.err.restricted" };
  return actionOutcome(status, code);
}

/** After a reload, keep the decision and reason while the server still offers them (REQ-175). */
export function keepAppealChoice(prev: AppealChoice | null, vocab: AppealVocab | undefined): AppealChoice | null {
  if (!prev || !vocab || !vocab.decisions.includes(prev.decision)) return null;
  return { ...prev, reason: prev.reason && vocab.reason_codes.includes(prev.reason) ? prev.reason : null };
}

export const appealReady = (ch: AppealChoice | null, noteLen: number, noteMax: number) =>
  !!ch && !!ch.reason && noteLen <= noteMax;

export function appealBody(c: AppealCase, ch: AppealChoice) {
  return { decision: ch.decision, reason_code: ch.reason, expected_rev: c.rev, ...(ch.note.trim() ? { note: ch.note } : {}) };
}

/** The evidence snapshot's shown text fields, in a stable order. */
export const snapshotFields = (f: Record<string, unknown>) =>
  Object.entries(f).filter(([k, v]) => k !== "avatar" && typeof v === "string" && v).map(([k, v]) => ({ field: k, value: v as string }));
