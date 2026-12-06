# Phase-9w evidence: web mirror of Tribe 9

All runs were on the main preview (Chromium, plus Expo web for Q-1). Hosts are resolved at runtime (`../phase-8w/tools/hosts.py`). Results are scrubbed, and `ses_`/`acc_` IDs are masked. Screenshots that showed a code field have it redacted.

| Check | Result | Where |
|---|---|---|
| JRN-1 reload after the access cookie is deleted | pass: `/me` 401 → one refresh 200 → `/me` 200; rename (PATCH) works; storage clean | results/journeys.json |
| JRN-1 no loop (no cookies) | pass: `/me` 401 → one refresh 401 → Welcome | journeys.json |
| JRN-2 Devices | pass: this device first; label cleaned; 41 chars refused; End → 401; sign out others → 401 | journeys.json |
| JRN-3 Sign-in methods | pass: backup listed masked; cap hides Add; owned address refused only after the code; only method not removable (API 409) | journeys.json |
| JRN-4 lock | pass: next action → clean Welcome; email field empty; locked message after the code; no session; unlocked afterwards | journeys.json |
| JRN-5 sign out A, then B | pass: no A values, IDs or bar on Welcome or after Back; B has one bar and only B's data | journeys.json |
| JRN-6 a11y and keyboard | pass: 48 states (3 screens + 3 inline states × 390/1440 × light/dark × en/hi), axe serious+critical 0, all controls reached with a ring | results/a11y.json |
| JRN-6 focus kept | pass (End/Remove answers MOCKED by route; rename real) | journeys.json |
| Q-1 copy vs Expo web | pass: 6 pairs equal (Profile account, Devices, Sign-in methods × en/hi) | results/parity.json |
| JRN-7 8w regression | pass: tabs, Create sheet (focus in/back), side rail, storage, 42 axe scans at 0 serious/critical | journeys.json |

Sink codes used: 6. Run order and steps: see the docstring of `run_9w.py`.
