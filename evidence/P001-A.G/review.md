made at 4e06a75 (branch retired-1): the independent review of the first retired pass, over the six notes at 97dd7d2 and proposals.md, with each finding's answer typed as D-172 says (amended by D-197). Each note's review.md holds the findings on it; this one also holds the three on D-NEW-1 and row T, which concern the pass. "proposals": the texts the orchestrator merges, not committed here.

## Lenses

spec conformance: pass-with-fixes (2). facts (every file:line, decision id, count, pocket id and documented fact, against 479408d and the live sources): pass-with-fixes (4). break (public-repository hygiene, reproducibility, wrong numbers or dependencies, facts a receiving pocket would build on): pass-with-fixes (4).

## Findings on the pass and on this note

| lens | # | severity | type | resolution | commit |
|---|---|---|---|---|---|
| spec conformance | 1 | major | breaks | register :6, CLAUDE.md:437-439: D-NEW-1 says T waits for F, since T's start time and memory numbers are F's (register :701; reports/P001-A.md:16, :29); E and O leave its Evidence, Options, Choice and Reason; row T's last cell becomes "F", not "E, F, O" | proposals |
| facts | 2 | minor | breaks | as spec conformance 1 | proposals |
| facts | 3 | minor | new requirement | not needed, D15: 9b2c551's message already says "The ledger rows P007-A.OTP, P007-A.PIN and P100-A.SMS are added after PROG version 4 merges (it rewrites the ledger)."; after break 2, R2 names P007-A.P, which has its row (plan/progress.csv:225) | - |
| break | 1 | major | breaks | as spec conformance 1 | proposals |
| break | 2 | minor | breaks | D-195 (register :713, :718): R2 names P007-A.P, where the outbox engine and its 13 tests arrive (docs/design/sign-in.md:410), and so does the G section | 4e06a75, proposals |
| break | 3 | minor | breaks | CLAUDE.md:438-439: R3's third test adds "the SMS sender's idempotency key: not verified, CLAUDE.md:439" | 4e06a75 |

## Convergence re-review (9 Dec, at b6ce767)

spec conformance: pass-with-fixes (1). facts: pass-with-fixes (3). break: pass-with-fixes (1). No blocker or major. The findings on the pass and on this note, answered by the orchestrator:

| lens | # | severity | type | resolution | commit |
|---|---|---|---|---|---|
| spec conformance | 1 | minor | breaks | register :6, :713: no committed line says T waits; register :701 makes T's note a pointer that needs no number from F. D-NEW-1 drops its T evidence; T's 'depends on' cell stays '-' as D-195 committed it (proposals section 4 drops that bullet) | proposals |
| facts | 1 | minor | breaks | register :714: M and T are not tied to each other's wait. M's restatement was posted on 9 Dec and is seen (D-198), and T's note is the pointer in register :701, so D-NEW-1's second pass writes and reviews both now | proposals |
| facts | 2 | minor | breaks | CLAUDE.md:439: R3's third test now says what the repository answers (send() takes no key; the loop sends while the challenge is still 'sent', docs/design/sign-in.md:111-112, labelled [inferred]) and leaves only the supplier's own key not verified until OA-09; 254 to 282 words | this commit |
| break | 1 | minor | breaks | as facts 1 | proposals |

## Net change

Run from the repository root.
$ for c in 97dd7d2 4e06a75; do echo "$c $(git show $c:specs/P001-A.G/spec.md | LC_ALL=C wc -lw)"; done
97dd7d2      15     248
4e06a75      15     254

## Refresh at 8bf9486

tribe at 8bf9486 merged into retired-1 (D-196 to D-221, GODS-PLAN.md, CLAUDE.md split by D-206, P001-A.C's close). Each claim the note relies on or hands on was checked against 8bf9486 for supersession, amendment, renaming or retirement; the receiving pockets were checked against plan/progress.csv and the guide. The method, for all six notes:
- The guide's phase files and the books are unchanged since 479408d (`git diff --quiet 479408d 8bf9486 -- memory/product/TRIBE-BUILD-GUIDE/phases docs/books/claude`), so every guide line and pocket purpose holds; every receiving pocket is in plan/progress.csv under the same id.
- Each cited register line is in the register at 8bf9486 word for word, 8 or 9 lines lower, but four: D-157's :41 (evidence re-run on 9 Dec, FFmpeg still 6.1.1) and :44 (still no emulator here; it now points at docs/CLAUDE-DETAIL.md), D-188's :578 (tusd re-cited to set C, still rejected) and D-195's :710 (OA-08 decided by D-198; H's note changes).
- Each cited CLAUDE.md line is the line of the same number in docs/CLAUDE-DETAIL.md at 8bf9486, byte for byte (D-206), and none is a line that GODS-PLAN.md Annex B edits (GODS-PLAN.md:483-495).
- Tools, after the merge: `node scripts/gate.mjs check`, `node scripts/summaries.mjs stale` and `node scripts/summaries.mjs check` exit 0. progress.py takes a retired note as a doc pocket (its spec.md has no `## Tests`) and asks only for a commit that changed specs/<id>/ or evidence/<id>/. Nothing added.
- D-NEW-1 (two review passes) is not in the register at 8bf9486; it stays a proposal for the fold.

This note: 21 claims checked: 4 decisions (D-195, D-181, D-196, D-194), 5 receiving pockets (P002-A.L, P004-A.J, P004-A.K, P004-A.L, P007-A.P), 4 guide lines (P001.md:39, P002.md:33, P004.md:27-29, GUIDE.md:501), 1 owner action (OA-09), 4 CLAUDE.md lines (:226, :314, :316, :439), 2 places in docs/design/sign-in.md (:111-112, :410; both unchanged) and set C p. 29. 0 changed: D-198's amendment of D-196 (country codes, OA-08) leaves the SMS the first supplier call, and P007-A.P still carries the outbox engine (sign-in.md:410).
