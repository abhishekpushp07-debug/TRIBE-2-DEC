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

## Net change

Run from the repository root.
$ for c in 97dd7d2 4e06a75; do echo "$c $(git show $c:specs/P001-A.G/spec.md | LC_ALL=C wc -lw)"; done
97dd7d2      15     248
4e06a75      15     254
