// Tribe 21 P4b (CS-139, REQ-198, REQ-199, JRN-135): pure helpers for the restrict picker, the lead's Lift and the
// member's inline restriction notice, testable in plain Node. The server decides everything: the capabilities, the
// durations and the reason codes come from the case read's vocab; the subject's active restrictions from the case
// read; a refused write answers `403 restricted {capability, until}`; my own restrictions come from my notices.
// `safety.report` is never restrictable, so it never shows a notice. Dates show in IST; the stored value is UTC.
import { appealBy } from "./appeal-logic";

export const NEVER_RESTRICTED = "safety.report";
export type Refusal = { capability: string; until: string };
export type ActiveRestriction = { restriction_id: string; capabilities: string[]; until: string };

/** REQ-199: a `403 restricted` answer as the notice shows it; any other answer (or `safety.report`) is not one. */
export function refusalFrom(p: { status: number; code?: string; capability?: unknown; until?: unknown } | null | undefined): Refusal | null {
  if (!p || p.status !== 403 || p.code !== "restricted") return null;
  if (typeof p.capability !== "string" || typeof p.until !== "string" || p.capability === NEVER_RESTRICTED) return null;
  return { capability: p.capability, until: p.until };
}

type WithRestriction = { restriction?: { capabilities: string[]; until: string; state: string } };

/** Before the attempt: my active restriction on this capability, from my notices (the latest end), or null. */
export function activeFor(notices: WithRestriction[], capability: string, nowMs: number): Refusal | null {
  if (capability === NEVER_RESTRICTED) return null;
  let best: Refusal | null = null;
  for (const n of notices) {
    const r = n.restriction;
    if (!r || r.state !== "active" || !r.capabilities.includes(capability) || !(Date.parse(r.until) > nowMs)) continue;
    if (!best || Date.parse(r.until) > Date.parse(best.until)) best = { capability, until: r.until };
  }
  return best;
}

/** The server's refusal wins over the read (it is the newer answer); either may be missing. */
export const noticeFor = (refusal: Refusal | null, read: Refusal | null): Refusal | null =>
  refusal && refusal.capability !== NEVER_RESTRICTED ? refusal : read;

/** "Until" as the last minute before the end, in IST, whatever the device's zone. */
export const untilShown = (untilIso: string, locale: string) => appealBy(untilIso, locale);

/** REQ-198: the picker's choices, from the server's vocab only (an older server sends none: no picker). */
export function restrictChoices(v: { restrict_capabilities?: string[]; restrict_durations?: string[] } | undefined) {
  return { capabilities: v?.restrict_capabilities ?? [], durations: v?.restrict_durations ?? [] };
}

/** Lift is for a lead only; a moderator never sees it (the server refuses them too). */
export const canLift = (role: string | null | undefined) => role === "lead";

export type LiftOutcome =
  | { kind: "done" }
  | { kind: "refresh"; key: "safety.console.err.lift_not_active" | "safety.console.err.lift_gone" }
  | { kind: "failed"; key: "safety.console.err.invalid" | "safety.console.err.failed" };

/** The lift answer: 409 (no longer active) and 404 (gone) reload the case with their own message. */
/** T21 P4c (D-109): the rows the lead still sees: a row lifted with a 200 leaves at once, before the reload lands. */
export const rowsShown = (rows: ActiveRestriction[], gone: string[]) => rows.filter((r) => !gone.includes(r.restriction_id));
export const goneAfter = (gone: string[], id: string, o: LiftOutcome) => (o.kind === "done" ? [...gone, id] : gone);

export function liftOutcome(ok: boolean, status: number): LiftOutcome {
  if (ok) return { kind: "done" };
  if (status === 409) return { kind: "refresh", key: "safety.console.err.lift_not_active" };
  if (status === 404) return { kind: "refresh", key: "safety.console.err.lift_gone" };
  if (status === 422) return { kind: "failed", key: "safety.console.err.invalid" };
  return { kind: "failed", key: "safety.console.err.failed" };
}
