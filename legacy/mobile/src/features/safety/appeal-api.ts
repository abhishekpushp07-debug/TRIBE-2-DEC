// Tribe 20 P2b (CS-137): the member's notices and appeals, and the console's appeal case, through the auth client
// (T11 retry, the session refresh, T12 problems). An appeal Submit passes its own Idempotency-Key, so a retry after
// a timeout is the same request (REQ-168). Query keys carry the account id; sign-out clears the cache (T9-R1).
import { authed } from "@/src/features/auth/session";

import type { Appeal, AppealCase, AppealChoice, NoticesPage } from "./appeal-logic";
import { appealBody } from "./appeal-logic";

const S = "/api/v1/safety";

export const noticeKeys = { mine: (account: string) => ["safety", account, "notices"] as const };
export const appealKeys = { case: (account: string, id: string) => ["safety", account, "appeal", id] as const };

export const listNotices = (cursor?: string | null) =>
  authed<NoticesPage>(cursor ? `${S}/notices/mine?cursor=${encodeURIComponent(cursor)}` : `${S}/notices/mine`);

export const submitAppeal = (decisionId: string, statement: string, key: string) =>
  authed<Appeal>(`${S}/appeals`, { method: "POST", body: { decision_id: decisionId, statement }, idempotencyKey: key });

export const readAppeal = (id: string) => authed<AppealCase>(`${S}/appeals/${id}`);

export const decideAppeal = (c: AppealCase, ch: AppealChoice) =>
  authed<{ case_id: string; outcome: string; effect: string }>(`${S}/appeals/${c.case_id}/decisions`, { method: "POST", body: appealBody(c, ch) });
