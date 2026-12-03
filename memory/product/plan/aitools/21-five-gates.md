# AItools · The five gates (every tool passes all five, in order)

Sources: AP p.5–8, 15, 21–25; AB p.3, 34–35, 45–47.

## 1. The gates

| Gate | First work block | What the owner receives | Pass condition |
|---|---|---|---|
| **1 · Plan in depth** | 8 min | Tool card, examples, acceptance oracle, comparator, one objective | Meaning, scope, edge cases and benchmark **frozen before any timed result** |
| **2 · Build the right architecture** | 10 min | Route/adapter/worker decision, resource plan, data path, compatibility notes | Runtime probe and baseline pass. Safety boundary and rollback written |
| **3 · Build the advanced tool** | 23 min | Working vertical slice through the normal entry point | Real outputs validate in an **independent** parser. Expected failures are actionable and bounded. Covers success, unsupported, cancelled, retry and expiry, from UI upload to opened output |
| **4 · Compare and beat** | 10 min | Fixed comparator, paired measurements, attempts and exclusions | Quality floors first, then the pre-registered win under exact conditions. Compute, first-preview and end-to-end timed separately |
| **5 · Run regression tests** | 9 min | Clean-build CI, evidence bundle, candidate state, rollback | Required regression, verification and release-state checks pass. **Re-run Gate 4 if benchmark-affecting code changed** |

**Rules**
- Gate order is mandatory.
- A failed gate resumes where its evidence ends.
- Extra time is logged.
- A timer ending never closes a gate.
- "World-best" means one pre-registered differentiator that beats the strongest lawfully accessible comparator. Otherwise Gate 4 stays **Benchmark pending** (AP p.5–6).
- A fast but wrong output fails (AB p.46).

## 2. Release labels (AP p.4–5)

| Label | Required evidence |
|---|---|
| Planned | Owner, versioned card, spec, corpus, comparator |
| In implementation | Gates 1–2 passed |
| Implemented | Gate 3 passed through the normal route |
| Benchmark pending | Implemented, but no qualifying Gate 4 evidence |
| Regression pending | Gates 1–4 passed. Final package, CI or release-reset check remains |
| Completed | All 5 gates have dated evidence for the candidate commit |
| Released | Completed, enabled in the target, smoke-tested, rollback ready |
| Blocked | Named dependency or failing threshold, saved work, next step |

## 3. Evidence record (one machine-readable + one readable per tool, AP p.7)

Fields:

`tool ID and public scope · project phase · baseline commit · candidate commit · branch · gate number/state · actual elapsed time · fixture IDs + SHA-256 · engine/runtime versions · requirement-to-test links · commands + exit status · pass/fail totals · comparator + settings · regression ownership · release exposure · rollback reference`

Missing evidence is marked **Pending**. User file contents never appear.

Location: `docs/evidence/tools/<slug>/<revision>/` (AB p.28).

**Minimum proof per claim (AP p.8):**

| Claim | Proof |
|---|---|
| Correct output | Real file reopened in an independent parser, plus semantic checks |
| Local-only | Browser trace showing no content, OCR text, filenames or derived data leave the device |
| Secure deletion/expiry | Result denial, deletion lifecycle, reconciliation, staging clean-up |
| Accessible | Keyboard-only start to output, focus and error announcements, zoom, automated + manual |
| Stable under load | Job mix, concurrency, sizes, resource peaks, failures, latency distribution, artifact integrity |
| Best on a named measure | Version, fixed corpus, equivalent outputs, measured advantage, comparator limits |

## 4. Tool card (fill at Gate 1, AP p.15)

```
Deliverable:   [TOOL_ID] · [TASK] · [BASE_COMMIT] · [BRANCH] · [PHASE_LETTER]
Format:        formats/versions/subset · output meaning · options/defaults/limits · preserved · will change/lost · deferred · errors + user action
Execution:     adapter/mode/engine version · rejects · success/retry/cancel/expiry/partial · runtime + device · CPU/memory/disk/durability/privacy limits
Verification:  fixtures · oracle (tool, output, tolerance) · comparator (name, access, version) · matching options · correctness floors · ONE named win (metric, threshold, sample plan)
Compatibility: bounded files/contracts · tools to re-run · preserved behaviour · scope DISABLED/STAGING/APPROVED · kill switch/rollback · next action
```

## 5. Gate 4 benchmark worksheet (AP p.21–22; AB p.46–47)

**Worksheet fields:**
- **Claim:** operation, subgroup, metric, comparator, device.
- **Baselines:** AItools commit, comparator, configuration, access, test date, feature parity.
- **Corpus:** hashes, access, strata, expected results, sampling unit, pairing, device classes, run order. Engineering set + **frozen holdout**.
- **Output equivalence:** properties, oracles, quality floor, allowed differences.
- **Measurement scope:** task start/end, compute start/end, cold/warm, setup, network, worker size, limits.
- **Sample plan:** **≥ 30 paired runs** for a preliminary p95, more if variable. State the percentile method and confidence intervals (paired bootstrap, resampling documents).
- **Comparison rule:** primary threshold, non-regression minimums, per-stratum floors, error treatment, exclusions.
- **Result:** raw data, attempted/completed pairs, quality pass rate, distributions, confidence, exclusions, decision.

**How to compute and report:**
- Improvement = (baseline − candidate) / baseline × 100%.
- Never hand-pick reruns.
- Never advertise a comparison until the written rule supports it.
- If the threshold is missed: find the bottleneck, return to Gate 3, and retest on the original holdout.

**Proposed hurdles (AB):**

| Family | Hurdle |
|---|---|
| Generic | ≥ 20% faster median end-to-end, or ≥ 10% smaller output at matched quality |
| Image | ≥ 10% median byte saving at similar perceptual quality (SSIMULACRA2), or ≥ 20% p95 |
| PDF | 100% page/label/link assertions + one workflow win. Redaction: zero leakage |
| ZIP/RAR | 100% hash parity, zero partial outputs labelled success, plus ≥ 20% faster p95 or ≥ 25% fewer interactions |
| CAD | Paper-scale error ≤ 0.1 mm, zero silent unit changes |
| OCR | CER clean English ≤ 2%, clean Hindi ≤ 4%, hard mixed ≤ 10%. Leadership = ≥ 10% relative CER reduction or ≥ 25% faster correction |

## 6. Gate 5 regression matrix (AP p.22–23)

Run from a fresh checkout with locked versions, hashes and seeds.

| Layer | What is re-checked |
|---|---|
| Input | Real route. Clean, large, unknown and unsupported files |
| Options | Typed, keyboard accessible, deterministic defaults |
| Execution | Idempotent retry, concurrency, ownership, cancel, interrupted transfer |
| Output | Independent reopen, exact or bounded-loss rule, mime and filename |
| Lifecycle | Clean-up/purge or privacy trace |
| Neighbour tools | Old route contracts, fixture snapshots, shared components |
| Release | Fresh build and lock, visibility, rollback, disabled paths |

If an environment is missing, write a **blocker record** and keep the tool disabled.

## 7. Prompts to use (AP p.21–25)

- **Gate prompts:**
  - Five-gate prompt + filled card + family overlay starts a tool.
  - Gate 4 and Gate 5 prompts.
  - Changed-code review prompt.
- **Recovery prompts:**
  - **Resume:** start from the last verified commit and ledger, and find the first gate not yet passed.
  - **Repair a failed gate:** reproduce, make one targeted fix, re-run the failing, adjacent, oracle and UI checks, and re-run the frozen comparator if options changed.
  - **Capability absent:** use the blueprint fallback behind an inactive flag. Never reroute silently.
- **Release and next-tool prompts:**
  - **Review before exposure:** clean build, every public tool checked against its gate records, pending tools stay hidden.
  - **Next tool without regressions:** pick the highest-value next tool whose Gate 2 dependencies exist.
- **Specialist prompts:**
  - True PDF redaction (zero remnants).
  - CAD conversion with a loss report.
  - OCR mixed-language tables.

**One-hour checkpoint (AP p.25):**
- operation ID
- elapsed gate time
- baseline and candidate commit
- state and gates passed (with links)
- remaining gap
- resume command
- independence from other work
- exposure

The state never changes just because the hour ended.
