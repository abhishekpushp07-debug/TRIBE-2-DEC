// Tribe 20 P3b (CS-138, REQ-182, REQ-183, JRN-126): pure helpers for the legal case view and the deadline
// banners. The server decides: a legal case reaches only a legal lead (purpose `legal`), its IST strings are the
// server's, the queue banner comes from the watcher's `escalated_p80` counts. T21 H2 (REQ-187): the allowed action
// for a legal case comes only from the server vocab; there is no client-side instruction mapping. Testable in plain Node.
import type { Queue } from "./console-logic";

export type LegalCase = {
  authority: string; instruction: string; verification: string; state: string; received_at: string; received_at_ist: string;
};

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
