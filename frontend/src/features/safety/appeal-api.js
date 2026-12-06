// Tribe 20 P2b (mirrors mobile features/safety/appeal-api.ts): the member's notices and appeals through the one web
// client (T11 retry, the session refresh, T12 problems). An appeal Submit passes its own Idempotency-Key, so a retry
// after a timeout is the same request (REQ-168). The console's appeal decision (`/decisions`) arrives with 20w-b.
import { authed } from "../auth/session";

const enc = encodeURIComponent;

export const listNotices = (cursor) =>
  authed(cursor ? `/api/v1/safety/notices/mine?cursor=${enc(cursor)}` : "/api/v1/safety/notices/mine");

export const submitAppeal = (decisionId, statement, key) =>
  authed("/api/v1/safety/appeals", { method: "POST", body: { decision_id: decisionId, statement }, idempotencyKey: key });

export const readAppeal = (case_id) => authed(`/api/v1/safety/appeals/${enc(case_id)}`);
