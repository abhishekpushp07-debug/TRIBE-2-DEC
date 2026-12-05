// Tribe 18 P1 (CS-022): the block routes and another member's card, through the auth client (T11 retry and one
// Idempotency-Key per action, the session refresh, T12 problems). Query keys carry the account id; sign-out clears
// the whole cache (T9-R1), so nothing about one account's blocks survives into the next.
import { authed } from "@/src/features/auth/session";

import type { BlockedPage, Card, Duration, MutedPage } from "./logic";

export const keys = {
  card: (account: string, handle: string) => ["relationships", account, "card", handle] as const,
  blocked: (account: string) => ["relationships", account, "blocked"] as const,
  muted: (account: string) => ["relationships", account, "muted"] as const,
};

export const getCard = (handle: string) => authed<Card>(`/api/v1/profiles/${encodeURIComponent(handle)}/card`);

export const block = (handle: string) =>
  authed<{ handle: string; blocked: boolean }>("/api/v1/blocks", { method: "POST", body: { handle } });

export const unblock = (handle: string) =>
  authed<{ handle: string; blocked: boolean }>(`/api/v1/blocks/${encodeURIComponent(handle)}`, { method: "DELETE" });

export const listBlocked = (cursor?: string | null) =>
  authed<BlockedPage>(cursor ? `/api/v1/blocks?cursor=${encodeURIComponent(cursor)}` : "/api/v1/blocks");

// T18 P2 (CS-023): mutes. Viewer-only: the other person is never told and sees nothing change.
export const mute = (handle: string, duration: Duration) =>
  authed<{ handle: string; muted: boolean; until: string | null }>("/api/v1/mutes", { method: "POST", body: { handle, duration } });

export const unmute = (handle: string) =>
  authed<{ handle: string; muted: boolean }>(`/api/v1/mutes/${encodeURIComponent(handle)}`, { method: "DELETE" });

export const listMuted = (cursor?: string | null) =>
  authed<MutedPage>(cursor ? `/api/v1/mutes?cursor=${encodeURIComponent(cursor)}` : "/api/v1/mutes");
