# Security-notice consumer: ordering and superseded events

The consumer is `security_notice` (Tribe 13 P2, CS-164; REQ-8, REQ-9). The code lives in
`backend/modules/platform_events/consumer.py`.

## Two families, two revs
Each event's `rev` is the version that its owner's write produced. An account has two version streams:

| Family | Events | `rev` is | Kind of notice |
|---|---|---|---|
| Lock | `identity.account_locked`, `identity.account_unlocked` | `security_version` | **State notice:** it tells the person the account's current state |
| Methods | `identity.method_added`, `identity.method_removed` | `identities_version` | **Fact notice:** something happened once, and it stays true |

Revs are compared only within a family.

## Order
- The consumer reads its open rows sorted by `(entity_id, rev)`, so one account's events are handled in rev order
  within a pass.
- A row left behind (by a busy claim or a retry) is handled in a later pass. The rules below make that safe in any
  order.

## The superseded-event policy
1. **Lock family: only the newest state is told.**
   - When a lock or unlock event is handled, the consumer reads the account's current `security_version`.
   - If that version is **greater than** the event's `rev`, a newer lock or unlock has already been committed. The
     event is recorded `skipped` with reason `superseded`, and no mail goes out.
   - So no notice ever contradicts the current state:
     - **Locked, then unlocked, handled in order:** "locked" (rev n) is skipped because the version is already n+1.
       Only "unlocked" is sent.
     - **"Unlocked" handled before "locked"** (an out-of-order replay): "unlocked" is sent. "Locked" then arrives
       behind the current version and is skipped. The stale "your account was locked" never goes out.
     - **Locked and still locked:** "locked" is sent.
   - The trade-off is accepted: a lock that is undone before the consumer runs is told only as "unlocked".
     The person still gets one notice that security changed on the account.
2. **Methods family: never superseded.**
   - Every added or removed sign-in method is sent once, even when a later method change exists. Each is a separate
     fact the person should hear about.
3. **No main email:**
   - If the account has no main email at consume time, the event is `skipped` with reason `no_main_email`.
   - The address is always read at consume time, by `entity_id`. It is never copied into an event, the outbox or a
     receipt.
4. **Outside production** (preview, or an environment that can't be told):
   - Non-test addresses (anything other than `@resend.dev` or `@example.com`) are `skipped` with
     `preview_refused`, as the sign-in sink refuses them.
5. **On preview only (D-46):**
   - Past 3 receipts with a provider call in a rolling hour, notices are `skipped` with `preview_send_budget`.
   - A retried receipt counts once, at its latest call. With one worker per process, the count is not contended.
   - The provider's 20 per hour is shared with sign-in codes, and the live suites lock many test accounts.
   - Production has no budget.
   - A skipped event is final. It is never sent later.
6. **The notice copy:** each line ends with "If this wasn't you, contact support" (in Hindi: "अगर यह आपने नहीं
   किया, तो सहायता से संपर्क करें"). There is no link and no code.

## Receipts and attempts
- There is one receipt per `(consumer, event_id)`, with `_id` = `"security_notice:<event_id>"`.
- Final states:
  - `applied` (reason `sent`);
  - `skipped` (`superseded`, `no_main_email`, `preview_refused` or `preview_send_budget`);
  - `failed` (`outcome_unknown` or `provider_refused`).
- In-progress states are `claimed`, `sending` and `retry`.
- `attempt` counts real provider calls. A kill switch or an open circuit makes no call, so it does not count; the
  row waits 30 s and is tried again.
- A provider answer that proves nothing was sent can be retried, up to 3 calls with a growing wait: a 4xx, the 429
  throttle, or a connection that never opened.
- A 5xx (a gateway 502 or 504 may follow a send), a timeout, a broken reply, or a crash after committing to the call
  is final `failed` with `outcome_unknown`. It is never sent again, so it is at most once (see the module docstring
  for why that holds).
