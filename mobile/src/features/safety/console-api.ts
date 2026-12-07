// Tribe 19 P3b (CS-136): the staff routes through the auth client (T11 retry and one Idempotency-Key per action,
// the session refresh, T12 problems). Query keys carry the account id; sign-out clears the whole cache (T9-R1), so
// a decoded subject avatar never outlives the session. Every staff route answers the canonical 404 to non-staff.
import { authed } from "@/src/features/auth/session";

import type { ActionChoice, CaseRead, Claim, Evidence, Queues, StaffMe } from "./console-logic";
import { actionBody } from "./console-logic";

const S = "/api/v1/safety";

export const consoleKeys = {
  me: (account: string) => ["safety", account, "staff-me"] as const,
  queues: (account: string) => ["safety", account, "queues"] as const,
  case: (account: string, id: string) => ["safety", account, "case", id] as const,
  avatar: (account: string, asset: string) => ["safety", account, "case-avatar", asset] as const,
};

export const staffMe = () => authed<StaffMe>(`${S}/staff/me`);
export const queues = () => authed<Queues>(`${S}/queues`);
export const claimNext = () => authed<{ claim: Claim | null }>(`${S}/claims`, { method: "POST" });
export const renew = (id: string) => authed<Claim>(`${S}/claims/${id}/renew`, { method: "POST" });
export const release = (id: string) => authed<unknown>(`${S}/claims/${id}`, { method: "DELETE" });
export const readCase = (id: string) => authed<CaseRead>(`${S}/cases/${id}`);
/** T20 P1 (REQ-162, REQ-165): the audited evidence read, purpose `review`. Never cached: not a query, no key. */
export const readEvidence = (id: string) =>
  authed<Evidence>(`${S}/cases/${id}/evidence`, { method: "POST", body: { purpose: "review" } });
/** T21 P1 (REQ-190): a lead lifts an active restriction, with a reason code (one Idempotency-Key per tap). */
export const liftRestriction = (restrictionId: string, reasonCode: string) =>
  authed<{ restriction_id: string; state: string }>(`${S}/restrictions/${restrictionId}/lift`, { method: "POST", body: { reason_code: reasonCode } });
export const act = (c: CaseRead, ch: ActionChoice) =>
  authed<{ case_id: string; state: string; action: string }>(`${S}/cases/${c.case_id}/actions`, { method: "POST", body: actionBody(c, ch) });

/** The subject's avatar bytes, in memory only (D-57), through the staff-bound read grant the case read issued. */
export async function caseAvatarBytes(assetId: string, grant: string): Promise<ArrayBuffer | null> {
  const r = await authed<ArrayBuffer>(`/api/v1/storage/media/${assetId}`, { raw: { bytes: true, headers: { "x-read-grant": grant } } });
  return r.ok ? r.data : null;
}
