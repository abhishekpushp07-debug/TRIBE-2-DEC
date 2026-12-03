# RAR tools — 6 tools, 5 gates each

Project phases: **P** · Pilot lane: rar-extract: standard lane

**Approved engine candidates (Book 1):** Official UnRAR shared library inside a sandbox; cross-check with 7-Zip or libarchive (BSD). WinRAR has its own EULA. RAR creation for a public service needs written licence terms.

**Family rules (overlay):** Pin the RAR generation, approved decoder and packaging licence. Keep list-only, integrity check and extraction distinct. Licensed fixtures only. Define unsupported/retry states first. Never allow creation through an extraction route.

**Release blockers:** An entry escapes its scope · bytes differ · limits fail · "success" hides failed entries.

> Modes: **B** = runs on the device/browser · **N** = AItools native task (user chooses server processing) · **V** = approved outside processor. Each mode is qualified at its own gate.
> Gate order is fixed. A failed gate resumes from where its evidence ends. One timed block per tool: 8 / 10 / 23 / 10 / 9 minutes. A timer ending never closes a gate.

## rar-extract

`Phase P · Pilot · Modes N · Playbook p.52` · Status: **Planned** · Exposure: **hidden**

> Worked card (p.17–18): single volume first; compatibility matrix; licensed worker; password log hygiene; no creation. Comparator licensed WinRAR/official decoder, ≥20% better p95 with exact output equality — otherwise pre-register another advantage or Gate 4 stays pending.

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Select supported entries with approved decoder and disclose exact format limitations. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin and approve the RAR decoder or writer. Declare generation, method, solid, encryption and volume support. Enforce the stated license and resource boundaries. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Match approved independent reference hashes and bound solid-archive work. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Run reference output or integrity checks. Exercise applicable volume, method, credential, cleanup and ZIP-neighbor regressions. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## rar-list

`Phase P · Core · Modes N · Playbook p.53` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Safely list supported entry metadata and visible volume/solid flags. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin and approve the RAR decoder or writer. Declare generation, method, solid, encryption and volume support. Enforce the stated license and resource boundaries. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Distinguish password-required headers from unreadable and unsupported inputs. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Run reference output or integrity checks. Exercise applicable volume, method, credential, cleanup and ZIP-neighbor regressions. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## rar-test

`Phase P · Core · Modes N · Playbook p.53` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Check supported volumes and entries with explicit coverage and integrity status. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin and approve the RAR decoder or writer. Declare generation, method, solid, encryption and volume support. Enforce the stated license and resource boundaries. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Classify corruption, password and method failures as distinctly as evidence permits. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Run reference output or integrity checks. Exercise applicable volume, method, credential, cleanup and ZIP-neighbor regressions. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## rar-multipart-open

`Phase P · Expansion · Modes N · Playbook p.53` · Status: **Planned** · Exposure: **hidden**

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Group and validate complete volume sets before bounded extraction. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin and approve the RAR decoder or writer. Declare generation, method, solid, encryption and volume support. Enforce the stated license and resource boundaries. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Match reference extraction and catch gaps before expensive processing where possible. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Run reference output or integrity checks. Exercise applicable volume, method, credential, cleanup and ZIP-neighbor regressions. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## rar-recovery

`Phase P · Gated · Modes N/V · Playbook p.54` · Status: **Planned** · Exposure: **hidden**

> **Gated:** needs a named licence / approval / vendor-consent record before it can be shown to anyone.

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Apply approved recovery semantics and verify all emitted entries. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin and approve the RAR decoder or writer. Declare generation, method, solid, encryption and volume support. Enforce the stated license and resource boundaries. Record the dependency and approval evidence before exposing the feature. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Obtain recovery rights and verify allowed recovery-record profiles independently. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Run reference output or integrity checks. Exercise applicable volume, method, credential, cleanup and ZIP-neighbor regressions. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |

## rar-create

`Phase P · Gated · Modes N/V · Playbook p.54` · Status: **Planned** · Exposure: **hidden**

> **Gated:** needs a named licence / approval / vendor-consent record before it can be shown to anyone.

| Gate | Time | What this tool must do (from its card) | Gate passes when |
|---|---|---|---|
| 1 · Plan in depth | 8 min | Scope this tool to the following contract. Create through a contract-approved writer and pinned format profile. Commit fixture coverage, exclusions and a falsifiable pass condition before implementing. | Tool card, examples, acceptance oracle, comparator and one objective are written and frozen before any timed result. |
| 2 · Right architecture | 10 min | Use the existing workbench, registry and admitted mode. Pin and approve the RAR decoder or writer. Declare generation, method, solid, encryption and volume support. Enforce the stated license and resource boundaries. Record the dependency and approval evidence before exposing the feature. | Route/adapter/worker choice, resource plan, data path and compatibility notes; runtime probe and baseline pass; safety boundary and rollback written. |
| 3 · Advanced tool | 23 min | Complete the normal route with selection, validation, progress where measurable, verified result and actionable failure. Validate the contract before enabling a flag. | Working slice through the normal entry point (upload → options → result opened); success, unsupported, cancelled, retry and expiry all handled; outputs validate in an independent parser. |
| 4 · Compare and beat | 10 min | Independent reader interoperability plus written commercial deployment clearance. Match outcome quality, then measure a win against the strongest accessible comparator using the frozen test plan. Save results and rerun after tuning. | Fixed comparator, ≥30 paired runs for a preliminary p95, compute / first-preview / end-to-end timed separately; quality floors met first, then the pre-registered win. |
| 5 · Regression | 9 min | Run reference output or integrity checks. Exercise applicable volume, method, credential, cleanup and ZIP-neighbor regressions. Attach clean-build and rollback evidence before marking Completed. | Fresh checkout with locked versions, hashes and seeds; neighbour tools and shared fixtures re-run; Gate 4 re-run if benchmark-affecting code changed; evidence bundle + rollback pointer. |
