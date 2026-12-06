// Tribe 20 P3b (CS-138, REQ-182, REQ-183, JRN-126): pure helpers for the legal case view and the deadline
// banners. The server decides: a legal case reaches only a legal lead (purpose `legal`), its IST strings are the
// server's, the queue banner comes from the watcher's `escalated_p80` counts. Testable in plain Node.
import type { CaseRead, Queue, Vocab } from "./console-logic";

export type LegalCase = {
  authority: string; instruction: string; verification: string; state: string; received_at: string; received_at_ist: string;
};

/** The one action each instruction is applied with (backend `policy.LEGAL_INSTRUCTIONS`). */
export const LEGAL_ACTION: Record<string, string> = { restrict: "hide_profile", remove_avatar: "remove_avatar", preserve: "preserve" };

export function legalView(l: LegalCase, dueIst: string | null | undefined) {
  return {
    instructionKey: `safety.legal.instruction.${l.instruction}`,
    authorityKey: `safety.legal.authority.${l.authority}`,
    stateKey: `safety.legal.state.${l.state}`,
    received: l.received_at_ist,
    due: dueIst ?? "",
  };
}

/** The case's clock from `received_at` to `due_at`: which escalation it has passed now (the watcher's 50%/80%). */
export function escalation(startIso: string, dueIso: string, nowMs: number): "p80" | "p50" | null {
  const s = Date.parse(startIso), e = Date.parse(dueIso);
  if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return Number.isNaN(e) || nowMs < e ? null : "p80";
  const f = (nowMs - s) / (e - s);
  return f >= 0.8 ? "p80" : f >= 0.5 ? "p50" : null;
}

/** REQ-183: the queues banner while any L or S0 case is past 80% (the server's flag). */
export function queuesBanner(queues: Record<string, Queue> | undefined): boolean {
  return ["L", "S0"].some((l) => (queues?.[l]?.escalated_p80 ?? 0) > 0);
}

/** The vocab the action panel offers: for a legal case only the instructed action, and only while it is received
 * (the server sent the case, so the viewer is a legal lead); otherwise the server's vocab as is. */
export function legalVocab(c: CaseRead): Vocab {
  if (!c.legal) return c.vocab;
  const a = LEGAL_ACTION[c.legal.instruction];
  return { ...c.vocab, actions: c.legal.state === "received" && a ? [a] : [], escalate_lanes: [] };
}
