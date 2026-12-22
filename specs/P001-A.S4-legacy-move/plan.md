# S4 · Compare the two runs by name

No table, endpoint or screen changes. D-219 lets S4 reuse `scripts/suite-events.mjs`.
Use Node 24 with strict TypeScript for the L1 comparator and the existing harness
for its fixtures. No dependency or external skill is required.
The five files are `harness.jsonl`, `api-unit.jsonl`, `mobile-unit.jsonl`,
`worker.jsonl` and `api-integration.jsonl`. Their stems follow `Makefile` and `package.json`.
Run `node scripts/p001/compare-layers.ts BEFORE_DIR AFTER_DIR`. Exit 0 allows the
comparison, 1 requires review and 2 rejects incomplete input. Scan evidence before
retaining it. Only the comparison is safe to publish after scanning. Do not retain
raw errors. The original scripts and map stay on their current branches.

When a heavy slot opens, plant both sides of each rule. For R5a omit a layer,
allow a directory alias, accept a duplicate record, reject a genuine nested name,
allow a skip and treat a suite-only report as complete. For R5b ignore a removal,
join names with a separator, ignore a changed failure, reject an improvement
and reject unchanged failures. For R5c retain a failure body and reject a real
Node suite event. Keep live move evidence separate from the fixture run.

## T005 · Capture helper

Use the Node 24 test API, process isolation and the same event fields as
`scripts/suite-events.mjs`. Pass explicit test files from the checkout.
The worker and API integration layers use one worker and the existing 120 s
timeout. Publish only after the existing log scanner passes. Include count
and digest information in the JSON lines so a single private file is enough.
Do not change the shared reporter, the Makefile or baseline harness.

For synthetic fixtures only, supply explicit paths in the npm order.

    node scripts/p001/capture-layer.ts DIR LAYER FILE...
    node scripts/p001/capture-layer.ts --check DIR LAYER
    node scripts/p001/compare-layers.ts --captured BEFORE_DIR AFTER_DIR

Each receipt has an S4/1 header with the layer, test, suite and failure counts
and the SHA-256 digest of the remaining JSON lines. The reader checks the
header against those lines. Use `--captured` for explicit file fixtures so that a missing
header is rejected. Raw reporter files remain readable for comparison fixtures.
Names can contain private data, so the scanner must pass before publication.
Keep the raw test output elsewhere under the existing harness policy.

## T005 · Capture the parent and its single child (D-168, D-219)

1. Finish the pre-move tasks below first. Freeze the full parent ID. Use fresh
   private checkouts, locked dependencies, Node 24 and equivalent seeded disposable
   databases. Record versions and exits. Run `make -k -s verify` per checkout
   (add `-o testdb` only for an already prepared database). Require a clean build.
   Keep the Makefile loop, suite judge, inventory and scans. Stop on incomplete
   inputs. Never reuse dist, the B baseline or real data.
2. From each root, in Makefile order, run both commands below for each LAYER
   (`harness`, `api-unit`, `mobile-unit`, `worker`, `api-integration`).
   COMMIT is that checkout's full ID. DIR is fresh, private and outside Git.

       node scripts/p001/capture-layer.ts --revision COMMIT DIR LAYER
       node scripts/p001/capture-layer.ts --check-revision COMMIT DIR LAYER

   S4/2 binds the revision, ordered paths and digest of runtime tests. It checks
   the inputs at both ends, but cannot prove a rebuild. Record 0 for pass,
   1 for complete failures and reject 2. Compare names and outcomes with the
   normal run. Capture runs Node files only. Keep `scripts/suite.mjs`'s exact
   known-red message checks. Prove Expo lint separately on the parent if
   `test:mobile-unit` short-circuits at `&&`. The npm `test` chain also stops
   early. Nested S4 fixtures use their own inventory outside the harness.
3. Keep the parent clean. In a separate clean checkout make the single move
   below. Capture its committed ID by repeating steps 1–2. No unrelated changes
   between runs. If the parent changes, repeat both sides.

## Before and during the move (R1–R4, R7)

- At 5771328 the selector matches the five current commands. Pin both mobile
  layouts in fixtures before moving. Keep the layer name and validator glob.
  Omit Expo tests and lint only with the archived tree. Reject mixed layouts,
  altered commands, missing or extra emitted tests. Keep shell glob and harness
  dotfile semantics. Pin the old command in fixtures independently of the live
  package so the move cannot silently change the baseline.
- Reconcile other branches before freezing the parent. With P002 at fde3c73,
  the Expo test still requires the same generated client in mobile and contracts.
  Keep equality until archival. Afterward freeze the archived blob. Generate
  only under `packages/contracts/` (openapi.json, TypeScript and Kotlin), check
  drift and keep the runtime schema route absent (D-184). If S4 lands first,
  reconcile P002 without recreating mobile. Preserve P006's android-copy lint
  dependency if present. Recheck the npm mapping on the actual parent.
- Record red tests first for active references, build, harness, lint and scanner.
  Exempt only documented history, fixture or pod references with reasons. Keep
  the issuer and e2e tests, shim and switch/rollback until their owning pockets
  (D-229), Metro until P006-A.1B, and scanner pod retirement for P005-A.U.
- Use `git mv` for the four trees and six paths enumerated in `scripts/p001/archive.ts`
  into `legacy/emergent-v1/`. Remove the tracked root `.gitconfig` only here.
  Drop Expo install, build, lint and gate production paths. Adjust ignores.
  Lint uses `scripts/lint/skip.txt` with legacy already covered. Trim obsolete
  entries. Remove mobile from the summaries corpus with a negative fixture.
  Relocate the scanner's three pattern exemptions only. Keep literal checks
  and test_reports in scope. Leave the map untouched until after merge (D-220).
- Preserve the separate legacy/mobile tag-record assertion in an active test.
  Regenerate harness names with `node scripts/suite.mjs --write-names` and
  inspect the exact diff. Remove only the archived mobile-switch expo-crypto
  known failure. Keep the P007 issuer entry and its expected message unchanged.
- Resolve mutation bindings before committing. Rerun B make, E install/restart,
  GP summaries (update its corpus plant), SUITE suite and rest (retarget the
  surviving record test). Retire SUITE lint's list and output together into
  history only with reviewed replacement evidence. Never edit results or run
  archived code. Recheck bindings, cards and gate on the final diff.

## Review the two revisions

Run `node scripts/p001/plumbing.ts --parent PARENT` before moving. It
checks the expected parent rules without executing them. Preserve formatting
outside the edits, change the description's location to `legacy/emergent-v1/`
and run all three commands on the same pair afterward.

    node scripts/p001/plumbing.ts PARENT MOVE
    node scripts/p001/archive.ts PARENT MOVE
    node scripts/p001/compare-layers.ts --revisions PARENT MOVE BEFORE_DIR AFTER_DIR

Require archive exit 0 for direct ancestry, paths, blob IDs and modes. Inspect
all changes outside that scope. Compare every layer. Exit 2 invalidates a run.
Keep exit 1 visible for deliberate losses. Pair every changed key with one
cause and replacement, including the relocated harness assertion, archived
tests and Expo core. List inherited failures with owners. Block on any other
loss, new failure, changed failure type or unexplained difference. Save only
scanned results and exits in a later evidence commit. Apply D-233 review,
fix and closure before integration. No map test or retired step runner (D-178).
