// Tribe 17 P2/P3 (CS-020/021), mirrored from mobile/src/features/profile/logic.ts line for line
// (scripts/__tests__/profile.test.mjs compares the two). Pure, so it runs in plain Node tests.
// - A draft per field (value and audience). Only changed fields are sent, with the profile_rev last seen.
// - A 409 keeps the draft exactly as typed; Reload takes the newer rev and keeps the draft.
// - Problem codes map to string keys; a message never echoes a value.
export const FIELDS = ["display_name", "headline", "pronouns", "avatar"];
export const TEXT_FIELDS = ["display_name", "headline", "pronouns"];
export const KINDS = ["owner", "campus", "public"];
export const MAX = { display_name: 40, headline: 120, pronouns: 20 };

function kind(a) {
  return KINDS.includes(a) ? a : "owner";
}

export function draftFrom(p) {
  const d = {};
  for (const f of FIELDS) {
    const v = p.fields[f]?.value;
    d[f] = { value: typeof v === "string" ? v : "", audience: kind(p.fields[f]?.audience ?? (f === "avatar" ? "campus" : "owner")) };
  }
  return d;
}

/** Public can be picked only while the account is eligible (false for everyone until campus verification). */
export function kindAvailable(k, eligible) {
  return k !== "public" || eligible;
}

/** The PATCH fields: only what differs from the server copy. A field that ends up Public carries the assent. */
export function changes(draft, server, assented) {
  const out = {};
  for (const f of FIELDS) {
    const was = server.fields[f];
    const ch = {};
    if (f !== "avatar" && draft[f].value !== (typeof was?.value === "string" ? was.value : "")) ch.value = draft[f].value;
    if (draft[f].audience !== kind(was?.audience ?? (f === "avatar" ? "campus" : "owner"))) ch.audience = draft[f].audience;
    if (Object.keys(ch).length === 0) continue;
    if (draft[f].audience === "public") ch.public_assent = assented.has(f);
    out[f] = ch;
  }
  return out;
}

export function messageKey(p) {
  const field = FIELDS.includes(p.field ?? "") ? p.field : undefined;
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

export function start(p) {
  return { server: p, draft: draftFrom(p), conflict: false, reloaded: false };
}

/** A 409: nothing typed is lost; the prompt offers Reload. */
export function onConflict(s) {
  return { ...s, conflict: true, reloaded: false };
}

/** Reload: the newer server copy (and its rev) becomes the base. A field this tab changed keeps exactly what was
 *  typed; a field it did not touch takes the newer value, so the other tab's edit is not overwritten. */
export function onReload(s, latest) {
  const before = draftFrom(s.server);
  const fresh = draftFrom(latest);
  const draft = {};
  for (const f of FIELDS) {
    const touched = s.draft[f].value !== before[f].value || s.draft[f].audience !== before[f].audience;
    draft[f] = touched ? s.draft[f] : fresh[f];
  }
  return { server: latest, draft, conflict: false, reloaded: true };
}

export function onSaved(latest) {
  return start(latest);
}

/** The avatar's asset id from a profile or a card field, if any. */
export function avatarId(v) {
  return v && typeof v === "object" && typeof v.asset_id === "string" ? v.asset_id : null;
}

export function photoMessageKey(p) {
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
