// Tribe 18 P1 (CS-022): the block routes and another member's card, through the auth client (T11 retry and one
// Idempotency-Key per action, the session refresh, T12 problems). Query keys carry the account id; sign-out clears
// the whole cache (T9-R1), so nothing about one account's blocks survives into the next.
import { authed } from "@/src/features/auth/session";

import type { BlockedPage, Card } from "./logic";

export const keys = {
  card: (account: string, handle: string) => ["relationships", account, "card", handle] as const,
  blocked: (account: string) => ["relationships", account, "blocked"] as const,
};

export const getCard = (handle: string) => authed<Card>(`/api/v1/profiles/${encodeURIComponent(handle)}/card`);

export const block = (handle: string) =>
  authed<{ handle: string; blocked: boolean }>("/api/v1/blocks", { method: "POST", body: { handle } });

export const unblock = (handle: string) =>
  authed<{ handle: string; blocked: boolean }>(`/api/v1/blocks/${encodeURIComponent(handle)}`, { method: "DELETE" });

export const listBlocked = (cursor?: string | null) =>
  authed<BlockedPage>(cursor ? `/api/v1/blocks?cursor=${encodeURIComponent(cursor)}` : "/api/v1/blocks");
