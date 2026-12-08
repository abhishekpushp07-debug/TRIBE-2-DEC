// P005 F (REQ-1405): use a session, grant, consent or staff access after it expired or was revoked.
//   await useAfterExpiry(byClock("grant", clock, grant.expires_at), () => callThatNeedsTheGrant())
// Sessions are revoked for real through the D-144 epoch bump; the other kinds get real tables in later phases and
// plug in through byClock (an expiry time) or byRevoke (a revoke call).
export const ALL_KINDS = ["session", "grant", "consent", "staff_access"] as const;
export type Kind = (typeof ALL_KINDS)[number];
export type Expirable = { kind: Kind; expire(): Promise<void> };
const check = (k: string): Kind => { if (!(ALL_KINDS as readonly string[]).includes(k)) throw new Error(`unknown kind "${k}"`); return k as Kind; };
export async function useAfterExpiry<T>(e: Expirable, attempt: () => Promise<T>): Promise<T> { await e.expire(); return attempt(); }
export const byClock = (kind: string, clock: { now(): Date; advance(ms: number): void }, expiresAt: Date): Expirable =>
  ({ kind: check(kind), expire: async () => { clock.advance(Math.max(0, expiresAt.getTime() - clock.now().getTime()) + 1); } });
export const byRevoke = (kind: string, revoke: () => Promise<void>): Expirable => ({ kind: check(kind), expire: revoke });
/** Until A02 (P007) gives real sessions, the probe's log-out-everywhere stands in for revoking a session (V-33). */
export const sessionViaEpoch = (apiUrl: string, actor: string): Expirable => ({ kind: "session", expire: async () => {
  const r = await fetch(`${apiUrl}/api/_probe/logout-everywhere`, { method: "POST", headers: { "content-type": "application/json", "x-probe-actor": actor }, body: "{}" });
  if (r.status !== 200) throw new Error(`logout-everywhere answered ${r.status}`);
} });
