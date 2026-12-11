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

## Refresh at 8bf9486

Checked against 8bf9486 as evidence/P001-A.G/review.md's refresh says: 18 claims: 3 decisions (D-195, D-190, D-181), 5 pockets (P001-A.V, P002-A.E, P002-A.Y, P001-A.E, P002-A.R), 7 guide lines (P001.md:11, :37, :40-47, :76-77, :78-79; P002.md:26, :46), 1 owner action (OA-08) and 2 CLAUDE.md lines (:226, :385). R3's documented facts were read on 9 Dec and are not re-read. 2 changed, in the note:
- Retired-by line: OA-08, open at 479408d, is decided by D-198; the owner follows its ready-to-sign steps before the first deploy (OWNER-ACTIONS.md:16 at 8bf9486).
- R1: D-195's line on the first live check (register :710) now waits until "the owner has followed OA-08's steps" (register :719 at 8bf9486).
Also checked, no change: D-201 makes PostgreSQL 18 and E's bootstrap starts it (register :903 at 8bf9486), so R2's "P001-A.E's command" holds; D-220 gives the template shim's removal to V and P002-A.Q and keeps P002-A.R retired (register :1155 at 8bf9486).
