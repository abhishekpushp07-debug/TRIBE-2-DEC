// Tribe 19 P3b (mirrors mobile features/safety/console-api.ts): the staff routes through the one web client (T11
// retry and one Idempotency-Key per action, the session refresh, T12 problems). Every staff route answers the
// canonical 404 to non-staff.
import { actionBody } from "./console-logic";
import { authed } from "../auth/session";

const enc = encodeURIComponent;

export const staffMe = () => authed("/api/v1/safety/staff/me");
export const queues = () => authed("/api/v1/safety/queues");
export const claimNext = () => authed("/api/v1/safety/claims", { method: "POST" });
export const renew = (case_id) => authed(`/api/v1/safety/claims/${enc(case_id)}/renew`, { method: "POST" });
export const release = (case_id) => authed(`/api/v1/safety/claims/${enc(case_id)}`, { method: "DELETE" });
export const readCase = (case_id) => authed(`/api/v1/safety/cases/${enc(case_id)}`);
/** T20 P1/P3b: the audited evidence read, purpose `review` (reporter notes) or `legal` (the legal reference). Never
 * cached: the answer lives in the calling component's state only. */
export const readEvidence = (case_id, purpose) =>
  authed(`/api/v1/safety/cases/${enc(case_id)}/evidence`, { method: "POST", body: { purpose } });
export const act = (c, ch) => authed(`/api/v1/safety/cases/${enc(c.case_id)}/actions`, { method: "POST", body: actionBody(c, ch) });

/** The subject's avatar bytes, as a Blob in memory only (D-57), through the staff-bound read grant in a header. */
export async function caseAvatarBlob(assetId, grant) {
  const r = await authed(`/api/v1/storage/media/${enc(assetId)}`, { raw: { bytes: true, headers: { "x-read-grant": grant } } });
  return r.ok ? r.data : null;
}
