made at a1c11f5 (branch retired-2): the independent review of the second retired pass (D-222), over the two notes at a1c11f5 and proposals.md, by one Opus reviewer covering both lenses; each finding's answer typed as D-172 says (amended by D-197). Each note's review.md holds the findings on it: findings 1 to 5 are on this note, 6 and 7 on T's (evidence/P001-A.T/review.md). "proposals": the texts the orchestrator merges, not committed here.

## Verdict

Blockers or majors found: 1 major, 6 minors, all record fixes in the two notes. Checked correct by the reviewer: every other citation; set C p. 685 re-read (pdftotext 24.02.0, footer 685/1000); P001.md:60-62 and :74; no fact handed on twice; nothing dropped; hygiene clean.

## The head's rulings on the pass (12 Dec)

- R2-1: no new conflict row. C-019 already records that Mux's token subject is the playback ID (Decision D-195); the fold adds the guide's lines (P001.md:61-62, P017.md:31) to C-019's Sources cell, and the next conflict id stays C-128.
- R2-2: no fix to D-222's "register :701": that entry's evidence is pinned "at 479408d", where :701 is right.
- R2-3: Mux's token subject, its default token lifetime and what its edge refuses at expiry stay not handed on, since none can be re-read here; P017-A.A reads them (P017.md:71-73), as R5 says.

## Findings on this note

| # | type | grade | normal work or deliberate only | ruling | answer | commit |
|---|---|---|---|---|---|---|
| 1 | breaks (R2) | major | normal work | RR1 | R2 names P017-A.O (P017.md:114-115), the same V3 Step 11 p951 test as P022-A.O, with the same warning: under Mux both hold only once the token has expired [inferred from C-019]. The fold adds P017-A.O to C-019's Tests cell | this commit, proposals |
| 2 | breaks (R1) | minor | normal work | RR2 | R1 cites P017.md:114-115: P017-A.O already expires the grant between requests on the child playlist, an encrypted segment and the key path; the new test, renamed, adds only a token that expires while the grant is still valid | this commit |
| 3 | new requirement | minor | normal work | RR3 | R3 records the revoke gap: a revoked viewer's token plays until it expires, so P017-A.N's "manifest 403" right after a refund revoke (P017.md:112) holds only once the token has expired, bounded by its lifetime. The fold widens C-019's gap text to name the revoke case; no new row | this commit, proposals |
| 4 | breaks (R4) | minor | normal work | RR4 | R4 says no guide pocket names DRM or FLAG_SECURE (no phase file has the words, checked 12 Dec), so the hand-off to P022 is [inferred] from docs/CLAUDE-DETAIL.md:263 and :270 | this commit |
| 5 | breaks (R5) | minor | normal work | RR5 | R3's and R4's quotes are labelled `documented`, with the book, the page and the read date, 12 Dec 2026 (D-195's Labels bullet, register :725) | this commit |

## Net change

Run from the repository root.
$ git show a1c11f5:specs/P001-A.M/spec.md | LC_ALL=C wc -lw
     16     585
$ LC_ALL=C wc -lw < specs/P001-A.M/spec.md
     16     690

## Fix check (be8225f)

One new reviewer read the fix diff (a1c11f5 to be8225f) and the fold's proposals: no blocker or major. The major is fixed: R2 names P017-A.O with the same Mux warning as P022-A.O, and R3 states the revoke gap, so P017-A.N cannot build on a 403 before expiry. RR2 to RR7 are answered as ruled; every cited line re-read at 4b03d7c is correct; C-019's three quoted old texts match `plan/conflicts.md` exactly.

| # | Type | Grade | Cause | Fix |
|---|---|---|---|---|
| 1 | breaks (R2) | minor | normal work | the fold's C-019 Tests cell named P017-A.O but not P022-A.O, which R2 warns the same way (P017.md:115, P022.md:115); the cell now names both, at the fold |

Hygiene on the 4 changed files: `node scripts/scan-logs.mjs` 0 hits, `bash scripts/secret-scan.sh` 0 hits.
