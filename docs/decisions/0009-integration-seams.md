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
