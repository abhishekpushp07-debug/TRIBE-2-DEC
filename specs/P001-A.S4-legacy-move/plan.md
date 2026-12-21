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
