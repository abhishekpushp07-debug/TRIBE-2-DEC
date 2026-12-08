# Tester briefing: P005, run 2 of 2

## Criteria
1. JRN-1409: `node scripts/evidence-pack.mjs P005 --base 2e02d2a --red memory/product/try/P005/evidence/redlogs/P005-SWEEP.log --green memory/product/try/P005/evidence/green-sweep.log --device "none: worker job"` with `EVIDENCE_DIR=/tmp/ev` writes six non-empty files; a green log with a failure is refused and writes nothing.
2. JRN-1410: the expired-key sweep removes only expired idempotency keys, in batches, one audit row per batch, and the worker cannot delete a live key (worker tests "D-146 …"; `node apps/worker/dist/src/ops.js sweep-keys --batch 2` on a clone).
3. JRN-1411: `STRIKES_FILE=/tmp/s.json VISIT_FILE=<copy of VISIT-LIST.md> node scripts/strikes.mjs fail PX "same point"` three times appends one visit item and `strikes.mjs status PX` exits 1 (blocked).
4. JRN-1412: P002–P004 unchanged: preview `/api/health` 200 with db true; the P002 restart checks, the P003 isolation suite and the P004 journeys still pass (`make verify` covers the suites; rerun the shim restart checks).

## Seed facts
- Same as run 1. The preview database has migration `0004_key_sweep` applied (visible cutover); the worker sweeps hourly (`OUTBOX_SWEEP_EVERY_MS`).
- Evidence folder for this phase: `memory/product/try/P005/evidence/`; the probe evidence pack is in `memory/product/try/evidence/P005/`.

## Deviations
- The sweep's cutoff is the earlier of the injected clock and the database clock; the row policy only exposes expired keys to the worker (V-32 → D-146).
