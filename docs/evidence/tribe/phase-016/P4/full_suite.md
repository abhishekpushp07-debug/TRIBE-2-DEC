# Tribe 16 P4: full suite (the supported way, backend/TESTING.md)

`cd /app/backend && python -m pytest -q -p no:cacheprovider`

- First run: 1 failed (`e1_tests/test_tscheck_t10_ledger_registry.py`: migration count 23, now 24 with
  `platform_storage.0003_ttl_usage_users`), 782 passed, 6 skipped. Open DLQ on preview after that run: **0**
  (before the devhelp fix, every run left about 50).
- Second run, the one that counts:

```
783 passed, 6 skipped, 114 warnings in 739.68s (0:12:19)
```
