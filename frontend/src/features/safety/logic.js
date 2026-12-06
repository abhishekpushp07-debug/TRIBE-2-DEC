// Tribe 19 P1b (mirrors mobile features/safety/logic.ts; parity test in scripts/__tests__/safety.test.mjs). The
// server decides everything; the app only mirrors its note rule so the counter tells the truth.
export const CATEGORIES = ["child_safety", "intimate_imagery", "self_harm", "violence_threat", "harassment", "hate",
  "impersonation", "spam", "other"];
export const NOTE_MAX = 500;

/** The note's length the way the server counts it: NFC, trimmed, in code points. */
export function noteLength(note) {
  return [...note.normalize("NFC").trim()].length;
}

/** The key for a refused report. The answer never says anything about the person reported (REQ-120). */
export function reportMessageKey(status, code) {
  if (code === "report_self") return "safety.report.self";
  if (status === 429 && code === "report_limit") return "safety.report.limit";
  if (code === "report_note_invalid" || code === "report_note_too_long") return "safety.report.noteInvalid";
  return "safety.report.failed";
}

/** The short reference shown after a report: the last 8 characters of the receipt. */
export function receiptRef(id) {
  return id.slice(-8);
}

export const STATE_KEY = {
  received: "safety.state.received", in_review: "safety.state.in_review", reviewed: "safety.state.reviewed",
};

/** Pages of my reports, in order, without duplicates. */
export function mergeReports(pages) {
  const seen = new Set();
  return pages.flat().filter((r) => !seen.has(r.receipt_id) && !!seen.add(r.receipt_id));
}
