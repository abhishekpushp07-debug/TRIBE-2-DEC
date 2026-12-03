// AItools link rules (mirrors mobile aitools-link/link.ts; differential test in scripts/__tests__/tools.test.mjs).
// The row shows only when `aitools.link` is on AND the registry gives a plain https destination. The app opens exactly
// that URL and adds nothing: no account, token, query or file.
export { toolsStrings as strings } from "../../generated/strings.js";

/** A plain https URL with a host and no user info, or null. */
export function safeUrl(raw) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  let u;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || !u.hostname || u.username || u.password) return null;
  return raw.trim(); // exactly the registry URL, not a normalised rewrite
}

/** flagOn: the verified flag. link: the endpoint's answer (undefined = not fetched yet, "error" = unreachable). */
export function rowState(flagOn, link) {
  if (!flagOn || link === undefined) return { kind: "hidden" };
  if (link === "error") return { kind: "unavailable" };
  const url = safeUrl(link.url);
  return url ? { kind: "link", url } : { kind: "hidden" };
}
