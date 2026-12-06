# Tribe 6 · Release engineering pipeline: summary

Labels: **observed** = this phase's runs, 2026-12-03 (UTC), preview pod. **Reported** = root's rulings.

| Pocket | Commit(s) | Evidence |
|---|---|---|
| P0 carry-over | `d4c80db` | `p0-carry-over.md`, `p0-flake10.txt` |
| P1 freeze and release check | `675da59` | `p1-freeze.md`, `pockets/T6/freeze.md` |
| P2 candidate and `/api/v1/release` | `2db8ee7`, plus fix `f2b2b65` | `p2-candidate.md`, `../../release/T6-C1/manifest.json` |
| P3 compatibility | `7ccd3df` | `p3-compat.md`, `../../release/T6-C1/contract.json` |
| P4 canary | `fbb89a7` | `p4-canary.md`, `p4-canary-timing.json` |
| P5 rollback rehearsal | `bee8b65` tool; `0cfc6d7` dummy pocket, `ee68a72` its forward revert; `41df47b` evidence | `p5-rollback.md`, `p5-rehearsal.json` |
| P6 close-out | `cf00970`, evidence `fa8fd2e` | `p6-closeout.md`, `p6-drift-drill.json`, `../../release/T6-C2/` |
| Fixes from testing iteration 9 | `e4308f5`, plus this evidence commit | `p6-closeout.md` §After testing; final candidate `../../release/T6-C3/` |

## Quality requirements [observed]
- **Q-1 · Isolation:** `freeze check T6` against baseline `9c18c71` finds 0 files outside REQ-18.
  - `git diff --name-only 9c18c71..HEAD` lists only the REQ-18 paths.
  - The dummy pocket's files are net zero after the revert.
- **Q-2 · Canary halt:** 3 preview rehearsals took 25.3 s, 52.0 s and 51.0 s; worst **52.0 s**. Plan 60 s and Must 120 s are both met.
  - Each run left a `canary-halt` audit entry.
  - Campus B never got a 200.
- **Q-3 · Drift:** **3/3** planted cases detected (wrong commit, changed lockfile, undeclared route), and the control case was Released.
  - After the fixes, the drill on T6-C3 detected **4/4**: the fourth case is a changed hidden-route declarations file.
- **Q-4 · Flakiness:** two rounds of 10 parallel full-suite runs (`-n 2 --dist loadscope`), **0 random failures** in either:
  - P0 round: 205 passed every time;
  - final round: 233 passed every time.
  - after the iteration-9 fixes: a third round, 236 passed every time (`p6-flake10-after-fixes.txt`).
- **Harness:** read-only **0**, break-control **2** (`runs/`).
- **Mobile:** `tsc` 0; eslint 0 errors (2 warnings in the vendored signing library); node tests 26/26.

## Root's ruling applied (P0)
- **Safety class:** safety and reporting are risk class `safety`, and are never flag-guarded (AR DR SF40). `require_flag` refuses a safety key, and the flag tool refuses to switch the safety class off.

## Notes for root
- **Freeze path:** REQ-4's freeze path `docs/evidence/tribe/pockets/<ID>/` is outside REQ-18. This phase used `--out-root docs/evidence/tribe/phase-006/pockets`; the default path applies from Tribe 7 on.
- **Test feature reuse:** the canary and rollback test features reuse `platform.flag_probe`, because the registry could only change in P0.
- **Production commit:** if the deployed image has no `.git`, production reports commit `unknown`. Close-out then stays `Pending: drift: serving commit unknown` until the deploy sets `RELEASE_COMMIT`. See decision 0008.
- **Scale-to-zero:** the in-process canary job does not run while a deployment is scaled to zero. The token-protected scheduled trigger in D-26 is deferred.
- **Production close-out:** prepared in `../../release/T6-C3/production-closeout.md`, **not run**.
- **Rule 4 needs your confirmation:** close-out accepts a later commit that changes only documents (`docs/`, `memory/`), which goes beyond REQ-8's literal wording.
