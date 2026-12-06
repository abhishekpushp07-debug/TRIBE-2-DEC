# 0009 · Integration seams: one provider registry, verified webhooks, rotating credentials, one outbound client, kill switch and custody
- Status: Accepted
- Date: 2026-12-03 (UTC)
- Deciders: builder E1, under root's Tribe 7 brief. Related: D-15, D-18, D-27, decisions 0005 (outbox), 0007 (flags) and 0008 (release).

## Decision
1. **Registry.** `backend/modules/integrations/registry.py` is the only list of outside services. Each entry's scopes must stay within its declared minimum, and it must have a kill-switch flag from the Tribe 5 registry (flag on = usable). A bad entry refuses startup.
2. **Webhooks.** Checks run in this order: provider usable → HMAC-SHA256 signature over `"<ts>." + body` → freshness ±300 s → event shape → apply.
   - Apply is a single-document atomic write: a higher `seq` and an unseen event ID move the state, and the internal event goes to the record's embedded outbox in the same write (decision 0005).
   - No consumer relays that outbox yet; the first consumer's tribe wires the Tribe 3 relay.
3. **Server context.** Provider usability is evaluated in the server's own context: the deployment environment, no campus, and the minimum app version. Requests from providers carry no client version.
4. **Credentials (P3).** Each provider's credentials are named env vars `CURRENT`, `NEXT` and `OVERLAP_UNTIL`.
   - **Rotation:** both are accepted during the overlap, then only `NEXT`.
   - **Startup check:** never raises. A malformed credential, or a `NEXT` without an overlap end, marks the provider degraded, which makes it unusable. The app still starts.
   - **Values:** never printed, recorded or returned.
5. **Outbound client (P4).** `integrations/client.py` is the only way out. Every call has:
   - a kill-switch gate;
   - a per-call deadline that includes the gates;
   - an aggregate request budget;
   - retries only for `retry_on` classes, with full jitter;
   - a circuit breaker: 5 failures, a 30 s cool-down, one half-open probe;
   - single-flight on (provider, op, key);
   - async only.
6. **Kill switch and custody (P5).** `ops disable` is a Tribe 5 emergency-off on the kill-switch flag (audited).
   - **While disabled:** calls fall back with no upstream call, webhooks answer 404, and references read "unavailable".
   - **Custody report:** references, credential names, data to delete, and owner.
7. **AItools (P6, D-18).** A plain link out.
   - The destination lives in the registry, empty for now.
   - It sits behind `aitools.link`, which is off.
   - It opens in the system browser with nothing appended.

## Known limits
- **Outbox relay:** no consumer relays the embedded outbox yet.
- **Local state:** the circuit-breaker and single-flight state is per process.
- **Kill-switch delay:** it takes effect within about 2 s (flag epoch plus the 1 s usability cache).
- **Provider status:** `/api/v1/integrations/status` shows every provider's state (enabled, disabled, degraded or blocked) without authentication. It reveals which vendors exist, but no secrets.
- **Profile row icon:** there is no outbound-link icon key yet, so the row has none while it is available.
