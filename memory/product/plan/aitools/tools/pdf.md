# PDF tools — 28 tools, 5 gates each

Project phases: **I, J, K** · Pilot lane: pdf-merge: fast lane

**Approved engine candidates (Book 1):** PDF.js (Apache-2.0) reader in a worker · qpdf (Apache-2.0) structure · pikepdf (MPL-2.0) edits · PDFium (BSD-style) render/oracle · pdf-lib for the local merge pilot · LibreOffice headless (network off, pinned fonts) for Office · veraPDF for PDF/A. MuPDF and Ghostscript are AGPL/commercial → licence-gated.

**Family rules (overlay):** State the policy for boxes, fonts, annotations, forms, bookmarks, links, metadata, tagging, encryption, attachments and signatures. Keep appearance change, semantic rewrite and repair separate. True redaction, signing and archival are separate high-assurance operations. Visual concealment is never proof of removal.

**Release blockers:** Unexpected page order · redaction leak · hidden signature impact · output that does not reopen correctly.

> Modes: **B** = runs on the device/browser · **N** = AItools native task (user chooses server processing) · **V** = approved outside processor. Each mode is qualified at its own gate.
> Gate order is fixed. A failed gate resumes from where its evidence ends. One timed block per tool: 8 / 10 / 23 / 10 / 9 minutes. A timer ending never closes a gate.

## pdf-merge

`Phase I · Pilot · Modes B/N · Playbook p.26` · Status: **Planned** · Exposure: **hidden**

> Worked card (playbook p.15–16): A/B/A multiplicity oracle; page boxes, rotation and text anchors preserved; keyboard reorder. Comparator Adobe Acrobat Merge PDF, ≥30 paired interleaved runs, target ≥20% lower p95 end-to-end with zero semantic change.

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Ordered page recipe with distinct source/page IDs and explicit outline, form and signature policy. Page content and boxes survive. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Compare the steps to reorder mixed-page inputs and independently verify untouched renders. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-split

`Phase I · Core · Modes B/N · Playbook p.27` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Split by range or fixed interval. Logical page labels resolve to exact physical pages or show ambiguity. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Verify inclusive endpoints and duplicated labels before export. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-extract-pages

`Phase I · Core · Modes B/N · Playbook p.27` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Export one selected subset in requested order with identity preview. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Count review actions in a long mixed-orientation source and verify exact output order. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-organize

`Phase I · Core · Modes B/N · Playbook p.28` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Move, duplicate and delete pages through a reversible recipe. Stable IDs survive undo and redraw. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Compare keyboard-only task completion and exact page order. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-rotate

`Phase I · Core · Modes B/N · Playbook p.28` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Apply 90-degree page rotations to selection, preserving vectors and promised geometry. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Check all initial/inherited rotations with mixed text and image pages. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-compress

`Phase J · Core · Modes N · Playbook p.28` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Compare lossless reduction and explicit lossy presets. Preserve searchable text and list removed features. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Match render fidelity and text preservation before comparing output size and time. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-to-images

`Phase J · Core · Modes B/N · Playbook p.29` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Rasterize selected pages to PNG/JPEG with declared crop, DPI, color and background. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Verify pixels and fidelity on transparency, tiny fonts and mixed page sizes. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-from-images

`Phase J · Core · Modes B/N · Playbook p.29` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Create ordered multipage PDF honoring display orientation and page-size rules. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Compare user effort and verify page boxes and embedded image fidelity. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-watermark

`Phase K · Core · Modes B/N · Playbook p.30` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Stamp text or image without rasterizing unrelated content. Preview anchor and opacity. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Known coordinates agree across page boxes and rotations, with portable glyphs. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-page-numbers

`Phase K · Core · Modes B/N · Playbook p.30` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Insert visible numbering with offset, exclusions and styling. Keep page labels separate. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Reproduce two numbering sequences without modifying an excluded cover. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-protect

`Phase K · Core · Modes N · Playbook p.30` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Encrypt using an approved interoperable profile. Verify reopen with supplied password. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Verify correct reader interoperability and zero accidental cleartext exports. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-unlock

`Phase K · Core · Modes N · Playbook p.31` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Produce a readable copy only when the authorized user supplies valid credentials. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Distinguish invalid, missing, damaged and unsupported cases before export. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-crop

`Phase I · Expansion · Modes B/N · Playbook p.31` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Update view or print boxes with numeric units and preview. Disclose retention of hidden content. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Check authored boxes after rotation and identify the distinction from content removal. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-resize

`Phase I · Expansion · Modes N · Playbook p.32` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Fit, fill or scale pages to target physical sheet size with selectable transform policy. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Preserve print geometry and link hit areas on reference files. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-extract-images

`Phase J · Expansion · Modes N · Playbook p.32` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Extract eligible image objects or occurrence renders and label the chosen interpretation. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Stable selection with repeated objects, soft masks and inline images. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-extract-text

`Phase J · Expansion · Modes B/N · Playbook p.33` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Export embedded text with page markers and optional coordinates. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Score ordering and Unicode for mixed scripts, fonts and multicolumn layouts. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-preflight

`Phase J · Expansion · Modes N · Playbook p.35` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Report structural, selected standards and compatibility findings with checker identity. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Agreement on known rule violations and meaningful report navigation. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-from-office

`Phase J · Expansion · Modes N · Playbook p.37` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Convert supported Office inputs using an isolated renderer and pinned fonts. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Measure clipping, wrapping and page breaks against references, including Devanagari. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-metadata

`Phase K · Expansion · Modes B/N · Playbook p.33` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Inspect and edit supported properties with separate XMP and document info results. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Verify edited properties when source metadata streams disagree. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-annotate

`Phase K · Expansion · Modes B/N · Playbook p.33` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Add and edit annotations with editable export or an explicit flatten choice. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Verify hit areas, independent viewer compatibility and undo on rotated pages. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-form-fill

`Phase K · Expansion · Modes N · Playbook p.34` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Fill supported AcroForm fields and regenerate appearances. Report incompatibilities. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Independent reopen confirms values and appearance for text fields, radios and checkboxes. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-flatten

`Phase K · Expansion · Modes N · Playbook p.34` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Bake selected annotations or forms into content and independently inspect resulting interactivity. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Compare appearance and count remaining widgets, annotations and actions. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-visual-sign

`Phase K · Expansion · Modes B/N · Playbook p.35` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Place a drawn or image signature as a visual mark with preview and undo. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Verify exact position across viewers and identify the mark type unambiguously. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-compare

`Phase K · Expansion · Modes N · Playbook p.35` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Align pages and show separate visual and text differences, including inserted pages. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Precision and recall on known edits with changed pagination. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-to-pdfa

`Phase K · Expansion · Modes N · Playbook p.36` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Convert to one stated PDF/A profile and independently validate that profile. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Conformance pass rate plus visible and text preservation. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-to-office

`Phase J · Gated · Modes N/V · Playbook p.36` · Status: **Planned** · Exposure: **hidden**

> **Gated:** needs a named licence / approval / vendor-consent record before it can be shown to anyone.

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Produce tested DOCX/XLSX/PPTX profiles with declared editable reconstruction scope. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. Record the dependency and approval evidence before exposing the feature. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Independently verify paragraphs, table cells, reading order and editability per profile. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-redact

`Phase K · Gated · Modes N · Playbook p.37` · Status: **Planned** · Exposure: **hidden**

> **Gated:** needs a named licence / approval / vendor-consent record before it can be shown to anyone.

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Remove selected content irreversibly in validated profiles with independent remnant checks. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. Record the dependency and approval evidence before exposing the feature. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Verify no recoverable marked strings, images or sensitive metadata on synthetic fixtures. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## pdf-cert-sign

`Phase K · Gated · Modes N/V · Playbook p.38` · Status: **Planned** · Exposure: **hidden**

> **Gated:** needs a named licence / approval / vendor-consent record before it can be shown to anyone.

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Sign with approved key/trust model and report integrity, trust chain and timestamps independently. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Choose the reading, writing and independent verification adapters separately. Qualify affected page boxes, object features and signature behavior. Record the dependency and approval evidence before exposing the feature. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Verify valid, changed-after-signing and indeterminate cases with an independent verifier. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Reopen in a second PDF reader and compare the affected geometry, visual content or semantic fields. Re-run shared page-order, text and preview fixtures. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |
