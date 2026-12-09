made at 4e06a75 (branch retired-1): the independent review of the first retired pass, over the six notes at 97dd7d2 and proposals.md, with each finding's answer typed as D-172 says (amended by D-197). Each note's review.md holds the findings on it; those on D-NEW-1 and row T are in evidence/P001-A.G/review.md. "proposals": the texts the orchestrator merges, not committed here.

## Lenses

spec conformance: pass-with-fixes (2). facts (every file:line, decision id, count, pocket id and documented fact, against 479408d and the live sources): pass-with-fixes (4). break (public-repository hygiene, reproducibility, wrong numbers or dependencies, facts a receiving pocket would build on): pass-with-fixes (4).

## Findings on this note

| lens | # | severity | type | resolution | commit |
|---|---|---|---|---|---|
| spec conformance | 2 | minor | breaks | CLAUDE.md:397 (register :715): the L section's summary labels its claim, "from real phones only [inferred]" | proposals |
| facts | 4 | minor | breaks | D-195 (register :713): R2 names the owners of metrics 8 and 12, "owned from P013 and P016: benchmarks/metrics.md:28, :32" | 4e06a75 |
| break | 4 | minor | breaks | as spec conformance 2 | proposals |

## Net change

Run from the repository root.
$ for c in 97dd7d2 4e06a75; do echo "$c $(git show $c:specs/P001-A.L/spec.md | LC_ALL=C wc -lw)"; done
97dd7d2      12     229
4e06a75      12     236
