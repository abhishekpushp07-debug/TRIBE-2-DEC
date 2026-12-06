# Tribe 13 P1 · CS-163 results

Base: T12-C1 close-out `43fabda`. Freeze: `freeze.md` (written before the edits).

## What was built
- `backend/modules/platform_events/`:
  - `producer.with_event`: the owner's `$set` / `$inc` / `$unset` become one update pipeline. In one document,
    without a transaction (D-01, D-44), it sets the state, raises `relay_fence` to the current lease fence, and
    appends `{event_id, type, entity_id, rev, at}` to `pending_events`. `rev` is the owner's version after the write.
  - `relay`: a lease whose fence rises on each grant or renewal, a fence floor at grant, then per entity
    claim (`relay_fence <= mine`) -> copy into `events_outbox` (`_id` = `event_id`, unique) -> clear
    (`relay_fence == mine`). The emptied array is dropped. There are five named crash points. The CLI refuses crash
    points outside `tribe_harness_*` and `tribe_probe_*`.
  - `worker`: the in-process loop. It runs only while `platform.events_workers` is on and only as the lease holder.
    While nothing is pending it only reads, so an idle relay never writes.
  - `migrations`: read adapters for `events_outbox` and `events_leases`, at schema_v 0.
- Identity appends (REQ-5), with the answers unchanged:
  - `accounts._bump` -> `identity.method_added` / `identity.method_removed` (rev = new `identities_version`).
  - `security.lock` / `unlock` -> `identity.account_locked` / `identity.account_unlocked` (rev = new
    `security_version`).
  - A refused unlock or a lost compare-and-set appends nothing.
- `identity.0013_index_accounts_pending_events`: a sparse index for the relay scan. The schema runner completed
  it on preview at app start.
- `platform.events_workers`: server-only, default off, requires `identity.0013`. The registry is now v8. Preview is
  on through an environment rule (operator E1-tribe13, reason D-44), and production is off.
- `server.py`: one startup hook.

## Quality measures
| Q | Meter | Result | Must |
|---|---|---|---|
| Q-1 | 1,000 events written across 7 real relay processes killed with SIGKILL, at 5 crash points (`acquired`, `claimed`, `copied_one` = mid-copy, `copied` = between copy and clear, 3 times, and `cleared`). Then a new relay takes the lease while 100 more writes race it. | 1,100 events, 1,100 in the outbox, **0 lost, 0 duplicated** (every entity's revs 1..n exactly once), 0 left pending | 0 |
| Q-1 | Stale relay | Refused **at claim** (lease ran out, new grant raised the floor) and **at clear** (new holder granted between copy and clear). The new holder's re-insert hit the unique key 3/3 and it cleared. | refused |
| Q-5 | 200 calls before vs after, interleaved. "Before" is the same write without its event. | method-add write p95 0.49 -> 0.99 ms (**+0.50 ms**). Lock p95 2.01 -> 2.58 ms (**+0.57 ms**). | 10 ms (plan 3) |
| Q-6 | Schema test plus the scan of events, the outbox and the relay logs | Events have exactly 5 keys and the outbox exactly 8. Only IDs, types, revs, fences and times. **0** addresses, IPv4s or six-digit codes. | 0 |

## Journeys
- **JRN-1:**
  - In process: add a backup email, remove it, lock, unlock. The answers are unchanged, and there are 4 pending
    events with revs 1, 2 / 1, 2. The relay moves all 4, and the account then holds no `pending_events`.
  - On preview: the live suites' own product-path writes produced 412 real events (191 locked, 167 unlocked,
    30 method added, 24 method removed). After the run, 0 accounts are pending. Lag from write to outbox is
    p50 0.27 s, p95 0.49 s, max 0.52 s (target p95 under 5 s).
- **JRN-2:** with the workers paused, 50 real lock and unlock writes all stayed pending, with 0 in the outbox. After
  the resume, the real worker loop delivered all 50 exactly once in 0.46 s.
- **JRN-3:** see Q-1.
- **JRN-9:** see Q-6, for events, the outbox and the logs. Receipts arrive in P2.
- **JRN-10:** see the freeze check below. `routes_digest` is unchanged at `sha256:640c1631…787fed`.

## Freeze check (final tree)
| Check | Result |
|---|---|
| Full backend suite | **588 passed**, 4 skipped, 0 failed |
| Pocket tests `tests/test_t13_p1_outbox.py` | 9 / 9 |
| Independent testing agent (iteration 13) | 7 / 7 checks pass, including a live lock/unlock on preview (moved in 0.8–1.4 s, 8 outbox keys, no personal data) |
| Mobile tests / `tsc` / eslint (`app`, `src` without vendor) | 40 / 40, exit 0, exit 0 |
| Contract: `contract.gate()` and the served/snapshot parity test | 0 findings, parity intact |
| `harness --profile read-only` | exit 0 |
| `routes_digest` | unchanged |

## Deviations (each is a test-expectation update, not a behaviour change)
1. **`tests/test_t12_p2_contract.py`:**
   - It pinned N-1 to `T11-C1`. Since T12-C1 is Released, it now reads the newest Released candidate. The
     assertion already failed at `43fabda`.
   - The route sweep now gives `server.py`'s own status client a fresh loop. It was another order-dependent
     "event loop is closed" failure under xdist, the same kind of fix as `7a55ddd`.
2. **Two tester-owned `e1_tests` (outside the REQ-13 list) were updated to the new truth:**
   - `test_tscheck_t9_versions._strip` also ignores `pending_events` and `relay_fence`, the event bookkeeping on
     the account.
   - `test_tscheck_t10_ledger_registry` now expects 16 migrations.
3. **Idle quietness:** the first suite run found the relay renewing its lease every 0.5 s even when idle. That broke
   the read-only harness's quiet-database check, so the worker now acquires only when something is pending.
4. **`identity/migrations.py`:** the relay's index is declared here, because the collection is owned by identity and
   the registry refuses a second owner. It goes through platform_schema, per REQ-13.
5. **The producer's fence read cannot fail a write.** On error it uses fence 0 (the `$max` keeps the entity's own
   fence), because exactly-once never depends on the fence (testing-agent note).
6. **Shutdown:** the relay task is not cancelled at shutdown (the schema task has the same gap). REQ-13 allows one
   startup hook only, and a killed task is safe by design (Q-1).
7. **Pending growth while the flag is off:** production keeps events pending in the account document until the
   flag is approved. Security events are rare, so this is small. A bounded age and a DLQ belong to the later pockets.
