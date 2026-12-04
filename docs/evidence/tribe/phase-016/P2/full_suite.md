# Tribe 16 P2: full suite (the supported way, backend/TESTING.md)

`cd /app/backend && python -m pytest -q -p no:cacheprovider`

```
770 passed, 6 skipped, 98 warnings in 733.13s (0:12:13)
```

The one run passed. Six skips: the earlier four, plus the opt-in real-provider tests from P1 and P2 (`T16_REAL_STORAGE=1`, D-56).
