# ZIP tools — 10 tools, 5 gates each

Project phases: **N, O** · Pilot lane: zip-extract: standard lane

**Approved engine candidates (Book 1):** zip.js (BSD-3-Clause) in a Web Worker (streams, ZIP64, split, encryption, Deflate64 read); 7-Zip as the reference reader.

**Family rules (overlay):** Declare methods, ZIP64, encryption, timestamps, path normalisation, link policy, per-entry decisions, duplicate/case handling and decoded byte budgets. Validate with a second reader. Lossless round trips must be byte-exact. Integrity, safe extraction and creation each carry their own evidence.

**Release blockers:** An entry escapes its scope · bytes differ · limits fail · "success" hides failed entries.

**Real-world archive fixtures (D-30):**
- **What they are:** CC0 asset packs from Kenney and Poly Haven, as shipped. They are realistic many-file, nested-folder ZIPs.
- **Purpose:** these add to the crafted hostile fixtures (traversal, bombs, Unicode, duplicates) and never replace them.
- **Rules:** every file is recorded in the fixtures manifest per `skills/free-assets/SKILL.md`.

> Modes: **B** = runs on the device/browser · **N** = AItools native task (user chooses server processing) · **V** = approved outside processor. Each mode is qualified at its own gate.
> Gate order is fixed. A failed gate resumes from where its evidence ends. One timed block per tool: 8 / 10 / 23 / 10 / 9 minutes. A timer ending never closes a gate.

## zip-extract

`Phase N · Pilot · Modes B/N · Playbook p.48` · Status: **Planned** · Exposure: **hidden**

> Worked card (p.17): entries chosen by stable ID; contained scratch; observed (not declared) byte/entry limits. Oracle: independent extraction hash compare incl. Unicode, empty dir, duplicates, truncated, cancelled. Comparator 7-Zip + a browser extractor, ≥20% lower p95 to first valid selected result, 100% hash match.

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Preview and extract supported entries by stable IDs with safe canonical output paths. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin flags and compression methods. Use bounded streams and a validated entry/path plan. Qualify byte budgets and supported destination paths. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Independent decompressor verifies selected bytes, with predictable resource stops. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use an independent ZIP reader. Assert entry IDs, declared directory structure, exact payload hashes where promised, and fail-closed cancellation and limits. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## zip-list

`Phase N · Core · Modes B/N · Playbook p.49` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Browse headers and metadata within bounded parsing limits. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin flags and compression methods. Use bounded streams and a validated entry/path plan. Qualify byte budgets and supported destination paths. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Measure first-list latency and confirm no payload extraction. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use an independent ZIP reader. Assert entry IDs, declared directory structure, exact payload hashes where promised, and fail-closed cancellation and limits. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## zip-test

`Phase N · Core · Modes B/N · Playbook p.49` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Report exact integrity check coverage and separate unreadable entries. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin flags and compression methods. Use bounded streams and a validated entry/path plan. Qualify byte budgets and supported destination paths. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Detect known CRC and truncation failures with zero extracted exports. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use an independent ZIP reader. Assert entry IDs, declared directory structure, exact payload hashes where promised, and fail-closed cancellation and limits. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## zip-create

`Phase O · Core · Modes B/N · Playbook p.48` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Create interoperable archive using declared method and file/path map. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin flags and compression methods. Use bounded streams and a validated entry/path plan. Qualify byte budgets and supported destination paths. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Recover Unicode paths, empty folders and content hashes independently. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use an independent ZIP reader. Assert entry IDs, declared directory structure, exact payload hashes where promised, and fail-closed cancellation and limits. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## zip-multipart-open

`Phase N · Expansion · Modes N · Playbook p.51` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Identify grouped parts, reject ambiguous and incomplete sets, then extract verified inputs. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin flags and compression methods. Use bounded streams and a validated entry/path plan. Qualify byte budgets and supported destination paths. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Group correctly when uploads are shuffled or similarly named. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use an independent ZIP reader. Assert entry IDs, declared directory structure, exact payload hashes where promised, and fail-closed cancellation and limits. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## zip-compare

`Phase N · Expansion · Modes B/N · Playbook p.51` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Compare tree and selected checksums with clear validation depth. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin flags and compression methods. Use bounded streams and a validated entry/path plan. Qualify byte budgets and supported destination paths. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Correct distinctions for duplicate paths, case variants and modified bytes. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use an independent ZIP reader. Assert entry IDs, declared directory structure, exact payload hashes where promised, and fail-closed cancellation and limits. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## zip-recover

`Phase N · Expansion · Modes N · Playbook p.52` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Attempt bounded recovery of readable entries and emit a coverage report. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin flags and compression methods. Use bounded streams and a validated entry/path plan. Qualify byte budgets and supported destination paths. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Verify each recovered entry independently and label partial coverage. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use an independent ZIP reader. Assert entry IDs, declared directory structure, exact payload hashes where promised, and fail-closed cancellation and limits. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## zip-encrypt

`Phase O · Expansion · Modes B/N · Playbook p.50` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Write approved AES ZIP profile and disclose compatibility trade-offs. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin flags and compression methods. Use bounded streams and a validated entry/path plan. Qualify byte budgets and supported destination paths. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Independent encrypted round-trip with no cleartext fallback. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use an independent ZIP reader. Assert entry IDs, declared directory structure, exact payload hashes where promised, and fail-closed cancellation and limits. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## zip-repack

`Phase O · Expansion · Modes B/N · Playbook p.50` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Recreate with supported compression and a name/metadata transformation report. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin flags and compression methods. Use bounded streams and a validated entry/path plan. Qualify byte budgets and supported destination paths. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Independent hashes match and every skipped or changed entry is explicit. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use an independent ZIP reader. Assert entry IDs, declared directory structure, exact payload hashes where promised, and fail-closed cancellation and limits. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## zip-split-create

`Phase O · Expansion · Modes N · Playbook p.50` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Make ordered set of interoperable parts using documented split semantics. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin flags and compression methods. Use bounded streams and a validated entry/path plan. Qualify byte budgets and supported destination paths. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Reference reader opens complete set and classifies missing parts predictably. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use an independent ZIP reader. Assert entry IDs, declared directory structure, exact payload hashes where promised, and fail-closed cancellation and limits. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |
