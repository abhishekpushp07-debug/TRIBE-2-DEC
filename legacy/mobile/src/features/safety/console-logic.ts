// Tribe 19 P3b (CS-136, REQ-149-REQ-152, JRN-109, JRN-110): pure helpers for the moderator console, testable in
// plain Node. The server decides everything: the lanes, the reason codes, the actions for the role, the clearable
// fields and the escalate lanes all come from its answers (D-79). Nothing here mirrors a policy list.
export type StaffMe = { role: string; lanes: string[]; scope: string };
export type Queue = { open: number; oldest_age_s: number | null; due_within_1h: number; past_due: number; escalated_p50?: number; escalated_p80?: number };
export type Queues = { queues: Record<string, Queue> };
export type Claim = { case_id: string; severity: string; due_at: string; rev: number; claim: { fence: number; until: string } };
export type Vocab = {
  reason_codes: string[]; actions: string[]; clearable_fields: string[]; escalate_lanes: string[];
  restrict_capabilities?: string[]; restrict_durations?: string[]; // T21 P1 (REQ-190), additive
  action_reasons?: Record<string, string[]>; // T21 P4c (D-109): the reasons each action allows, from the server
};

/** The reason chips for an action: the server's per-action list as sent (older servers: the full list). */
export const reasonsFor = (v: Vocab, action: string) => v.action_reasons?.[action] ?? v.reason_codes;
export type CaseRead = {
  case_id: string; state: string; severity: string; due_at: string; rev: number; report_count: number;
  categories: Record<string, number>; dues: { category: string; received_at: string; due_at: string }[];
  notes: { category: string; note: string; received_at: string }[]; first_received_at: string | null; policy: string | null;
  note_count?: number; // T20 P1 (REQ-161): the case read gives the count; the text needs the audited evidence read
  claim: { fence: number; until: string };
  subject: { fields: Record<string, unknown>; profile_rev: number }; vocab: Vocab;
  due_at_ist?: string | null; legal?: import("./legal-logic").LegalCase | null; // T20 P3b
  restrictions?: import("./restriction-logic").ActiveRestriction[]; // T21 P4a (REQ-198): the subject's active ones
};
export type ActionChoice = {
  action: string; reason: string | null; lane: string | null; fields: string[]; note: string;
  capabilities?: string[]; duration?: string | null; // T21 P4b (REQ-198): restrict_account only
};

/** One queue row, in the server's lane order. `age` is `{n, unit}` (or null when the lane is empty). */
export function queueRows(q: Queues | undefined) {
  return Object.entries(q?.queues ?? {}).map(([lane, v]) => ({
    lane, open: v.open, dueSoon: v.due_within_1h, pastDue: v.past_due, age: age(v.oldest_age_s),
  }));
}

/** An age in its largest whole unit: seconds under a minute, then minutes, hours, days. */
export function age(seconds: number | null | undefined): { n: number; unit: "s" | "m" | "h" | "d" } | null {
  if (seconds == null || seconds < 0) return null;
  if (seconds < 60) return { n: Math.floor(seconds), unit: "s" };
  if (seconds < 3600) return { n: Math.floor(seconds / 60), unit: "m" };
  if (seconds < 86400) return { n: Math.floor(seconds / 3600), unit: "h" };
  return { n: Math.floor(seconds / 86400), unit: "d" };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The live countdown to `due_at`: `[Nd ]HH:MM:SS` while time is left; overdue (with the time past) after it. */
export function countdown(dueIso: string, nowMs: number): { overdue: boolean; text: string } {
  const ms = Date.parse(dueIso) - nowMs;
  const overdue = !(ms > 0);
  let s = Math.floor(Math.abs(ms) / 1000);
  const d = Math.floor(s / 86400);
  s -= d * 86400;
  const text = `${d ? `${d}d ` : ""}${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
  return { overdue, text };
}

export type ActionOutcome =
  | { kind: "conflict"; key: "safety.console.err.case_changed" | "safety.console.err.subject_changed" | "safety.console.err.restricted" }
  | { kind: "lost" }
  | { kind: "failed"; key: "safety.console.err.invalid" | "safety.console.err.failed" };

/** REQ-151: each 409 has its own message and reloads the case; any 404 means the claim or the grant is gone. */
export function actionOutcome(status: number, code?: string): ActionOutcome {
  if (status === 404) return { kind: "lost" };
  if (status === 409 && code === "case_changed") return { kind: "conflict", key: "safety.console.err.case_changed" };
  if (status === 409 && code === "subject_changed") return { kind: "conflict", key: "safety.console.err.subject_changed" };
  if (status === 409 && code === "restricted_by_policy") return { kind: "conflict", key: "safety.console.err.restricted" };
  if (status === 422) return { kind: "failed", key: "safety.console.err.invalid" };
  return { kind: "failed", key: "safety.console.err.failed" };
}

/** After a reload, keep what the moderator chose as long as the server still offers it (REQ-151). */
export function keepChoice(prev: ActionChoice | null, vocab: Vocab | undefined): ActionChoice | null {
  if (!prev || !vocab || !vocab.actions.includes(prev.action)) return null;
  return {
    ...prev,
    reason: prev.reason && reasonsFor(vocab, prev.action).includes(prev.reason) ? prev.reason : null,
    lane: prev.lane && vocab.escalate_lanes.includes(prev.lane) ? prev.lane : null,
    fields: prev.fields.filter((f) => vocab.clearable_fields.includes(f)),
    ...(prev.capabilities !== undefined || prev.duration !== undefined ? { // T21 P4b: a restrict choice only
      capabilities: (prev.capabilities ?? []).filter((x) => (vocab.restrict_capabilities ?? []).includes(x)),
      duration: prev.duration && (vocab.restrict_durations ?? []).includes(prev.duration) ? prev.duration : null,
    } : {}),
  };
}

/** Whether the choice is complete enough to confirm. */
export function ready(ch: ActionChoice | null, noteLen: number, noteMax: number): boolean {
  if (!ch || !ch.reason || noteLen > noteMax) return false;
  if (ch.action === "escalate" && !ch.lane) return false;
  if (ch.action === "clear_fields" && !ch.fields.length) return false;
  if (ch.action === "restrict_account" && (!ch.capabilities?.length || !ch.duration)) return false;
  return true;
}

/** The action body: the case rev and the subject's profile rev exactly as the case read sent them. */
export function actionBody(c: CaseRead, ch: ActionChoice) {
  return {
    action: ch.action, reason_code: ch.reason, expected_rev: c.rev, expected_profile_rev: c.subject.profile_rev,
    ...(ch.note.trim() ? { note: ch.note } : {}),
    ...(ch.action === "escalate" ? { lane: ch.lane } : {}),
    ...(ch.action === "clear_fields" ? { fields: ch.fields } : {}),
    ...(ch.action === "restrict_account" ? { capabilities: ch.capabilities ?? [], duration: ch.duration } : {}),
  };
}

/** The subject's shown text fields, in a stable order, and the avatar's asset and staff read grant. */
export function subjectView(fields: Record<string, unknown>) {
  const text = Object.entries(fields).filter(([k, v]) => k !== "avatar" && typeof v === "string" && v)
    .map(([k, v]) => ({ field: k, value: v as string }));
  const a = fields.avatar as { asset_id?: string; read_grant?: string } | undefined;
  return { text, avatar: a?.asset_id && a.read_grant ? { assetId: a.asset_id, grant: a.read_grant } : null };
}

/** When to renew the claim: halfway to the server's `claim.until`, never sooner than 10 seconds. */
export function renewDelay(untilIso: string, nowMs: number): number {
  return Math.max(10_000, Math.floor((Date.parse(untilIso) - nowMs) / 2));
}

/** T20 P1 (REQ-162): the reporters' notes, from the purpose-coded evidence read. Held in component memory only. */
export type Evidence = { case_id: string; purpose: string; kinds: string[]; notes: { category: string; note: string; received_at: string }[] };

/** The note count from a T20 server, or the length of the T19 notes list (N-1 compatibility). */
export const noteCount = (c: CaseRead) => c.note_count ?? c.notes.length;
