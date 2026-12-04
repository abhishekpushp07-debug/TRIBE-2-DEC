# Tribe 16 P1: full suite (the supported way, backend/TESTING.md)

`cd /app/backend && python -m pytest -q -p no:cacheprovider`

- First run: 5 failed, 758 passed, 5 skipped. All 5 were expectation tests pinning the pre-P1 registry (migration
  prefixes and count 21, flags registry version 9, the preview-on flag set, the event report expecting only identity
  producers). They were updated for the approved additions (see `freeze.md`).
- Second run, the one that counts:

```
763 passed, 5 skipped, 98 warnings in 726.89s (0:12:06)
```

The 5th skip is the opt-in real-provider sample (`T16_REAL_STORAGE=1`, D-56).
