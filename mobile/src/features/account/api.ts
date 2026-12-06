// Tribe 18 P3c (CS-024): the deletion routes through the auth client (T11 retry and one Idempotency-Key per action,
// the session refresh, T12 problems). The query key carries the account id; sign-out clears the whole cache (T9-R1).
import { authed } from "@/src/features/auth/session";
import { storage } from "@/src/utils/storage";

import type { Deletion } from "./logic";

const BASE = "/api/v1/account/deletion";
/** The pending deletion's date, kept on the device so Welcome can say the account is closed after the erase. */
export const REMEMBER_KEY = "tribe_deletion_effective_at";

export const keys = { deletion: (account: string) => ["account", account, "deletion"] as const };

export const getDeletion = () => authed<Deletion>(BASE);

export const sendCode = () => authed<{ status: string; expires_in: number }>(`${BASE}/code`, { method: "POST" });

/** With the emailed code, or with none when the sign-in on this device is under 10 minutes old. */
export const requestDeletion = (code?: string) =>
  authed<Deletion>(BASE, { method: "POST", body: code ? { code } : {} });

export const cancelDeletion = (rev: number) => authed<Deletion>(`${BASE}?rev=${rev}`, { method: "DELETE" });

export async function remember(d: Deletion | null | undefined): Promise<void> {
  if (d?.state === "pending" && d.effective_at) await storage.setItem(REMEMBER_KEY, d.effective_at);
  else if (d) await storage.removeItem(REMEMBER_KEY);
}

export const remembered = () => storage.getItem<string | null>(REMEMBER_KEY, null);
export const forget = () => storage.removeItem(REMEMBER_KEY);
