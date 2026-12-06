# Tribe 13 P2 · CS-164 results

Base: P1 `5bc6d67`, accepted under D-45. Freeze: `freeze.md`, written before the edits. The policy is in
`docs/events/security-notice-policy.md`.

## What was built
- **`platform_events/consumer.py`, the `security_notice` consumer:**
  - **Receipts (REQ-6):** `events_receipts` has `_id = "security_notice:<event_id>"`, so it is unique.
    - Final states are `applied`, `skipped` and `failed`, each with a reason code. In-progress states are
      `claimed`, `sending` and `retry`.
    - `attempt` counts real provider calls only.
  - **At most one notice (REQ-7):** claim-before-send. The rules are below; the full reasoning is in the module
    docstring.
    1. One compare-and-set on the unique receipt moves it from `claimed` to `sending`, with the claim token in the
       filter. MongoDB applies it at most once, and the provider is called only after it succeeds.
    2. The provider is called through `integrations.client.call` with `retries=0`.
    3. Nothing ever moves a receipt from `sending` back to `claimed`. A replay that finds an expired `sending`
       never calls the provider. It records `failed` / `outcome_unknown`, attempt 1.
    4. Only an answer that proves nothing was sent is retried, up to 3 calls: a 4xx, the 429 throttle, or a
       connection that never opened. A 5xx, a timeout or a broken reply is final (`outcome_unknown`).
    5. The provider has no idempotency key we can verify, so the guarantee is at most once. A crash between the
       send and the receipt is honestly `outcome_unknown`, not `applied`.
  - **The notice (REQ-8):**
    - The main email is read by `entity_id` at consume time and held in memory only.
    - One English line, then one Hindi line (`lang="hi"`). No links, no digits, no codes, no final period.
    - Subject: "<brand> security notice". It goes through the existing provider (`email_otp.emergent_send`) and its
      kill switch.
    - On preview, a non-test address is `skipped` with `preview_refused`, using the same test domains as the
      sign-in sink.
  - **Order (REQ-9):** each pass reads open rows sorted by `(entity_id, rev)`.
    - Lock family: an event behind the account's current `security_version` is `skipped` with `superseded`.
    - Method events are facts and are never superseded.
- **`relay.py`:** each outbox row gets `todo` (its subscribed consumers). A consumer pulls its name when its
  receipt is final, and the emptied array is dropped.
- **`worker.py`:** one consumer pass after each relay pass. An idle worker still only reads.
- **`migrations.py`:** the `events_receipts` adapter, plus two index migrations, which the schema runner completed
  on preview:
  - `platform_events.0001_index_outbox_todo`;
  - `platform_events.0002_index_receipts_called_at`.

## Quality measures
| Q | Meter | Result | Must |
|---|---|---|---|
| Q-2 | 200 events (100 locks, 100 method adds), consumer processes killed with SIGKILL 8 times at 4 points: `claimed`; `sending` (committed, before the call); `sent` (after the provider's durable effect, before the receipt; the CS-164 race), 4 times; `applied` (receipt final, before leaving the todo). A new consumer recovers. | 198 provider sends for 200 events. 194 `applied` (1 send each, attempt 1). 6 `outcome_unknown`: 4 sent once before their crash, 2 crashed before the call. **0 extra sends**, every receipt final, nothing left open. | 0 |
| Q-4 | 200 events in 10 bursts of 20 real lock writes, through the real worker loop with the fake provider | Commit to sent: p50 **0.55 s**, p95 **0.85 s**, p99 0.88 s, max 0.89 s | 30 s (plan 5) |
| Q-6 | The receipt schema test, plus scans of receipts and the consumer logs | Receipt keys are a fixed set with no address. There is no `@` in any receipt or in the worker log. The address lives only in memory for the send. | 0 |
| Q-1 | Kept green (P1 test) | 1,100 / 1,100, 0 lost, 0 duplicated | 0 |
| Q-5 | Kept green (P1 test) | p95 added +0.48 ms (method add), +0.44 ms (lock) | 10 ms |

## Journeys
- **JRN-4:**
  - In process: a lock sends one plain bilingual notice to the current main email. The receipt is `applied`,
    `sent`, attempt 1. Replaying the row, or a whole pass, sends nothing.
  - **On preview with the real provider, 2 real sends for this check:** a synthetic `delivered+…@resend.dev` account was locked
    (`applied`, attempt 1, 0.81 s) and then unlocked (`applied`, attempt 1, 0.81 s). A synthetic non-test address
    was locked, giving `skipped` / `preview_refused`, attempt 0, and no send. The synthetic accounts were then
    removed; their ID-only outbox rows and receipts remain.
- **JRN-5:** see Q-2. A crash after the send and before the receipt never leads to a second send, and the attempt
  stays 1.
- **JRN-6:**
  - Out of order ("unlocked" handled first, then "locked"): "unlocked" is `applied` and "locked" is `skipped` /
    `superseded`.
  - In order in one pass: "locked" is superseded and only "unlocked" is told. No notice ever contradicts the state.
- **Also covered:**
  - Method add and remove are both sent.
  - No main email gives `skipped`.
  - The kill switch gives `retry` / `provider_unavailable` with attempt 0.
  - A 429 gives `retry` with attempt 1, then `applied` with attempt 2.
  - A read timeout or a 502 gives `failed` / `outcome_unknown`, never resent.
  - The preview budget is honoured.
  - The CLI refuses non-test databases.

## Freeze check (final tree)
| Check | Result |
|---|---|
| Full backend suite | **599 passed**, 4 skipped, 0 failed (run 4; see `full_suite.md`) |
| Pocket tests: P2 11 / 11, P1 9 / 9 | pass |
| Independent testing agent (iteration 14) | 6 / 6 checks pass. Its 4 minor notes are fixed: a 5xx is no longer retried; the budget wording; the `budget` outcome documented; the real-send total above |
| Mobile tests / `tsc` / eslint (`app`, `src` without vendor) | 40 / 40, exit 0, exit 0 |
| Contract `gate()` and parity | 0 findings |
| `harness --profile read-only` | exit 0 |
| `routes_digest` | unchanged, `sha256:640c1631…787fed` |

## Deviations
1. **The preview send budget is a new control, not in REQ-8.**
   - The provider's 20 sends per hour are shared with sign-in codes, and every live suite run locks about 200
     preview test accounts.
   - The first full run showed the result: with 5 notice sends in the hour, an `e1_tests` sign-in code got the
     provider's throttle (503 `send_failed`).
   - So the budget is now **3 receipts with a provider call per rolling hour on preview**. A retried receipt counts
     once. Notices past it are `skipped` /
     `preview_send_budget` (final, never sent later).
   - Production has no budget, and the flag is off there under D-45.
   - **Real preview sends in this pocket: 8 in total.**
     - 09:55–09:56: 5 sends, before the budget was lowered. 2 were the JRN-4 check above, and 3 came from the
       live suite in run 1.
     - 10:59: 3 sends, the live suite's method notices in run 3, at the budget of 3.
     - Every other preview notice was `skipped` (superseded, budget or refused).
2. **At most once, not exactly once,** for a crash inside a send. The provider has no verifiable idempotency key, so
   such an event is `failed` / `outcome_unknown`, not resent.
3. **Old rows:** P1 outbox rows written before this commit carry no `todo`, so they are never consumed. Old preview
   test events send nothing.
4. **Test updates outside the pocket's own files:**
   - `tests/test_t10_p1_schema.py`: the `platform_events.` prefix is allowed, and an index build may create its own
     collection (it holds only `_id_`).
   - `e1_tests/test_tscheck_t10_ledger_registry.py`: 18 migrations.
   - `tests/test_t13_p1_outbox.py`: the outbox key `todo`.
