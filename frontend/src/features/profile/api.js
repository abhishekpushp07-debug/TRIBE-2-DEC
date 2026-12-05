// Tribe 17 P2/P3 (mirrors mobile features/profile/api.ts): the profile and storage routes through the one web client
// (T11 retry and one Idempotency-Key per action, the session refresh, the T12 client protocol).
import { authed } from "../auth/session";

const enc = encodeURIComponent;

export const getMe = () => authed("/api/v1/profile/me");

/** `expected_rev` carries the profile_rev last seen (the PATCH body's field name in the contract). */
export const saveMe = (expected_rev, fields) => authed("/api/v1/profile/me", { method: "PATCH", body: { expected_rev, fields } });

export const getPreview = (as) => authed(`/api/v1/profile/me/preview?as=${as}`);

/** Reserve (T16 contract), PUT the raw bytes with the upload grant in a header, then the server sanitises and swaps. */
export async function uploadAvatar(file, type, rev, onStep) {
  onStep("uploading");
  const g = await authed("/api/v1/storage/uploads", { method: "POST", body: { purpose: "avatar", content_type: type, size: file.size } });
  if (!g.ok) return g;
  const put = await authed(`/api/v1/storage/uploads/${enc(g.data.upload_id)}`, {
    method: "PUT", raw: { body: file, contentType: type, headers: { "x-upload-grant": g.data.upload_grant } },
  });
  if (!put.ok) return put;
  onStep("checking");
  return authed("/api/v1/profile/me/avatar", { method: "POST", body: { upload_id: g.data.upload_id, profile_rev: rev } });
}

export const removeAvatar = (rev) => authed(`/api/v1/profile/me/avatar?profile_rev=${rev}`, { method: "DELETE" });

/** The served variant as a Blob, in memory: a read grant (header, never a URL), then the media read. */
export async function avatarBlob(assetId) {
  const g = await authed(`/api/v1/storage/assets/${enc(assetId)}/read-grant`, { method: "POST" });
  if (!g.ok) return null;
  const r = await authed(`/api/v1/storage/media/${enc(assetId)}`, { raw: { bytes: true, headers: { "x-read-grant": g.data.read_grant } } });
  return r.ok ? r.data : null;
}
