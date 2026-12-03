// AItools link (Tribe 7 P6, D-18): pure rules, testable with node --test.
// The row shows only when `aitools.link` is on AND the registry gives a plain https destination. The app opens exactly
// that URL and adds nothing: no account, token, query or file.

export type ToolsRow = { kind: "hidden" } | { kind: "link"; url: string } | { kind: "unavailable" };

export const strings = {
  title: "Tools",
  subtitle: "AItools · opens in your browser",
  unavailable: "Tools are unavailable right now",
  a11yHint: "Opens AItools in your browser. Nothing from your account is shared.",
} as const;

/** A plain https URL with a host and no user info, or null. */
export function safeUrl(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || !u.hostname || u.username || u.password) return null;
  return raw.trim(); // exactly the registry URL, not a normalised rewrite
}

/** flagOn: the verified `aitools.link` flag. link: what the link endpoint said (undefined = not fetched yet,
 * "error" = the endpoint could not be reached). */
export function rowState(flagOn: boolean, link: { url: unknown } | "error" | undefined): ToolsRow {
  if (!flagOn || link === undefined) return { kind: "hidden" };
  if (link === "error") return { kind: "unavailable" };
  const url = safeUrl(link.url);
  return url ? { kind: "link", url } : { kind: "hidden" };
}
