# Work paused by the owner's order of the night of 9 Dec 2026 ("only the guide")

The owner asked for God's Plan (`GODS-PLAN.md`, D-204) and for nothing else until it was done. Three P001 pockets were
mid-fix on local branches. This folder keeps that work, so nothing is built twice. It is NOT reviewed and NOT merged:
finish each one under God's Plan ("When work resumes", step 3). Scratch paths are written `<scratch>`.

| Files | What it is | State when paused |
|---|---|---|
| `A-v4e-committed.patch`, `A-v4e-wip.patch` | P001-A.A version 4e (branch `rework-A4b`, 30 commits) | fix round after the 4d re-review; 2 files uncommitted |
| `PROG-v4c-committed.patch`, `PROG-v4c-wip.patch` | P001-A.PROG version 4c (branch `rework-PROG4b`, 18 commits) | fix round with the class-sweep rulings; 1 file uncommitted |
| `I-v3f-committed.patch`, `I-v3f-wip.patch` | P001-A.I version 3f (branch `rework-I3b`, 38 commits) | fix round after the 3e re-review; 8 files uncommitted |

Each `-committed.patch` is the branch's whole diff from commit 78acc99, which is on `tribe`. Each `-wip.patch` is the
builder's uncommitted work on top of it; the builder was stopped mid-task, so check it before trusting it.

To rebuild one branch (checked on 10 Dec: each committed patch reproduces its branch tip exactly):

```
git checkout -b rework-A4b 78acc99
git apply --index evidence/paused-2026-12-10/A-v4e-committed.patch && git commit -m "P001-A.A version 4e, restored"
git apply evidence/paused-2026-12-10/A-v4e-wip.patch
```

Then merge the newer `tribe` into the branch before going on.
