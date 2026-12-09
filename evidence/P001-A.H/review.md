made at 4e06a75 (branch retired-1): the independent review of the first retired pass, over the six notes at 97dd7d2 and proposals.md, with each finding's answer typed as D-172 says (amended by D-197). Each note's review.md holds the findings on it; those on D-NEW-1 and row T are in evidence/P001-A.G/review.md.

## Lenses

spec conformance: pass-with-fixes (2). facts (every file:line, decision id, count, pocket id and documented fact, against 479408d and the live sources): pass-with-fixes (4). break (public-repository hygiene, reproducibility, wrong numbers or dependencies, facts a receiving pocket would build on): pass-with-fixes (4).

## Findings on this note

| lens | # | severity | type | resolution | commit |
|---|---|---|---|---|---|
| facts | 1 | minor | breaks | D-184 (register :496, :510): R1 says only the path P002-A.E builds depends on the prefix handling (P002.md:26); P002-A.F, a committed contract with no runtime /api/openapi.json, is cut | 4e06a75 |

## Convergence re-review (9 Dec, at b6ce767)

| lens | # | severity | type | resolution | commit |
|---|---|---|---|---|---|
| facts | 3 | minor | breaks | register :6: the H summary in proposals.md now labels 'prefix handling included' [inferred], as R1 does | proposals |

## Net change

Run from the repository root.
$ for c in 97dd7d2 4e06a75; do echo "$c $(git show $c:specs/P001-A.H/spec.md | LC_ALL=C wc -lw)"; done
97dd7d2      14     291
4e06a75      14     289
