# Work stopped when the owner paused the session (8 Dec 2026)

The owner asked to pause until usage grows ("safely pause karna hai"). Six workflows were stopped; this folder keeps
their finished outputs so nothing is read or written twice. Everything here is raw agent output, NOT checked and NOT a
decision: verify a claim against its source before using it. Scratch paths are written `<scratch>` and UUIDs `<uuid>`.

| Path | What it is | How to resume |
|---|---|---|
| `briefs/PROG4.txt`, `prog4-wip.patch` | The P001-A.PROG version 4 builder's brief (D-191) and its uncommitted spec, tests and red log r6 (no code yet) | `git apply evidence/paused-2026-12-08/prog4-wip.patch` on a branch from `tribe`, check the red log still covers an unchanged `scripts/progress.py`, then continue from the brief |
| `briefs/A4.txt` | P001-A.A version 4's brief, with the typing of all 39 findings of the third review (`evidence/P001-A.A/review-v3.json`) | Code and tests are merged (59cdf32); left: facts.txt from a real run, facts.md, D-170 clean-up, planted defects, lint, harness logs, review.md, the independent review |
| `briefs/I3.txt`, `i3-evidence-wip.patch` | P001-A.I version 3's brief, with the typing of all 37 findings of the second review (`evidence/P001-A.I/review-v2.json`), and the uncommitted D-170 evidence clean-up | Code and tests are merged (2de0b5a); apply the patch after checking it, then planted defects, lint, the after-harness log, the integration run, review.md, the independent review |
| `lint-research/` | 4 research angles (AI agents, TypeScript and JavaScript, Python and shell, Kotlin and Android) and 4 runs that tried each rule on real tools | The synthesis step never ran: write the rule set (D-176, P001-A.LINT) from these 8 files |
| `maps-synthesis/` | The draft maps index, conflict candidates from every map, their clusters, and 8 verdict batches | Done by the maps fold (D-178, D-192): rows C-025 to C-122 in `plan/conflicts.md`, the index in `docs/books/CROSSWALK.md`, citations at book pages or bab9f46; nothing to resume |
| `signin-research/` | 1 of the 3 sign-in researchers (guide, books, ledger and first-build lessons) after the owner's answer to OA-07 | Run the sign-in decision again (`workflows/signin-decision.js`); the security and India SMS researchers had not finished |
| `workflows/` | The workflow scripts used this session: build a pocket, review a pocket (typed findings, D-172), the sign-in decision | Re-run with the same arguments |
