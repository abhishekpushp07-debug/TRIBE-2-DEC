// Tribe 19 P1b (CS-133): the report routes through the auth client (T11 retry and one Idempotency-Key per Submit,
// the session refresh, T12 problems). Query keys carry the account id; sign-out clears the cache (T9-R1).
import { authed } from "@/src/features/auth/session";

import type { Category, MyReportsPage, Receipt } from "./logic";

export const keys = { mine: (account: string) => ["safety", account, "mine"] as const };

export const report = (handle: string, category: Category, note: string) =>
  authed<Receipt>("/api/v1/reports", { method: "POST", body: { kind: "profile", handle, category, note } });

export const listMine = (cursor?: string | null) =>
  authed<MyReportsPage>(cursor ? `/api/v1/reports/mine?cursor=${encodeURIComponent(cursor)}` : "/api/v1/reports/mine");
