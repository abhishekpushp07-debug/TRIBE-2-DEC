// P006 H: until sign-in exists (P007), fixture accounts stand in. The secure store holds the chosen account or the
// signed-out marker, so a sign-out survives a reload; only the first run starts as Account A.
export const FIXTURE_IDS = ["acct-a", "acct-b"] as const;
export const SIGNED_OUT = "signed-out";
export function initialAccount(stored: string | null): string | null {
  if (stored === null) return "acct-a";
  return (FIXTURE_IDS as readonly string[]).includes(stored) ? stored : null;
}
