# Tribe 15 P5 · CS-221 freeze

Base: T15 P4 `ea8df37` (accepted by root).

## Scope
- REQ-49..REQ-51 and JRN-43..JRN-44.
- Paths: REQ-56/57 only. The new consumer and the projection count as part of `platform_contracts` and the
  `platform_events` hooks.
  - `backend/modules/platform_contracts/`:
    - the new `projection.py`, which holds `apply`, `apply_event`, `on_restricted` and `rebuild`;
    - `registry.py`, for the `security_state` consumer with accepted versions [1] and its classes;
    - `gate.py`, which now gives the consumer's accepted versions;
    - `lineage.py`, which now resolves `proj.d[...]` and positional dataclass fields given as constants.
  - `backend/modules/platform_events/`:
    - the new `security_state.py` consumer;
    - `relay.py`, which subscribes the consumer only while the flag is on;
    - `leases.py`, which adds a `security_state` lease with 1 slot;
    - `worker.py`, which adds a third, lower-priority loop;
    - `ops.py`, which adds `ops projection rebuild` and the `security_state@vN` scoped pause;
    - `restrictions.py`, which calls `on_restricted`.
  - `backend/modules/identity/public.py`: `method_count_for`, which returns a count only.
  - `backend/modules/platform_flags/registry.py`: the `platform.contracts_projection` flag (registry version 9).
    It is on in preview through an environment rule set by `cli set` and audited; production has no rule, so it is
    off there.
  - `docs/contracts/` (the allowlist and `events.json`), `docs/events/connection-budget.md`, and this evidence
    folder.
  - **Test expectation updates.** Each is a fact changed by this pocket:
    - the lease slot list and the `paused` dicts now include `security_state`, in
      `tests/test_t13_p3_leases.py` and two `e1_tests`;
    - registry version 9 and the preview-on flag set, in `tests/test_t13_p1_outbox.py` and
      `tests/test_tribe5_flags_api.py`;
    - the second consumer appears in the P1 and P4 consumer expectations.
- Not in scope: UI, routes, identity routes and identity responses.

## Fixed
- `routes_digest` is `sha256:640c1631…787fed`. Both contract gates give `[]`, and P4's direct-access gate stays
  green.
- The projection never reads identity collections. It uses the event fields and `identity.public` only.
- Full runs used only the supported way (`backend/TESTING.md`), and preview is unpaused at the end.
