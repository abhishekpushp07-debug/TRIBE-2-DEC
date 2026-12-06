# Tribe 16 P3: full suite (the supported way, backend/TESTING.md)

`cd /app/backend && python -m pytest -q -p no:cacheprovider`

- First run: 4 failed, 773 passed, 6 skipped. All 4 pinned the lease kinds or paused set without the new
  `storage_sweeper` kind. Updated: `tests/test_t13_p3_leases.py` and the e1 `t13_jrn8_ops_cli` and
  `t13_jrn2_pause_resume` (the same change T15 P5 made for `security_state`).
- Second run, the one that counts:

```
777 passed, 6 skipped, 114 warnings in 726.41s (0:12:06)
```
