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

For the next stage, instrument the five existing commands once per revision.
Keep evidence of the process exit and completion independently of the JSON lines.
The comparator counts test and suite events. A file with a missing final newline,
a directory alias or an unknown failure type is invalid. Whole missing events in
both captures cannot be inferred from these files. Preserve the harness inventory.
Use the exact failure messages in the existing harness check for known-red cases.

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

From the root of each checkout, use a fresh output directory and expand
the file arguments in the same order as the corresponding npm command.

    node scripts/p001/capture-layer.ts DIR LAYER FILE...
    node scripts/p001/capture-layer.ts --check DIR LAYER
    node scripts/p001/compare-layers.ts --captured BEFORE_DIR AFTER_DIR

Each receipt has an S4/1 header with the layer, test, suite and failure counts
and the SHA-256 digest of the remaining JSON lines. The reader checks the
header against those lines. Use `--captured` for explicit file fixtures so that a missing
header is rejected. Raw reporter files remain readable for comparison fixtures.
Names can contain private data, so the scanner must pass before publication.
Keep the raw test output elsewhere under the existing harness policy.

The check detects incomplete reports and accidental edits. It cannot prove
the caller selected every intended file, the revision under test, or the
origin of the file. Bind those to the two clean checkout runs before moving.
Keep the shared suite judge and the mobile lint step when wiring those runs.


## R5e · Select inputs for each revision

Start from two fresh worktrees. Install the locked dependencies and build
the test outputs in each one. Use the full commit ID from each checkout.
For each of the five layers run the first two commands at the relevant root.
Use separate private directories outside Git. Compare after checking both.

    node scripts/p001/capture-layer.ts --revision COMMIT DIR LAYER
    node scripts/p001/capture-layer.ts --check-revision COMMIT DIR LAYER
    node scripts/p001/compare-layers.ts --revisions BEFORE AFTER BEFORE_DIR AFTER_DIR

An S4/2 receipt includes the selected revision, ordered paths and SHA-256
digest of the runtime test inputs. Both ends of a run must see the same
tracked checkout and selected files. The selector supports the current
npm shapes only. For shell globs it rejects hidden tests. The harness reads
the directory directly and includes those files. A changed command during
the move requires explicit review and a revised mapping on that side.

The checks detect accidental changes and mixed receipts. A clean rebuild
is still required. They cannot prove where the build came from or validate
unrelated untracked files. Record the build and run exits separately.
Keep the shared known-red judge, harness inventory check and mobile lint.
The move and its real before and after evidence remain pending.

## T005i · Verify archived paths

Run `node scripts/p001/archive.ts PARENT MOVE` with full commit IDs.
Check direct ancestry and compare the scoped Git tree entries, splitting
on NUL and only the first tab. Reject ambiguous filename decoding.
Compare the four folders and the six files below scripts classified in
the old plan at d4ed0ff. Include the tracked root configuration only
on the parent side. A match returns the counts. Any mismatch exits 2.

This check reads objects only. It must also run against the real move
commit before acceptance. Review changes outside the selected paths
separately for R2 and R3. The fixture counts do not describe the real tree.
