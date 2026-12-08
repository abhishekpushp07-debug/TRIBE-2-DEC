// P007 R–W (REQ-1601..1620): the app's sign-in layer. Plain TypeScript with injected platform pieces, so it is tested in
// node. Session material (the pending attempt and the token) lives only in the secure store; a shared-phone session
// lives in memory only, so closing the app signs it out (Product p060).
type Problem = { code: string; status: number };
type Res<T> = { ok: true; status: number; data: T } | { ok: false; status: number; problem: Problem };
type Init = { method?: string; headers?: Record<string, string>; body?: string };
type Op<T> = (init?: Init) => Promise<Res<T>>;
export type AuthApi = {
  startAuth: Op<{ transactionId: string; authorizeUrl: string; state: string; expiresAt: string }>;
  authCallback: Op<{ sessionToken: string; accountId: string; generation: number; created: boolean; expiresAt: string; separateFromExisting: boolean }>;
  getMe: Op<{ accountId: string; generation: number; shared: boolean }>;
  revokeSessions: Op<{ revoked: number; generation: number }>;
  endSession: Op<{ ended: boolean }>;
};
export type SecureStore = { get(k: string): Promise<string | null>; set(k: string, v: string): Promise<void>; remove(k: string): Promise<void> };
export type AuthDeps = { api: AuthApi; secure: SecureStore; returnRoute: string; random(n: number): Uint8Array; sha256(s: string): Promise<string>; newKey(): string };

/** Product p060, "Exact words for the hard moments": the i18n keys the screens show. */
export const MOMENT_KEYS = {
  expired: "auth.moment.expired", separate: "auth.moment.separate", shared: "auth.moment.shared", revoked: "auth.moment.revoked",
  startFailed: "auth.moment.startFailed", denied: "auth.moment.denied", notEligible: "auth.moment.notEligible", failed: "auth.moment.failed",
} as const;
export type CompleteFail = "expired" | "denied" | "not_eligible" | "failed";
const PENDING = "tribe.session.pending";
const TOKEN = "tribe.session.token";
const b64url = (b: Uint8Array) => { let s = ""; for (const x of b) s += String.fromCharCode(x); return (typeof btoa === "function" ? btoa(s) : Buffer.from(s, "binary").toString("base64")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const json = (key: string, body: unknown, extra: Record<string, string> = {}): Init => ({ headers: { "content-type": "application/json", "idempotency-key": key, ...extra }, body: JSON.stringify(body) });

export function createAuth(d: AuthDeps) {
  let current: { token: string; accountId: string; shared: boolean } | null = null;
  const expired = new Set<() => void>();
  const bearer = (): Record<string, string> => (current ? { authorization: `Bearer ${current.token}` } : {});
  async function forget() { current = null; await d.secure.remove(TOKEN); }
  async function call<T>(fn: (headers: Record<string, string>) => Promise<Res<T>>): Promise<Res<T>> {
    const r = await fn(bearer());
    if (!r.ok && r.status === 401 && current) { await forget(); for (const f of expired) f(); }
    return r;
  }
  return {
    token: () => current?.token ?? null,
    accountId: () => current?.accountId ?? null,
    shared: () => current?.shared ?? false,
    headers: bearer,
    onExpired(f: () => void) { expired.add(f); return () => expired.delete(f); },
    call,
    async begin(o: { shared: boolean; loginHint?: string }): Promise<{ ok: true; authorizeUrl: string } | { ok: false; reason: "start_failed" }> {
      const verifier = b64url(d.random(32)); const codeChallenge = await d.sha256(verifier); const key = d.newKey();
      let r: Res<{ authorizeUrl: string; state: string }>;
      try { r = await d.api.startAuth(json(key, { clientId: "tribe-mobile", returnRoute: d.returnRoute, codeChallenge, codeChallengeMethod: "S256", ...(o.loginHint ? { loginHint: o.loginHint } : {}) })); }
      catch { return { ok: false, reason: "start_failed" }; }
      if (!r.ok) return { ok: false, reason: "start_failed" };
      await d.secure.set(PENDING, JSON.stringify({ state: r.data.state, verifier, shared: o.shared, cbKey: d.newKey() }));
      return { ok: true, authorizeUrl: r.data.authorizeUrl };
    },
    async complete(p: { code?: string | null; state?: string | null; error?: string | null }):
      Promise<{ ok: true; accountId: string; created: boolean; separate: boolean } | { ok: false; reason: CompleteFail; retry?: boolean }> {
      const raw = await d.secure.get(PENDING); const pending = raw ? (JSON.parse(raw) as { state: string; verifier: string; shared: boolean; cbKey: string }) : null;
      if (!pending || !p.state || pending.state !== p.state) return { ok: false, reason: "expired" };
      if (p.error) { await d.secure.remove(PENDING); return { ok: false, reason: p.error === "access_denied" ? "denied" : "failed" }; }
      if (!p.code) return { ok: false, reason: "expired" };
      let r;
      try { r = await d.api.authCallback(json(pending.cbKey, { state: p.state, code: p.code, codeVerifier: pending.verifier, shared: pending.shared })); }
      catch { return { ok: false, reason: "failed", retry: true }; }  // the response was lost: the same key makes the retry safe
      if (!r.ok) {
        if (r.status >= 500) return { ok: false, reason: "failed", retry: true };
        await d.secure.remove(PENDING);
        return { ok: false, reason: r.problem.code === "NOT_ELIGIBLE" ? "not_eligible" : r.problem.code === "STATE_CONSUMED" ? "expired" : "failed" };
      }
      await d.secure.remove(PENDING);
      current = { token: r.data.sessionToken, accountId: r.data.accountId, shared: pending.shared };
      if (!pending.shared) await d.secure.set(TOKEN, JSON.stringify({ token: r.data.sessionToken, accountId: r.data.accountId }));
      return { ok: true, accountId: r.data.accountId, created: r.data.created, separate: r.data.separateFromExisting };
    },
    /** On app start: a stored (non-shared) session is checked with the server before any account data is shown. */
    async restore(): Promise<{ accountId: string; shared: boolean } | null> {
      const raw = await d.secure.get(TOKEN); if (!raw) return null;
      const s = JSON.parse(raw) as { token: string; accountId: string }; current = { ...s, shared: false };
      let r; try { r = await d.api.getMe({ headers: bearer() }); } catch { return { accountId: s.accountId, shared: false }; }  // offline: keep it, check later
      if (!r.ok) { if (r.status === 401) await forget(); else return { accountId: s.accountId, shared: false }; return null; }
      current = { token: s.token, accountId: r.data.accountId, shared: r.data.shared };
      return { accountId: r.data.accountId, shared: r.data.shared };
    },
    async revokeOthers(): Promise<{ ok: true; revoked: number } | { ok: false; reason: "expired" | "failed" }> {
      try {
        const r = await call((h) => d.api.revokeSessions({ method: "POST", headers: { ...h, "idempotency-key": d.newKey() } }));
        return r.ok ? { ok: true, revoked: r.data.revoked } : { ok: false, reason: r.status === 401 ? "expired" : "failed" };
      } catch { return { ok: false, reason: "failed" }; }
    },
    async signOut(): Promise<void> {
      if (current) { const h = bearer(); try { await d.api.endSession({ method: "POST", headers: { ...h, "idempotency-key": d.newKey() } }); } catch { /* offline: the token is forgotten anyway */ } }
      await forget();
    },
  };
}
export type Auth = ReturnType<typeof createAuth>;
