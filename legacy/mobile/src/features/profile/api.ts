// Tribe 17 P2: the profile routes through the auth client (T11 retry and one Idempotency-Key per action,
// the session refresh, T12 client protocol). Query keys carry the account id; sign-out clears the whole cache (T9-R1).
import { authed } from "@/src/features/auth/session";

import type { FieldChange, FieldName, Profile } from "./logic";

export type Preview = { as: "guest" | "campus"; fields: Partial<Record<FieldName, string | { asset_id: string } | null>> };

export const keys = {
  me: (account: string) => ["profile", account, "me"] as const,
  preview: (account: string, as: "guest" | "campus") => ["profile", account, "preview", as] as const,
};

export const getMe = () => authed<Profile>("/api/v1/profile/me");

export const saveMe = (expected_rev: number, fields: Partial<Record<FieldName, FieldChange>>) =>
  authed<Profile>("/api/v1/profile/me", { method: "PATCH", body: { expected_rev, fields } });

export const getPreview = (as: "guest" | "campus") => authed<Preview>(`/api/v1/profile/me/preview?as=${as}`);

// ---- T17 P3: the avatar. Upload through the T16 contract (reserve, PUT), then the server sanitises and swaps.
type Reserved = { upload_id: string; upload_grant: string };

export { keysAvatar } from "./api-keys.mjs";

export async function uploadAvatar(file: Blob, type: string, rev: number, onStep: (s: "uploading" | "checking") => void) {
  onStep("uploading");
  const g = await authed<Reserved>("/api/v1/storage/uploads", { method: "POST", body: { purpose: "avatar", content_type: type, size: file.size } });
  if (!g.ok) return g;
  const put = await authed<unknown>(`/api/v1/storage/uploads/${g.data.upload_id}`, {
    method: "PUT", raw: { body: file, contentType: type, headers: { "x-upload-grant": g.data.upload_grant } },
  });
  if (!put.ok) return put;
  onStep("checking");
  return authed<Profile>("/api/v1/profile/me/avatar", { method: "POST", body: { upload_id: g.data.upload_id, profile_rev: rev } });
}

export const removeAvatar = (rev: number) => authed<Profile>(`/api/v1/profile/me/avatar?profile_rev=${rev}`, { method: "DELETE" });

/** The served variant's bytes, in memory: a read grant (header, never a URL), then the media read. */
export async function avatarBytes(assetId: string): Promise<ArrayBuffer | null> {
  const g = await authed<{ read_grant: string }>(`/api/v1/storage/assets/${assetId}/read-grant`, { method: "POST" });
  if (!g.ok) return null;
  const r = await authed<ArrayBuffer>(`/api/v1/storage/media/${assetId}`, { raw: { bytes: true, headers: { "x-read-grant": g.data.read_grant } } });
  return r.ok ? r.data : null;
}
