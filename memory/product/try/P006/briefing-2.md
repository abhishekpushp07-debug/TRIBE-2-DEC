# Tester briefing: P006, run 2 of 2

## Criteria
1. JRN-1509: `bash /app/scripts/mobile-switch.sh rollback` → the preview (http://127.0.0.1:3001 and the external URL) shows the legacy app ("Nothing from your campus yet") within 120 s; then `bash /app/scripts/mobile-switch.sh forward` → the new Tribe Home again. Report both times. Leave the repo on forward (git status clean apart from .emergent).
2. JRN-1510: unchanged: `/api/health` {"ok":true,"db":true}; `make verify` ends `verify: OK` (contract, isolation and command suites inside); legacy counts real_accounts 2, tombstones 26 (`set -a; . backend/.env; python3 scripts/legacy-counts.py`); `legacy/mobile` is byte-identical to tag `legacy/tribe-21-final` (`node --test scripts/test/mobile-switch.test.mjs`).
3. Android export: `cd /app/mobile && npx expo export --platform android --no-bytecode --output-dir /tmp/t-android` succeeds; the JS bundle is ≤ 2.5 MB; `/app/mobile/eas.json` does not exist; `app.json` keeps `com.emergent.tribecampus.iqrp7l`.

## Seed facts
- Rollback keeps `mobile/.env` and `mobile/node_modules`; `yarn install` runs inside the script. The supervisor program `mobile` is restarted by the script; do not edit supervisor config.

## Deviations
- none.
