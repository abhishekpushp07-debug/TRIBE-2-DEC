# AItools · Project phases A–Z

Sources: AP (A–Z Build Playbook) p.4–14 and 25; AB (Architecture Blueprint) throughout.

**Two separate sequences run side by side** (AP p.5):
- **Project phases A–Z** build the shared product: shell, contracts, storage, workers, evidence, release.
- **Five gates per tool** prove each of the 96 tools on its own (`21-five-gates.md`, `tools/*.md`).

A tool's page stays **hidden** until all five of its gates pass. That holds even when its project phase is open.

**Where it lives:** a **separate Emergent web project** (D-18), React UI + FastAPI control API, linked from Tribe only by the Tribe 67 editorial link.
**Execution order** (AP p.4, 25):
1. A → B…H, one phase per prompt.
2. **First pass through I–T builds only the 6 pilots** (I, L, N, P, Q, S). The other I–T phases only freeze plans, dependencies and fixtures.
3. Then I–T are reopened for Core tools, then Expansion, then Gated (only with written approvals).
4. Finally U → Z.

---

## Foundation (A–H)

| Phase | Name | Goal | Exit evidence (AP p.8–10) | Emergent notes |
|---|---|---|---|---|
| **A** | Audit and baseline | Inventory repo, routes and flows. Record "no repo" if none. Capture baseline before any edit | git status, baseline command log, route matrix, screenshots, fixture refs | New project, so record greenfield. Dedicated branch |
| **B** | Backlog, tool contracts, release slices | Turn the 96-tool portfolio into the **tool registry** (ID, variants, mode, owner, dependencies, wave, gate status). One slice per category | Registry diff, dependency graph, release-wave table, card drafts | Registry drives what the UI shows. Unreleased tools are invisible |
| **C** | Compute, licensing, platform proof | Probe the real runtime: Web Workers/WASM, native binaries, storage, isolation, outbound network | Command output, source links, decision log, rollback route, capability matrix, ADRs | Preview cannot prove workers, memory limits or crash recovery (AP p.4). Native tools need **owner-controlled staging** (AB p.16, D-17, D-19) |
| **D** | Product shell and design system | Upload → configure → review → result flow. Universal drop, command search. Mobile single pane, desktop before/after | Route inventory, keyboard/viewport recordings, a11y scan, visual diff | WCAG 2.2 AA (AB p.24) |
| **E** | Shared tool and job contracts | Versioned metadata, typed errors, lifecycle, idempotency, cancel | Contract tests, state-transition assertions, concurrency replay | Job states: queued, running, validating, succeeded, partial, failed, canceled (AB p.18) |
| **F** | File ingest, delivery, lifecycle | Scoped, expiring delivery. Clean-up. **Three retention clocks tested independently** (30 min abandoned / 1 h output / 4 h workspace) | Fixtures, lifecycle traces, expiry checks, clean-up counters | Bytes in Emergent Object Storage (private). Download grant TTL = min(60 s, remaining) |
| **G** | Worker isolation and resource governance | Scratch space, deadlines, quotas, isolation, no starvation | Peak metrics, clean-up traces, restart test, admission control | Lanes: fast (pdf-merge, image-resize), standard (zip, rar, dxf), heavy (ocr) (AB p.18) |
| **H** | Corpus, evidence, benchmarking | Versioned corpus manifests, independent oracles, benchmark runner | Corpus manifest, provenance, sample results, commands | Synthetic and licensed fixtures only. Evidence in `docs/evidence/tools/<slug>/<revision>/` |

## Tool families (I–T): each phase is the home of its tools

| Phase | Name | Tools (tier) | Count | Exit evidence |
|---|---|---|---|---|
| **I** | PDF assembly and page operations | **Pilot:** pdf-merge · **Core:** pdf-split, pdf-extract-pages, pdf-organize, pdf-rotate · **Expansion:** pdf-crop, pdf-resize | 7 | Feature-parity matrix, structural and visual oracles, comparator results |
| **J** | PDF conversion, compression, repair | **Core:** pdf-compress, pdf-to-images, pdf-from-images · **Expansion:** pdf-extract-images, pdf-extract-text, pdf-preflight, pdf-from-office · **Gated:** pdf-to-office | 8 | Quality/size curves, structural reports, multi-viewer results |
| **K** | PDF forms, security, controls | **Core:** pdf-watermark, pdf-page-numbers, pdf-protect, pdf-unlock · **Expansion:** pdf-metadata, pdf-annotate, pdf-form-fill, pdf-flatten, pdf-visual-sign, pdf-compare, pdf-to-pdfa · **Gated:** pdf-redact, pdf-cert-sign | 13 | Form/permission assertions, **redaction verification (zero leakage)**, signature checks |
| **L** | Image format and size operations | **Pilot:** image-resize · **Core:** image-convert, image-compress, image-crop, image-rotate-flip, image-metadata, image-strip-metadata | 7 | Codec matrix, pixel/orientation checks, quality/size results |
| **M** | Advanced image and batch | **Core:** image-batch · **Expansion:** image-watermark, image-compare, image-contact-sheet, image-stitch, image-tile, image-color-adjust, image-palette, image-background-key, image-opaque-redact, image-svg-optimize, image-svg-rasterize, image-animation, image-icon-pack, image-print-prep · **Gated:** image-background-ai, image-upscale-ai | 17 | Animation/boundary metrics, fairness, licensing records |
| **N** | ZIP opening, extraction, integrity | **Pilot:** zip-extract · **Core:** zip-list, zip-test · **Expansion:** zip-multipart-open, zip-compare, zip-recover | 6 | Fixture byte hashes, expected paths, limit/cancel/clean-up trials |
| **O** | ZIP creation and repacking | **Core:** zip-create · **Expansion:** zip-encrypt, zip-repack, zip-split-create | 4 | Independent listing/extraction, byte comparisons, encrypted-profile compatibility |
| **P** | RAR inspection, extraction, integrity | **Pilot:** rar-extract · **Core:** rar-list, rar-test · **Expansion:** rar-multipart-open · **Gated:** rar-recovery, rar-create | 6 | Compatibility matrix, decoder version, licensed scope, corpus |
| **Q** | CAD viewing, inspection, measurement | **Pilot:** cad-dxf-preview · **Core:** cad-inspect, cad-measure-2d, cad-step-view · **Expansion:** cad-iges-view, cad-ifc-view, cad-measure-3d, cad-compare · **Gated:** cad-dwg-view | 9 | Entity fixtures, coordinate invariants, previews, performance |
| **R** | CAD conversion, export, geometry | **Core:** cad-plot-pdf · **Expansion:** cad-neutral-convert, cad-mesh-convert, cad-layer-export · **Gated:** cad-dwg-convert | 5 | Round-trip and loss reports, licence/engine version |
| **S** | OCR pipeline and searchable PDF | **Pilot:** ocr-searchable-pdf · **Core:** ocr-image-text, ocr-pdf-text, ocr-batch, ocr-deskew-clean · **Expansion:** ocr-language-auto | 6 | Paired OCR reports (English, Hindi, mixed), search/selection checks, privacy traces |
| **T** | OCR layouts, tables, structured output | **Expansion:** ocr-region, ocr-layout-json, ocr-table, ocr-form, ocr-reviewed-export, ocr-sidecar · **Gated:** ocr-handwriting, ocr-equation | 8 | Labelled fixtures, region/order scores, cell alignment, versioned exports |

**Total: 96 tools** (counted by script from the cards).

**Founder tools tab (D-37):** a further **520 BF cards + 18 campus presets** live in founder families FT-H … FT-T, next to I–T, with 3 founder pilots (BF-002, BF-009, BF-004) in the first pass. See `23-founder-tools.md` and `tools/founder-roster.md`.
- Pilots: 6
- Core: 31
- Expansion: 48
- Gated: 11

## Release (U–Z)

| Phase | Name | Goal | Exit evidence (AP p.13–14) |
|---|---|---|---|
| **U** | Shared batch workflow and compatibility | Batch manifest, per-item status, retry one item | End-to-end matrix, lifecycle traces, regression hashes |
| **V** | Accessibility, usability, device polish | Keyboard, assistive tech, zoom, touch, low memory, reduced motion | Manual tests, automated reports, recordings |
| **W** | Capacity, reliability, unit economics | Staging load, p50/p95/p99, cost per job | Workload manifest, run IDs, metrics, capacity model |
| **X** | Release packaging and rollback rehearsal | Clean build, migration, kill switches (one per mode and family), rollback | CI logs, artifact IDs, release manifest, rollback log |
| **Y** | Limited rollout, live validation | Approved cohort and approved tools only | Monitor window, cohort config, runbook links, rollout decision |
| **Z** | Handoff and next cycle | Code map, inventory, clean restore rehearsal | Handoff doc, export verification, runbook review, resume checkpoint |

## Proposed AItools SLOs (AB p.25–27). Every value is a target until measured

- **Web:** p75 LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.10.
- **API:** status p95 ≤ 250 ms. Admission p95 ≤ 450 ms. 99.9% monthly availability.
- **Queues:** fast lane admitted-to-claim p95 ≤ 3 s. Heavy lane admitted-to-start p95 ≤ 45 s.
- **Integrity:** 100% on release-critical file checks.

## Pilot checklist before any tool is shown to users (AB p.48)

- A fresh checkout builds with only documented secrets.
- All six pilot routes complete on known-good files and fail clearly on unsupported ones. Each has its own flag.
- Browser-only routes have a **tested no-upload claim**: network trace blocked after warm-up, strict CSP, no third-party scripts.
- Server routes show consent, tenant scoping, cancel, expiry and deletion.
- Workers are version- and licence-pinned.
- A single family or a single tool can be switched off. The serving revision can be confirmed from outside.
- Each release packet has sample input, synthetic output, commands, logs and one result record per gate.
- The owner has decided budget, residency, proprietary codec rights, production release and the DPDP privacy review (AB p.47).
