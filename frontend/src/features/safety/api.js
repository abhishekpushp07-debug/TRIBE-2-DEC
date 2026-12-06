// Tribe 19 P1b (mirrors mobile features/safety/api.ts): the report routes through the one web client (T11 retry and
// one Idempotency-Key per Submit, the session refresh, T12 problems).
import { authed } from "../auth/session";

export const report = (handle, category, note) =>
  authed("/api/v1/reports", { method: "POST", body: { kind: "profile", handle, category, note } });

export const listMine = (cursor) =>
  authed(cursor ? `/api/v1/reports/mine?cursor=${encodeURIComponent(cursor)}` : "/api/v1/reports/mine");
