made at a1c11f5 (branch retired-2): the independent review of the second retired pass (D-222), over the two notes at a1c11f5 and proposals.md, by one Opus reviewer covering both lenses; each finding's answer typed as D-172 says (amended by D-197). Findings 6 and 7 are on this note; the verdict, findings 1 to 5 and the head's rulings on the pass (R2-1 to R2-3) are in evidence/P001-A.M/review.md.

## Findings on this note

| # | type | grade | normal work or deliberate only | ruling | answer | commit |
|---|---|---|---|---|---|---|
| 6 | breaks (R4) | minor | normal work | RR6 | R4 no longer cites J's and L's notes, which do not say who measures metrics 1 and 10. It cites docs/CLAUDE-DETAIL.md:192 (real phones only) and OWNER-ACTIONS.md:10-11 (OA-02's "P006-B (first device benchmark)", and OA-03 with it) | this commit |
| 7 | breaks (R2) | minor | normal work | RR7 | R2 says that C's table gives only the managed host's memory limit (specs/P001-A.C/spec.md:49), not PostgreSQL's own memory, and that PostgreSQL's own load is measured on the managed database in P084 (D-201, register :905). That line, re-read on 12 Dec, says "load is measured on the managed database (P084)" and names load, not memory, so R2 says no pocket names PostgreSQL's own memory rather than giving that to P084 too | this commit |

## Net change

Run from the repository root.
$ git show a1c11f5:specs/P001-A.T/spec.md | LC_ALL=C wc -lw
     15     268
$ LC_ALL=C wc -lw < specs/P001-A.T/spec.md
     15     305

## Fix check (be8225f)

One new reviewer read the fix diff (a1c11f5 to be8225f): nothing on T. Both minors are answered as ruled; the report line is 158 characters, measured as the other report lines are; `node scripts/scan-logs.mjs` and `bash scripts/secret-scan.sh` give 0 hits.
