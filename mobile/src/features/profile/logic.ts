// Tribe 17 P2 (CS-020): the pure part of Edit profile, so it runs in plain Node tests.
// - A draft per field (value and audience). Only changed fields are sent, with the profile_rev last seen.
// - A 409 keeps the draft exactly as typed; Reload takes the newer rev and keeps the draft (JRN-73).
// - Problem codes map to string keys; a message never echoes a value (REQ-93).
import type { StringKey } from "../../i18n/strings";

export type FieldName = "display_name" | "headline" | "pronouns" | "avatar";
/** P3: the avatar has an audience like every field; its value is set only by the photo controls. */
export const FIELDS: FieldName[] = ["display_name", "headline", "pronouns", "avatar"];
export type TextField = Exclude<FieldName, "avatar">;
export const TEXT_FIELDS: TextField[] = ["display_name", "headline", "pronouns"];
export type Kind = "owner" | "campus" | "public";
export const KINDS: Kind[] = ["owner", "campus", "public"];
export const MAX: Record<TextField, number> = { display_name: 40, headline: 120, pronouns: 20 };

export type FieldOut = { value: string | { asset_id: string } | null; audience: string };
export type Profile = {
  handle: string | null;
  public_eligible: boolean;
  profile_rev: number;
  policy_epoch: number;
  fields: Record<FieldName, FieldOut>;
};
export type Draft = Record<FieldName, { value: string; audience: Kind }>;
export type FieldChange = { value?: string; audience?: Kind; public_assent?: boolean };

function kind(a: string): Kind {
  return (KINDS as string[]).includes(a) ? (a as Kind) : "owner";
}

export function draftFrom(p: Profile): Draft {
  const d = {} as Draft;
  for (const f of FIELDS) {
    const v = p.fields[f]?.value;
    d[f] = { value: typeof v === "string" ? v : "", audience: kind(p.fields[f]?.audience ?? (f === "avatar" ? "campus" : "owner")) };
  }
  return d;
}

/** Public can be picked only while the account is eligible (false for everyone until campus verification). */
export function kindAvailable(k: Kind, eligible: boolean): boolean {
  return k !== "public" || eligible;
}

/** The PATCH fields: only what differs from the server copy. A field that ends up Public carries the assent. */
export function changes(draft: Draft, server: Profile, assented: ReadonlySet<FieldName>): Partial<Record<FieldName, FieldChange>> {
  const out: Partial<Record<FieldName, FieldChange>> = {};
  for (const f of FIELDS) {
    const was = server.fields[f];
    const ch: FieldChange = {};
    if (f !== "avatar" && draft[f].value !== (typeof was?.value === "string" ? was.value : "")) ch.value = draft[f].value;
    if (draft[f].audience !== kind(was?.audience ?? (f === "avatar" ? "campus" : "owner"))) ch.audience = draft[f].audience;
    if (Object.keys(ch).length === 0) continue;
    if (draft[f].audience === "public") ch.public_assent = assented.has(f);
    out[f] = ch;
  }
  return out;
}

export type ProblemLike = { status: number; code?: string; field?: string; rule?: string; busy?: boolean };

export function messageKey(p: ProblemLike): { key: StringKey; field?: FieldName } {
  const field = (FIELDS as string[]).includes(p.field ?? "") ? (p.field as FieldName) : undefined;
  if (p.status === 0) return { key: "auth.network" };
  if (p.busy) return { key: "common.tryAgainMoment" };
  switch (p.code) {
    case "profile_conflict":
      return { key: "profile.conflict" };
    case "profile_public_ineligible":
      return { key: "profile.publicIneligible", field };
    case "profile_public_assent_required":
      return { key: "profile.assentRequired", field };
    case "profile_audience_unavailable":
      return { key: "profile.audienceUnavailable", field };
    case "profile_invalid":
      if (p.rule === "length" && field && field !== "avatar") return { key: `profile.invalid.length.${field}`, field };
      if (p.rule === "forbidden_character") return { key: "profile.invalid.forbidden_character", field };
      if (p.rule === "no_links_or_emails") return { key: "profile.invalid.no_links_or_emails", field };
      return { key: "profile.invalid.other", field };
    default:
      return { key: "profile.saveFailed" };
  }
}

export type EditState = { server: Profile; draft: Draft; conflict: boolean; reloaded: boolean };

export function start(p: Profile): EditState {
  return { server: p, draft: draftFrom(p), conflict: false, reloaded: false };
}

/** A 409: nothing typed is lost; the prompt offers Reload. */
export function onConflict(s: EditState): EditState {
  return { ...s, conflict: true, reloaded: false };
}

/** Reload: the newer server copy (and its rev) becomes the base. A field this device changed keeps exactly what
 *  was typed; a field it did not touch takes the newer value, so the other device's edit is not overwritten. */
export function onReload(s: EditState, latest: Profile): EditState {
  const before = draftFrom(s.server);
  const fresh = draftFrom(latest);
  const draft = {} as Draft;
  for (const f of FIELDS) {
    const touched = s.draft[f].value !== before[f].value || s.draft[f].audience !== before[f].audience;
    draft[f] = touched ? s.draft[f] : fresh[f];
  }
  return { server: latest, draft, conflict: false, reloaded: true };
}

export function onSaved(latest: Profile): EditState {
  return start(latest);
}

/** The avatar's asset id from a profile or a card field, if any. */
export function avatarId(v: unknown): string | null {
  return v && typeof v === "object" && typeof (v as { asset_id?: unknown }).asset_id === "string" ? (v as { asset_id: string }).asset_id : null;
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** In-memory bytes to a data URI (D-57: the decrypted avatar never touches a disk cache and no grant is in a URL). */
export function dataUri(bytes: ArrayBuffer, type = "image/webp"): string {
  const b = new Uint8Array(bytes);
  let out = "";
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : "=") + (i + 2 < b.length ? B64[n & 63] : "=");
  }
  return `data:${type};base64,${out}`;
}

export type PhotoStep = "idle" | "uploading" | "checking" | "done" | "failed";

export function photoMessageKey(p: ProblemLike): StringKey {
  switch (p.code) {
    case "avatar_corrupt": return "profile.photo.corrupt";
    case "avatar_too_large_image": return "profile.photo.tooLarge";
    case "avatar_type_mismatch": case "type_mismatch": case "type_not_allowed": return "profile.photo.type";
    case "too_large": return "profile.photo.tooBig";
    case "storage_quota": return "profile.photo.quota";
    case "storage_unavailable": case "storage_paused": return "profile.photo.unavailable";
    case "avatar_upload_invalid": return "profile.photo.uploadInvalid";
    case "profile_conflict": return "profile.photo.conflict"; // T17-R1: every photo failure says the photo stays
    default: return "profile.photo.failed"; // network included: the message still says the current photo stays
  }
}
