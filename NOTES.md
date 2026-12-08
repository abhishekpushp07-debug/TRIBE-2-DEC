# Builder notes (short; CLAUDE.md section 7)

- **Repository and branch:** `/home/user/tribe-2-dec`, branch `tribe` (D-154). Push with `git -c push.negotiate=true push origin tribe`.
- **Node:** the engine needs Node 24: `PATH=/opt/node24/bin:$PATH`. The container's default is Node 22 (D-157).
- **Maven Central rate-limits this container** (HTTP 429): Gradle uses Google's mirror first, with checksum verification (D-158).
- **GitHub:** release downloads and the API root answer from this container (measured, D-159); tools published only as release assets are downloaded by URL and checked against their checksum.
- **No emulator here** (no `/dev/kvm`); emulator jobs run in GitHub Actions and are labelled `emulator` (D-157).
- **Maps of everything read:** `plan/maps/` (guide, books, first-build audit, legacy). Read a map entry first, then the exact pages.
- **Books by page:** `pdftotext -f N -l M <pdf> -`. Set G units are 5 pages, the same pages in both G books. Set C features are 8 pages, the same pages in both C books.
- **Inherited harness baseline (8 Dec):** 45 tests, 39 pass, 6 fail (Emergent and React Native checks). Command: `PATH=/opt/node24/bin:$PATH node --test scripts/test/*.test.mjs`.
- **Platform facts:** `node scripts/p001/platform-facts.mjs --md` (add `--no-network` to skip probes).
- **Android SDK:** a fresh machine runs `bash scripts/p001/android-sdk.sh` first (installs into `~/android-sdk`, about 11 s); `scripts/test/p001-android-sdk.test.mjs` expects it installed (D-161).
- **Evidence hygiene (public repository):** before a commit, delete lines that start with `Picked up ` from saved logs. The JVM prints them; they show this machine's JVM option settings, never a result. Nothing else in a log is edited. Then scan the staged files for keys, tokens, emails and phone numbers.
- **Progress (owner's rule):** `python3 scripts/progress.py status` prints the percent. A pocket's flow: `record <id> -- "<test command>"` saves `evidence/<id>/tests.txt`; commit; `mark <id> done` (refused unless checks 1 to 3 pass); every 3 hours of work and at session end: `update --now "..." --blocked "..." --next "..."`, then paste its 6 lines unchanged.
