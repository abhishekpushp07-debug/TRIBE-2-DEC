// Tribe 18 P1/P2 (mirrors mobile features/relationships/api.ts): the block and mute routes and another member's card,
// through the one web client (T11 retry and one Idempotency-Key per action, the session refresh, T12 problems).
import { authed } from "../auth/session";

const enc = encodeURIComponent;

export const getCard = (handle) => authed(`/api/v1/profiles/${enc(handle)}/card`);

export const block = (handle) => authed("/api/v1/blocks", { method: "POST", body: { handle } });

export const unblock = (handle) => authed(`/api/v1/blocks/${enc(handle)}`, { method: "DELETE" });

export const listBlocked = (cursor) => authed(cursor ? `/api/v1/blocks?cursor=${enc(cursor)}` : "/api/v1/blocks");

// T18 P2: mutes. Viewer-only: the other person is never told and sees nothing change.
export const mute = (handle, duration) => authed("/api/v1/mutes", { method: "POST", body: { handle, duration } });

export const unmute = (handle) => authed(`/api/v1/mutes/${enc(handle)}`, { method: "DELETE" });

export const listMuted = (cursor) => authed(cursor ? `/api/v1/mutes?cursor=${enc(cursor)}` : "/api/v1/mutes");
