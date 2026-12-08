# P007 Requirement: A02 Sign-up and account recovery

- **Phase version:** try-P007
- **Overall goal:** a person starts and finishes sign-in through the approved issuer with PKCE, opens a "Find my work" recovery request and follows its status, and revokes their own other sessions from any signed-in device. Exactly as ED03 A02 (p055–062) and V3 S13/S24 + Step 02 (p942).
- **Context:**
  - full pockets `../phases/P007.md` (26, A–Z);
  - verbatim packet `../digest/features/A02.md`;
  - V3 `../digest/v3-units/S13.md`, `S24.md`, `../digest/v3-steps/STEP02.md`;
  - harness `../P005/usage-contract.md`;
  - rules `../README.md`.
- **Path note:** the books write `/v1/...`. On this preview every route is served as `/api/v1/...` (the ingress prefix). The contract carries the `/api` server base.
- **Issuer (D-130, V-07):** the books' decision is one issuer across clients (Keycloak, or a managed OIDC alternative).
  - For now: a **local OIDC issuer double** (ephemeral keys, PKCE S256, nonce, state), dev and preview only, behind the issuer adapter. The real issuer is an owner choice.
  - The double must refuse to start in a production build.

## Functional requirements
- REQ-1601 [always] The system shall keep one account per (issuer, subject) pair by a unique constraint. Email alone shall never join accounts.
- REQ-1602 [event] When a sign-in starts, the system shall create one attempt bound to state, nonce and a PKCE S256 challenge, and return the issuer authorization URL.
- REQ-1603 [unwanted] If the return route is not registered, then the system shall refuse with 400 `CLIENT_NOT_REGISTERED` and create no rows.
- REQ-1604 [event] When the callback arrives with a valid code, state and verifier, the system shall verify the issuer response (signature, iss, aud, nonce, expiry), consume the attempt once, and open or find the account and a session.
- REQ-1605 [unwanted] If a callback state was already consumed, then the system shall refuse with 400 `STATE_CONSUMED` and create no rows.
- REQ-1606 [event] When `POST /v1/auth/start` repeats with the same Idempotency-Key, the system shall return the same sign-in transaction (one row).
- REQ-1607 [unwanted] If the callback response is lost and the client retries, then the system shall return 200 with the same session (one account, one session).
- REQ-1608 [unwanted] If two callbacks for a new subject arrive together, then the system shall create exactly one account row and one `account.created` event.
- REQ-1609 [event] When a signed-in person taps "Sign out all devices", the system shall raise `session_generation` through the trusted epoch function (D-144). Every older session shall get 401 `SESSION_EXPIRED` at its next request.
- REQ-1610 [event] When a person opens a Find my work request, the system shall create a `recovery_requests` row in `proof_needed`, emit `recovery.opened`, and open nothing until a proof is approved. The request expires on its own date.
- REQ-1611 [unwanted] If an identity with the same email arrives from a new subject, then the system shall create a separate account, show "We did not join these accounts. Use Find my work.", and offer recovery.
- REQ-1612 [unwanted] If the issuer is down, then the system shall return 503 "We could not start sign in. Try again shortly.", create no account, and leave no half-open attempt.
- REQ-1613 [always] The system shall redirect only to registered internal return routes (the app scheme `tribe://` and registered web routes), never to an arbitrary URL.
- REQ-1614 [always] The system shall store sessions server-side as hashed opaque tokens bound to account and generation, kept in platform secure storage on Android, and never logged.
- REQ-1615 [event] When a person signs out, or a second account signs in on the same phone, the system shall clear the first account's client partitions (P006 layer). Account B shall read none of A's rows, even by direct id.
- REQ-1616 [unwanted] If a forged adult verdict, a stale success after a newer denial, or a replayed consumed transaction is submitted, then the system shall grant nothing (V3 Step 02).
- REQ-1617 [always] The system shall enforce forced RLS on `accounts`, `sessions` and `recovery_requests`. The app role with a forged account id reads zero `recovery_requests` rows.
- REQ-1618 [always] The system shall emit `account.created`, `session.revoked` and `recovery.opened` in the same transaction as the change. Consumers re-read before acting.
- REQ-1619 [event] When the app opens signed out, the system shall show the sign-in screen with the Product p060 states and words (en and hi). A shared-phone sign-in followed by closing the app shall reopen to the sign-in screen with no account open.
- REQ-1620 [always] The system shall replace the fixture-account stand-ins from P006 with real sessions. The per-actor rate limit shall now key on the validated session actor (D-146, V-33).

## Spec deviation (declared)
- A02's test 3 and founder steps 1, 2 and 4 mention **drafts**, but drafts arrive in B01 (P012).
  - Here they are proven with an account-owned probe row through the same partition and RLS rules.
  - B01 re-runs them on real drafts.

## Quality requirements
```
Q-1601  Tag: Auth.DuplicateAccounts
        Scale: duplicate accounts for one (issuer, subject) under 200 concurrent double-callbacks
        Meter: barrier test, overlap proven
        Must: 0   Plan: 0
Q-1602  Tag: Auth.CrossAccountReads
        Scale: rows of account A readable by B (API by direct id, DB by forged claim)
        Meter: suite
        Must: 0   Plan: 0
Q-1603  Tag: Auth.RevokeLatency
        Scale: requests accepted on an old-generation session after revoke commits
        Meter: 200 trials
        Must: 0   Plan: 0
Q-1604  Tag: Auth.SignInSpeed
        Scale: p95 ms server time for start+callback (in pod, issuer double)
        Meter: 500 runs
        Must: <= 400 ms   Plan: <= 150 ms (estimate)
```
