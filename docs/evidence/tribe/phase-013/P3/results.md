# Tribe 13 P3 · CS-165 results

Base: P2 `9a52d1a`, accepted under D-46. Freeze: `freeze.md`, written before the edits.

## What was built
- **`leases.py`, the general task lease (REQ-10):**
  - `KINDS = {relay: 1, security_notice: 2}` slots, so there are at most N concurrent leases per kind.
  - `grant` raises the slot's fence on every grant, including the holder's own renewal. `heartbeat` extends a live
    lease without changing the fence, and fails once the lease has run out or moved. The TTL is capped at 60 s.
  - The relay's one slot is the existing `relay` document, so there is exactly one relay per environment. Its fence
    went on from P1's value (990 on preview), so the producer's fence floor is unchanged.
- **`tasks.py`, attempt-scoped output (REQ-11):**
  - An attempt stages its result as `<task>@<slot>#<fence>`. It publishes with one compare-and-set on the task that
    names its own claim and expected state, and only while its lease is live.
  - A live publish deletes every stage of that task. A rejected attempt deletes its own stage at once. Stages
    orphaned by a crash are swept on the next pass that finds one, reading before it writes.
- **Relay:** `acquire` and `lease_valid` go through `leases`, with the same semantics.
  - It also checks its lease again between claim and copy, so a relay whose lease has run out copies nothing.
  - `stop()` gives a safe point between entities.
- **Consumer:**
  - A pass runs under a `security_notice` lease. A receipt's claim is that lease's `(slot, fence)`. It used to be a
    random token plus `claim_until`.
  - A claim is taken over only when its lease is no longer live. Every final or retry state goes through
    `tasks.publish`.
  - It checks liveness before committing to a send and again just before the provider call. A send that was
    committed under a lease that then ran out makes no call, and the next attempt resolves it as `outcome_unknown`.
- **Worker:**
  - It holds the relay lease and its own `security_notice` lease. `_Guard` heartbeats at a third of the TTL and reads
    the pause state between items.
  - Idle, paused or with nothing to do, it only reads.
- **`ops.py`, a command line only (REQ-12, JRN-8):**
  - `status` shows the environment, the flag, pause state, every lease slot (holder, fence, live, expiry, heartbeat
    age), pending counts and lag.
  - `pause` / `resume` take `--kind all|relay|security_notice`, need `--operator` and `--reason`, and keep an audit
    of the last 20 entries.
  - The environment comes from the shared reading. It worked from a clean `env -i` shell on preview.
- **Notice copy (spec line 8):** each line now ends with "If this wasn't you, contact support" and "अगर यह आपने
  नहीं किया, तो सहायता से संपर्क करें". There is no link.
- **D-46 condition:**
  - The send budget is gated by `environment() == "preview"`.
  - Refusing non-test addresses stays `!= "production"`, so an unclear environment still refuses.
  - The test proves production has neither the budget nor the refusal; an unknown environment refuses but has no
    budget; preview has both.

## Quality measures
| Q | Meter | Result | Must |
|---|---|---|---|
| Q-3 | 100 forced lease expiries. Each time, the old attempt keeps running after its lease expired (paused at `sent`, `claimed` twice or `sending`) while a new attempt grants and finishes. | **0 stale outputs published**: every final receipt carries the new attempt's `(slot, fence)`. All 100 old attempts were refused (`stale` / `busy`), and 0 stages were left after any round. 50 notices, none twice: the 25 old sends at `sent` were not resent, and the 25 committed at `sending` never called. | 0 |
| Q-1 | Kept green | 1,100 / 1,100, 0 lost, 0 duplicated | 0 |
| Q-2 | Kept green | 200 events, 8 kills, 0 extra sends (194 applied, 6 `outcome_unknown`) | 0 |
| Q-4 | Kept green, through the real worker loop with the fake provider | p50 0.74 s, p95 **1.23 s** (0.85 s in P2; the extra cost is the staging write) | 30 s (plan 5) |
| Q-5 | Kept green | +0.48 ms (method add), +0.51 ms (lock) at p95 | 10 ms |
| Q-6 | Kept green, plus the `ops status` output | No `@` in receipts, logs or status output | 0 |

## Journeys
- **JRN-7:** see Q-3. Also, a stale publish is rejected even before anyone takes over: an expired lease never
  publishes.
- **JRN-8:**
  - **In process:** a pause during a relay pass stopped after exactly 5 whole entities (15 events), with no entity
    half-moved, and resume moved the other 21. A paused worker moved 0 events; after resume, all 4 notices went out
    within 5 s.
  - **Command line:** `status` shows pending, lag and the three slots, and a pause without an operator or reason is
    refused. No route mentions events.
  - **Production:** the real preview flag store evaluates to on in preview and off in production.
  - **Live on preview:** `status` ran from a clean shell (environment preview, flag on, nothing pending, relay
    fence 990). Then `pause --kind all` and `resume --kind all` were run (operator E1-tribe13, audited).
- **Quiet database:** an idle worker and a paused worker with work waiting each made **0** writes over 1.5 s,
  measured with `top`. `harness --profile read-only` exits 0.

## Freeze check (final tree)
| Check | Result |
|---|---|
| Full backend suite | **611 passed**, 4 skipped, 0 failed (run 3) |
| Pocket tests: P3 12 / 12, P2 11 / 11, P1 9 / 9 | pass |
| Mobile tests / `tsc` / eslint (`app`, `src` without vendor) | 40 / 40, exit 0, exit 0 |
| Contract `gate()` and parity | 0 findings |
| `harness --profile read-only` | exit 0 |
| `routes_digest` | unchanged, `sha256:640c1631…787fed` |

Full runs:
1. Two static-scan failures: `tasks.publish` used `replace_one` for staging. It is now `$set` with upsert, so there
   is no whole-document replacement.
2. One failure, `e1_tests/test_tscheck_t11_r2::test_slow_bodies_dont_shed_and_408` (63 of 64). This is the known
   load-timing flake: it also failed at T12 phase end and in P2 run 2, and it fails about 1 run in 3 even alone.
   That is unchanged by P3: with the worker running, it passed 6 times in a row with `-k`.
3. Green.

## Deviations
1. **Receipt claim fields changed** (internal, no API): `claim` is now the lease fence, `lease` is the slot ID, and
   `claim_until` is gone. Every P2 receipt on preview was already final.
2. **A committed send whose lease ran out before the call makes no call.** The new attempt records it as
   `failed` / `outcome_unknown`. This is the same at-most-once rule as D-46, applied one step earlier.
3. **Q-4 p95 rose from 0.85 s to 1.23 s** because of the staging write. It is still under the 5 s plan.
4. **Test updates:** the P2 tests take a lease for a single `handle`, and the receipt key list now includes `lease`.
5. **Testing agent, iteration 15:** 6 / 6 checks pass. Its minor notes are recorded here, not changed:
   - **The relay renews by grant on each pass that has work** (fence +1 per pass). P1 did exactly this; the brief
     says to keep P1 behaviour identical, and an idle relay writes nothing.
   - **The preview budget's check-then-call** could go one over if two processes held both notice slots at once.
     Preview runs one pod. Production has no budget.
   - **`ops status` reads the slots synchronously** rather than through the async `leases.table`.
