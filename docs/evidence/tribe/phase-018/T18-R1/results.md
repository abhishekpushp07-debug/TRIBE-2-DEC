# T18-R1: the erase runner is live in preview; the breaker test is marked `load_isolated`

## 1. The preview runner (ruling 1)
- **The audited preview rule already existed:**
  - `flags_rules` has `identity.erasure` · `environment` · `preview` · `true`, set in P3a with an operator, a
    reason and an audit row.
  - Production has no rule, so the registry default (off) applies there.
  - An account-less check (`erasure.flag_on`, which passes `account=None`) gets this rule, because the evaluation
    order ends at the environment rule. In the backend and worker processes (`APP_URL` set by supervisor), it was
    already **on**.
- **What was wrong was the operator reading:** `python -m modules.identity.ops` read the environment from the
  process. A plain shell has no `APP_URL`, so it saw `unknown` and reported `flag_on: false`. That is the P3b-3
  finding.
- **Fix:** `modules/identity/ops.py` now uses `platform_config.environment.resolve_for_cli()`, the shared reading
  the flags and events command lines use, and prints `environment`.
- **Preview now:** `ops identity erasure status` gives `environment: preview` and `flag_on: true`.
- **Test:** `tests/test_t18_p3b3_dominance.py::test_r1_ops_status_from_a_plain_shell_reports_the_preview_flag_on`.
  It runs a subprocess without `APP_URL` and checks three things:
  - the output shows `environment: preview` and `flag_on: true`;
  - the preview rule is audited;
  - there is no production rule.
- No flag rule was written in this pocket, and no registry change was needed.

## 2. The breaker test (ruling 2)
`tests/test_t16_p5_breaker.py::test_recovery_readmits_gradually_and_keeps_the_provider_rate_within_budget` is now
`@pytest.mark.load_isolated` (D-53). The change is test-only.

## Checks (run on the final tree, which T18-R1 and P3c share; P3c changes only `mobile/` and `docs/`)
- **Full suite:** `python -m pytest -q -p no:cacheprovider` from `backend/`, with nobody writing under `backend/`:
  **`923 passed, 6 skipped, 323 warnings in 961.71s`**, exit 0.
- **Discarded full runs:**
  1. **Ran while I restarted Metro and ran `tsc` and `eslint`:** T15 P5 Q-3 notice p95 was 6.575 s (Must 5 s).
     That is a CPU fight with the bundler.
  2. **Ran while I was idle:** T14 P2 JRN-20 Q-3 notice p95 was 5.85 s.
     - The same test on its own gave p95 4.17–4.52 s.
     - Both Q-3 tests are already `load_isolated`, but they still share the machine with the preview services.
     - I am reporting it and changing nothing. Both have a thin margin under the 5 s Must on this host.
- **Gates:** contract check `ok` with `[]`, events gate `[]`, policy gate `[]`.
- **Harness `--profile read-only`:** exit 0, hygiene clean.
- **Preview:** every kind unpaused; `scopes` is `{}`; the storage breaker is `closed` and not forced.
- **Status from a shell without `APP_URL`:** `ops identity erasure status` gives `environment: preview` and
  `flag_on: true`. It shows 12 pending deletions, 0 due now and 0 erasing.
