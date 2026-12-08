# P007 Journeys: A02 Sign-up and account recovery

Founder check, verbatim from ED03 Product p061 (drafts are a probe row until B01):
1. On phone A, sign up as Tara and create a draft. You should see: the account created once, and the draft under Tara.
2. On phone B, sign in with a new identity that uses Tara's email. You should see: a separate empty account, with no draft, class or receipt from Tara.
3. On phone B, choose "Using a shared phone" and sign in, then close the app. You should see: reopening shows the sign-in screen, and no account is open.
4. On phone A, tap Sign out all devices. You should see: phone B's session ends at its next tap, and Tara's draft stays.
5. Start sign in, then tap the same sign-in link a second time. You should see: one account only, and the second tap says the sign in expired.
6. Tap Start recovery for Tara's account from phone B. You should see: the status shows proof needed, and nothing is opened until the proof is approved.

## Journeys
- **JRN-1601**
  - steps: the app opens signed out; tap Sign in; complete the issuer-double login as "Tara".
  - expected: Tara is signed in. One account row. A draft (probe) is shown under Tara.
- **JRN-1602**
  - steps: in a second browser context (phone B), sign in with a new subject that uses Tara's email.
  - expected: a separate, empty account with the message "We did not join these accounts. Use Find my work."
- **JRN-1603**
  - steps: on phone B, use the shared-phone sign-in, then close and reopen the app.
  - expected: the sign-in screen is shown and no account is open.
- **JRN-1604**
  - steps: on phone A, tap Sign out all devices; on phone B (signed in as Tara), make any request.
  - expected: phone B gets 401 `SESSION_EXPIRED` and goes to sign-in. Tara's data stays.
- **JRN-1605**
  - steps: replay a used sign-in link or callback state.
  - expected: "the sign in expired"; 400 `STATE_CONSUMED`; no new rows.
- **JRN-1606**
  - steps: start recovery for Tara's account from phone B.
  - expected: the status is "proof needed" and nothing is opened.
- **JRN-1607**
  - steps: call `POST /api/v1/auth/start` with an unregistered return route.
  - expected: 400 `CLIENT_NOT_REGISTERED`; no rows.
- **JRN-1608**
  - steps: with the issuer double stopped, tap Sign in.
  - expected: 503 with the words "We could not start sign in. Try again shortly."; no account; no half-open attempt.
- **JRN-1609**
  - steps: send two simultaneous callbacks for a new subject.
  - expected: exactly one account and one `account.created` event.
- **JRN-1610**
  - steps: switch the app to Hindi on the sign-in and recovery screens.
  - expected: every state has Hindi words; no raw keys.
