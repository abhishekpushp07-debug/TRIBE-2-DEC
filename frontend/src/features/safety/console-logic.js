// Tribe 19 P3b (mirrors mobile features/safety/console-logic.ts; parity test in scripts/__tests__/console.test.mjs).
// The server decides everything: the lanes, the reason codes, the actions for the role, the clearable fields and the
// escalate lanes all come from its answers (D-79). Nothing here mirrors a policy list.

/** One queue row, in the server's lane order. `age` is `{n, unit}` (or null when the lane is empty). */
export function queueRows(q) {
  return Object.entries(q?.queues ?? {}).map(([lane, v]) => ({
    lane, open: v.open, dueSoon: v.due_within_1h, pastDue: v.past_due, age: age(v.oldest_age_s),
  }));
}

/** An age in its largest whole unit: seconds under a minute, then minutes, hours, days. */
export function age(seconds) {
  if (seconds == null || seconds < 0) return null;
  if (seconds < 60) return { n: Math.floor(seconds), unit: "s" };
  if (seconds < 3600) return { n: Math.floor(seconds / 60), unit: "m" };
  if (seconds < 86400) return { n: Math.floor(seconds / 3600), unit: "h" };
  return { n: Math.floor(seconds / 86400), unit: "d" };
}

const pad = (n) => String(n).padStart(2, "0");

/** The live countdown to `due_at`: `[Nd ]HH:MM:SS` while time is left; overdue (with the time past) after it. */
export function countdown(dueIso, nowMs) {
  const ms = Date.parse(dueIso) - nowMs;
  const overdue = !(ms > 0);
  let s = Math.floor(Math.abs(ms) / 1000);
  const d = Math.floor(s / 86400);
  s -= d * 86400;
  const text = `${d ? `${d}d ` : ""}${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
  return { overdue, text };
}

/** REQ-151: each 409 has its own message and reloads the case; any 404 means the claim or the grant is gone. */
export function actionOutcome(status, code) {
  if (status === 404) return { kind: "lost" };
  if (status === 409 && code === "case_changed") return { kind: "conflict", key: "safety.console.err.case_changed" };
  if (status === 409 && code === "subject_changed") return { kind: "conflict", key: "safety.console.err.subject_changed" };
  if (status === 409 && code === "restricted_by_policy") return { kind: "conflict", key: "safety.console.err.restricted" };
  if (status === 422) return { kind: "failed", key: "safety.console.err.invalid" };
  return { kind: "failed", key: "safety.console.err.failed" };
}

/** After a reload, keep what the moderator chose as long as the server still offers it (REQ-151). */
export function keepChoice(prev, vocab) {
  if (!prev || !vocab || !vocab.actions.includes(prev.action)) return null;
  return {
    ...prev,
    reason: prev.reason && vocab.reason_codes.includes(prev.reason) ? prev.reason : null,
    lane: prev.lane && vocab.escalate_lanes.includes(prev.lane) ? prev.lane : null,
    fields: prev.fields.filter((f) => vocab.clearable_fields.includes(f)),
  };
}

/** Whether the choice is complete enough to confirm. */
export function ready(ch, noteLen, noteMax) {
  if (!ch || !ch.reason || noteLen > noteMax) return false;
  if (ch.action === "escalate" && !ch.lane) return false;
  if (ch.action === "clear_fields" && !ch.fields.length) return false;
  return true;
}

/** The action body: the case rev and the subject's profile rev exactly as the case read sent them. */
export function actionBody(c, ch) {
  return {
    action: ch.action, reason_code: ch.reason, expected_rev: c.rev, expected_profile_rev: c.subject.profile_rev,
    ...(ch.note.trim() ? { note: ch.note } : {}),
    ...(ch.action === "escalate" ? { lane: ch.lane } : {}),
    ...(ch.action === "clear_fields" ? { fields: ch.fields } : {}),
  };
}

/** The note count from a T20 server, or the length of the T19 notes list (N-1 compatibility). */
export const noteCount = (c) => c.note_count ?? c.notes.length;

/** The subject's shown text fields, in a stable order, and the avatar's asset and staff read grant. */
export function subjectView(fields) {
  const text = Object.entries(fields).filter(([k, v]) => k !== "avatar" && typeof v === "string" && v)
    .map(([k, v]) => ({ field: k, value: v }));
  const a = fields.avatar;
  return { text, avatar: a?.asset_id && a.read_grant ? { assetId: a.asset_id, grant: a.read_grant } : null };
}

/** When to renew the claim: halfway to the server's `claim.until`, never sooner than 10 seconds. */
export function renewDelay(untilIso, nowMs) {
  return Math.max(10_000, Math.floor((Date.parse(untilIso) - nowMs) / 2));
}
