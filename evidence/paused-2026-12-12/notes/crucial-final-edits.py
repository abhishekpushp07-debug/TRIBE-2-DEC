# Applies the evidence commit's text edits, after both runs: argv[1] the worktree, argv[2] crucial caught, argv[3] gate caught.
import sys
wt, cc, gc = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
def edit(p, pairs):
    s = open(f"{wt}/{p}", encoding="utf8").read()
    for a, b in pairs:
        assert s.count(a) == 1, (p, a, s.count(a)); s = s.replace(a, b)
    open(f"{wt}/{p}", "w", encoding="utf8").write(s)
edit("specs/P001-A.CRUCIAL/tasks.md", [("- [ ] T005 [head]", "- [X] T005 [head]")])
edit("specs/P001-A.CRUCIAL/spec.md", [
 ("- `specs/P001-A.CRUCIAL/defects/crucial.json`: 282 defects, 244 on `scripts/crucial.mjs` (every rule and branch of R1 to R4 and R6, the result line and the usage), 23 on `scripts/task-lines.mjs` (X5), 14 on `scripts/budget.py` (R7) and 1 on `scripts/hardened-git.mjs` (A2 plant I); its test is `scripts/test/crucial.test.mjs` with `scripts/test/budget.test.mjs`, and it binds `scripts/hardened-git.mjs`. Evidence: `evidence/P001-A.CRUCIAL.mut-crucial/mutations.json`. The gate call (R5) joins the list with T003.",
  f"- `specs/P001-A.CRUCIAL/defects/crucial.json`: 294 defects, 244 on `scripts/crucial.mjs` (every rule and branch of R1 to R4 and R6, the result line and the usage), 23 on `scripts/task-lines.mjs` (X5), 14 on `scripts/budget.py` (R7), 1 on `scripts/hardened-git.mjs` (A2 plant I) and 12 on `scripts/gate.mjs` (the gate call, R5, since T003); its test is `scripts/test/crucial.test.mjs` with `scripts/test/budget.test.mjs` and R5's three tests of `scripts/test/gate.test.mjs`, and it binds `scripts/hardened-git.mjs`. Evidence: `evidence/P001-A.CRUCIAL.mut-crucial/mutations.json`, run at 447dbb3: {cc} of 294 caught. Until T003 the list held the first 282."),
 ("- T003 and T005 (12 Dec): 12 defects on the gate call", "- T003 and T005 (12 Dec; run at 447dbb3, after the merge of tribe brought gp-fu's `scripts/hardened-git.mjs`): 12 defects on the gate call"),
])
edit("specs/P001-A.GP-tools/CARD.md", [
 ("round 4's hash-filtered and the checker's hash-no-dashdash edit the git hash-object call R63 removed, so they are retired), all caught, on the follow-ups' runner.",
  f"round 4's hash-filtered and the checker's hash-no-dashdash edit the git hash-object call R63 removed, so they are retired), all caught, on the follow-ups' runner; run again at P001-A.CRUCIAL T003's gate call (447dbb3): {gc} of 247 caught."),
])
