# Image tools — 24 tools, 5 gates each

Project phases: **L, M** · Pilot lane: image-resize: fast lane

**Approved engine candidates (Book 1):** Browser: OffscreenCanvas, OPFS, pinned WASM codecs · Native: sharp (Apache-2.0) over libvips (LGPL-2.1+) · ImageMagick only as an isolated fallback · Squoosh (Apache-2.0) as comparator.

**Family rules (overlay):** Pin decoder/encoder, EXIF, colour profiles, alpha, frame timing and compression. Check the decoded result, score perceptual quality next to size, verify every animation frame and delay. Model-backed edits need an annotated corpus with failure strata. SVG is active XML: sanitise.

**Release blockers:** Wrong dimensions or orientation · silent alpha/colour loss · dropped frames · metadata still present after a privacy operation.

**Real-world fixture corpus (D-30):**
- **Sources:** CC0 only, from Poly Haven, ambientCG and cgbookcase. They cover large JPG/PNG up to 8K, 16-bit PNG, alpha maps, and EXR/HDR HDRIs.
- **Rules:** every file is recorded in the fixtures manifest per `skills/free-assets/SKILL.md`.
- **Purpose:** these add to the synthetic edge fixtures and never replace them.
- **Never** used to train or tune a model.

> Modes: **B** = runs on the device/browser · **N** = AItools native task (user chooses server processing) · **V** = approved outside processor. Each mode is qualified at its own gate.
> Gate order is fixed. A failed gate resumes from where its evidence ends. One timed block per tool: 8 / 10 / 23 / 10 / 9 minutes. A timer ending never closes a gate.

## image-resize

`Phase L · Pilot · Modes B/N · Playbook p.38` · Status: **Planned** · Exposure: **hidden**

> Worked card (p.16): still JPEG/PNG; EXIF orientation applied once; alpha never becomes opaque JPEG. Fixtures: EXIF 6/8, transparent PNG, odd sizes, checkerboard, wide-gamut. Comparator Squoosh, ≥20% lower p95 on a mobile profile, ≥30 pairs, memory recorded separately. Local-only trace includes cache-miss and repeat use.

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Resize in pixels or percent with aspect lock, exact output dimensions and a defined enlargement policy. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Pixel geometry, ringing and color fidelity across mobile and desktop inputs. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-convert

`Phase L · Core · Modes B/N · Playbook p.38` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Convert verified format pairs with explicit transparency, frame and bit-depth treatment. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Matched-profile throughput and visual fidelity with exact alpha where required. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-compress

`Phase L · Core · Modes B/N · Playbook p.39` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Tune quality or size with before/after crops and final-byte measurement. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Compare equal-quality Pareto curves and tail latency against Squoosh. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-crop

`Phase L · Core · Modes B/N · Playbook p.39` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Export fixed-ratio or freeform crop with reproducible orientation-aware coordinates. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Preview and export agree for all EXIF orientations with touch and keyboard. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-rotate-flip

`Phase L · Core · Modes B/N · Playbook p.40` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Apply orthogonal rotation and flips through reversible pre-export recipe. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Mirrored-text and geometry fixtures expose double orientation and dimension swaps. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-metadata

`Phase L · Core · Modes B/N · Playbook p.40` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Display supported EXIF, ICC, XMP and IPTC values, including location where present. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Field agreement with an independent metadata reader across approved formats. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-strip-metadata

`Phase L · Core · Modes B/N · Playbook p.40` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Strip declared categories with lossless rewrite when supported and explicit ICC policy. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Independent inspection finds targeted metadata absent and decoded pixels identical for lossless profile. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-batch

`Phase M · Core · Modes B/N · Playbook p.41` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Apply shared resize, convert or optimize recipes with progress and per-file results. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Mixed-device completion time, memory and recovery from one unsupported file. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-watermark

`Phase M · Expansion · Modes B/N · Playbook p.41` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Apply text or image watermark at standardized placement and scale across exports. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Uniform relative alignment and typography across dimensions and color spaces. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-compare

`Phase M · Expansion · Modes B · Playbook p.42` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Show registered wipe, heat map and declared metric assumptions. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Correct differences under registration, gamma and alpha changes. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-contact-sheet

`Phase M · Expansion · Modes B/N · Playbook p.42` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Make a captioned grid with orientation-correct thumbnails and fixed tile constraints. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Correct ordering, legible captions and predictable physical PDF size. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-stitch

`Phase M · Expansion · Modes B/N · Playbook p.43` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Stack or align images with fit, spacing and background controls. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Exact geometry, bounded memory and intended alpha. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-tile

`Phase M · Expansion · Modes B/N · Playbook p.43` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Export grid or rectangle tiles with origin/dimension manifest. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Reassembly yields original pixels in the exact crop profile. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-color-adjust

`Phase M · Expansion · Modes B/N · Playbook p.43` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Apply color adjustments with preview, non-destructive recipe and clamped ranges. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Reproduce histograms and visible quality on color and alpha references. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-palette

`Phase M · Expansion · Modes B · Playbook p.44` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Extract dominant colors with declared sampling and transparency treatment. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Stable under modest scaling and responsive to important accented regions. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-background-key

`Phase M · Expansion · Modes B/N · Playbook p.44` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Mask chosen solid color with threshold, spill correction and edge adjustment. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Compare matte overlap and edge halo error on labeled images. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-opaque-redact

`Phase M · Expansion · Modes B/N · Playbook p.45` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Render opaque cover into fresh output without hidden marked pixels or layers. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Independent pixel and metadata checks on approved encoding paths. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-svg-optimize

`Phase M · Expansion · Modes B/N · Playbook p.45` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Optimize a sanitized static SVG subset and refuse unsupported semantics. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Static geometry and permitted IDs survive with resource restrictions enforced. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-svg-rasterize

`Phase M · Expansion · Modes B/N · Playbook p.46` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Render safe static SVG to specified pixels with font and resource policy. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Verify glyph baseline, dimensions and symbol geometry independently. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-animation

`Phase M · Expansion · Modes B/N · Playbook p.46` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Inspect, trim and export verified profiles with controlled frame timing and loops. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Independent frame decoder agrees on compositing, disposal and duration. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-icon-pack

`Phase M · Expansion · Modes B/N · Playbook p.47` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Generate app or favicon packs with target-size manifest and safe-area preview. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Match platform-specific bounds and alpha checks. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-print-prep

`Phase M · Expansion · Modes N · Playbook p.47` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Set physical size and DPI with explicit resampling, bleed and color policy. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Print box and pixel sizes match known scenarios with stated color tolerance. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-background-ai

`Phase M · Gated · Modes B/N/V · Playbook p.45` · Status: **Planned** · Exposure: **hidden**

> **Gated:** needs a named licence / approval / vendor-consent record before it can be shown to anyone.

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Offer verified segmentation classes, editable masks and consent for any vendor path. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. Record the dependency and approval evidence before exposing the feature. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Held-out edge and matte quality, with model and runtime terms cleared. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## image-upscale-ai

`Phase M · Gated · Modes N/V · Playbook p.47` · Status: **Planned** · Exposure: **hidden**

> **Gated:** needs a named licence / approval / vendor-consent record before it can be shown to anyone.

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Upscale with approved model, side-by-side original and generated-detail labeling. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin the input/output codec pair and policy for orientation, alpha, ICC, animation and metadata. Bound decoded pixels and frames. Record the dependency and approval evidence before exposing the feature. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Compare to conventional interpolation on blinded quality and edge tests. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Decode output independently. Re-run geometry, alpha, orientation, codec and shared device-limit tests that intersect this profile. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |
