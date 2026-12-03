# OCR tools — 14 tools, 5 gates each

Project phases: **S, T** · Pilot lane: ocr-searchable-pdf: heavy lane

**Approved engine candidates (Book 1):** Local: Tesseract.js WASM (images only) · Private server: Tesseract 5 (eng, hin) + pypdfium2/PDFium · OCRmyPDF v17 (MPL-2.0) without Ghostscript · PaddleOCR PP-OCRv5 Devanagari (Apache-2.0), models pinned by digest · Cloud (Google Document AI, Azure) off by default, per-job consent.

**Family rules (overlay):** Define printed vs handwriting, languages, preprocessing, reading order and outputs. Independent ground truth. CER/WER by language and difficulty. Tables: cell correctness plus merged-cell and row/column alignment. Averages must never hide missing pages. Keep originals intact.

**Release blockers:** Invented text · offset or duplicated text layer · silent page loss · Hindi accuracy below the cohort gate (clean English CER ≤ 2%, clean Hindi ≤ 4%, hard mixed ≤ 10%).

> Modes: **B** = runs on the device/browser · **N** = AItools native task (user chooses server processing) · **V** = approved outside processor. Each mode is qualified at its own gate.
> Gate order is fixed. A failed gate resumes from where its evidence ends. One timed block per tool: 8 / 10 / 23 / 10 / 9 minutes. A timer ending never closes a gate.

## ocr-searchable-pdf

`Phase S · Pilot · Modes N · Playbook p.61` · Status: **Planned** · Exposure: **hidden**

> Worked card (p.18–19): English, Hindi, mixed script; page-level policy for existing text; pinned OCR/overlay engines and DPI. Oracle: ground truth, CER/WER by language, search in 2 viewers, no duplicated text. Comparator OCRmyPDF with pinned language packs, ≥10% relative lower mixed-script CER, no English regression, no missing pages.

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Add searchable layer to eligible scanned pages, preserving visible scans and useful prior text. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin language packs, model/runtime digests and processing lanes. Specify reading order, geometry, raw/reviewed text semantics and privacy. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Compare render fidelity, overlay position, search hits and Hindi/mixed character errors. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use the approved independent corpus. Re-run the affected script/scan strata and checks for ordering, alignment, completeness and file cleanup. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## ocr-image-text

`Phase S · Core · Modes B/N · Playbook p.61` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Transcribe printed images with language selection and uncertain spans marked. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin language packs, model/runtime digests and processing lanes. Specify reading order, geometry, raw/reviewed text semantics and privacy. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Character/word error rates by script and scan quality, plus mobile completion. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use the approved independent corpus. Re-run the affected script/scan strata and checks for ordering, alignment, completeness and file cleanup. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## ocr-pdf-text

`Phase S · Core · Modes N · Playbook p.61` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Combine eligible embedded text and OCR output by page with provenance. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin language packs, model/runtime digests and processing lanes. Specify reading order, geometry, raw/reviewed text semantics and privacy. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Verify expected order with no duplicated native/scanned text. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use the approved independent corpus. Re-run the affected script/scan strata and checks for ordering, alignment, completeness and file cleanup. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## ocr-batch

`Phase S · Core · Modes N · Playbook p.62` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Apply per-document OCR with isolated outcomes and resumable failed files. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin language packs, model/runtime digests and processing lanes. Specify reading order, geometry, raw/reviewed text semantics and privacy. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Mixed-batch throughput and recovery with quality floors maintained. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use the approved independent corpus. Re-run the affected script/scan strata and checks for ordering, alignment, completeness and file cleanup. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## ocr-deskew-clean

`Phase S · Core · Modes B/N · Playbook p.62` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Preview reversible preparation with tracked angle, border and contrast changes. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin language packs, model/runtime digests and processing lanes. Specify reading order, geometry, raw/reviewed text semantics and privacy. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Gains on degraded fixture slices with clean typography preserved. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use the approved independent corpus. Re-run the affected script/scan strata and checks for ordering, alignment, completeness and file cleanup. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## ocr-language-auto

`Phase S · Expansion · Modes B/N · Playbook p.65` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Suggest language or script with confidence and permit override. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin language packs, model/runtime digests and processing lanes. Specify reading order, geometry, raw/reviewed text semantics and privacy. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Script detection accuracy and known confusion cases across fonts. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use the approved independent corpus. Re-run the affected script/scan strata and checks for ordering, alignment, completeness and file cleanup. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## ocr-region

`Phase T · Expansion · Modes B/N · Playbook p.63` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Transcribe selected regions with stable page-coordinate mapping and ordering. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin language packs, model/runtime digests and processing lanes. Specify reading order, geometry, raw/reviewed text semantics and privacy. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Verify coverage coordinates under rotation, crop and rectangular selection. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use the approved independent corpus. Re-run the affected script/scan strata and checks for ordering, alignment, completeness and file cleanup. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## ocr-layout-json

`Phase T · Expansion · Modes N · Playbook p.63` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Export versioned page, block, line and token positions in declared coordinates. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin language packs, model/runtime digests and processing lanes. Specify reading order, geometry, raw/reviewed text semantics and privacy. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Box alignment and reading order on multicolumn documents. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use the approved independent corpus. Re-run the affected script/scan strata and checks for ordering, alignment, completeness and file cleanup. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## ocr-table

`Phase T · Expansion · Modes N/V · Playbook p.63` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Extract table structure and export CSV/XLSX, preserving declared blanks and spans. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin language packs, model/runtime digests and processing lanes. Specify reading order, geometry, raw/reviewed text semantics and privacy. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Table structure and numeric cell accuracy, including incomplete-row behavior. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use the approved independent corpus. Re-run the affected script/scan strata and checks for ordering, alignment, completeness and file cleanup. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## ocr-form

`Phase T · Expansion · Modes N/V · Playbook p.64` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Extract values into user-provided schema, with source spans and unfilled unknowns. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin language packs, model/runtime digests and processing lanes. Specify reading order, geometry, raw/reviewed text semantics and privacy. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Field exact match and evidentiary coverage per target layout. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use the approved independent corpus. Re-run the affected script/scan strata and checks for ordering, alignment, completeness and file cleanup. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## ocr-reviewed-export

`Phase T · Expansion · Modes B/N · Playbook p.64` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Compare transcription to source, edit and export an explicitly reviewed version. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin language packs, model/runtime digests and processing lanes. Specify reading order, geometry, raw/reviewed text semantics and privacy. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Verify durable side-by-side edits and reduce reviewer correction time. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use the approved independent corpus. Re-run the affected script/scan strata and checks for ordering, alignment, completeness and file cleanup. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## ocr-sidecar

`Phase T · Expansion · Modes N · Playbook p.65` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Export verified ALTO, hOCR or TSV profiles with coordinates and encoding. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin language packs, model/runtime digests and processing lanes. Specify reading order, geometry, raw/reviewed text semantics and privacy. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Independent consumer parses output and validates Unicode and geometry. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use the approved independent corpus. Re-run the affected script/scan strata and checks for ordering, alignment, completeness and file cleanup. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## ocr-handwriting

`Phase T · Gated · Modes N/V · Playbook p.66` · Status: **Planned** · Exposure: **hidden**

> **Gated:** needs a named licence / approval / vendor-consent record before it can be shown to anyone.

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Transcribe approved scripts and styles with uncertainty and review. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin language packs, model/runtime digests and processing lanes. Specify reading order, geometry, raw/reviewed text semantics and privacy. Record the dependency and approval evidence before exposing the feature. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Writer-disjoint quality estimates and cleared model and corpus terms. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use the approved independent corpus. Re-run the affected script/scan strata and checks for ordering, alignment, completeness and file cleanup. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## ocr-equation

`Phase T · Gated · Modes N/V · Playbook p.66` · Status: **Planned** · Exposure: **hidden**

> **Gated:** needs a named licence / approval / vendor-consent record before it can be shown to anyone.

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Export supported printed equation structures in declared LaTeX/MathML profiles. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin language packs, model/runtime digests and processing lanes. Specify reading order, geometry, raw/reviewed text semantics and privacy. Record the dependency and approval evidence before exposing the feature. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Structural exact match and rerendered fractions, symbols and subscripts. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Use the approved independent corpus. Re-run the affected script/scan strata and checks for ordering, alignment, completeness and file cleanup. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |
