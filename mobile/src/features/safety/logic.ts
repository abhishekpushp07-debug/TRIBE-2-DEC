// Tribe 19 P1b (CS-133, REQ-119-REQ-127, JRN-97): pure helpers for the report sheet and My reports, testable in
// plain Node. The server decides everything; the app only mirrors its note rule so the counter tells the truth.
export const CATEGORIES = ["child_safety", "intimate_imagery", "self_harm", "violence_threat", "harassment", "hate",
  "impersonation", "spam", "other"] as const;
export type Category = (typeof CATEGORIES)[number];
export const NOTE_MAX = 500;
export type Receipt = { receipt_id: string; status: string; received_at: string };
export type ReportState = "received" | "in_review" | "reviewed";
export type MyReport = { receipt_id: string; kind: string; category: string; state: ReportState; received_at: string; reviewed_at: string | null };
export type MyReportsPage = { reports: MyReport[]; next_cursor: string | null };

/** The note's length the way the server counts it: NFC, trimmed, in code points. */
export function noteLength(note: string): number {
  return [...note.normalize("NFC").trim()].length;
}

/** The key for a refused report. The answer never says anything about the person reported (REQ-120). */
export function reportMessageKey(status: number, code?: string):
  "safety.report.self" | "safety.report.limit" | "safety.report.noteInvalid" | "safety.report.failed" {
  if (code === "report_self") return "safety.report.self";
  if (status === 429 && code === "report_limit") return "safety.report.limit";
  if (code === "report_note_invalid" || code === "report_note_too_long") return "safety.report.noteInvalid";
  return "safety.report.failed";
}

/** The short reference shown after a report: the last 8 characters of the receipt. */
export function receiptRef(id: string): string {
  return id.slice(-8);
}

export const STATE_KEY = {
  received: "safety.state.received", in_review: "safety.state.in_review", reviewed: "safety.state.reviewed",
} as const;

/** Pages of my reports, in order, without duplicates. */
export function mergeReports(pages: MyReport[][]): MyReport[] {
  const seen = new Set<string>();
  return pages.flat().filter((r) => !seen.has(r.receipt_id) && !!seen.add(r.receipt_id));
}
