# Tribe 6 P2 · Candidate manifest and serving revision (CS-200, CS-204, REQ-6/REQ-7) [observed 2026-12-03 UTC]

- **Candidate command:** `python -m modules.platform_release.candidate --id ID` writes `docs/evidence/release/<ID>/manifest.json`. See decision 0008 §3.
  - It refuses an existing ID, because manifests are immutable.
  - It refuses tracked changes outside `docs/evidence/`.
- **`GET /api/v1/release`:** is in the schema and declared in `added_routes.py`. It returns only `commit`, `manifest_id` and `build_time`, with `Cache-Control: no-store`.
- **Commit source:** read from `.git/HEAD`, then the loose ref, then `packed-refs`, with worktree support and a 5 s cache. Nothing is shelled out.
- **Unit tests:** `modules/platform_release/tests/test_candidate.py`, 5 tests:
  - exactly 3 fields, and no paths, hosts or env values;
  - the env override, and `unknown`;
  - loose and packed refs;
  - every manifest field;
  - immutability, and the dirty-tree refusal.
- **Preview:** right after the code change, before the P2 commit, the endpoint served `{"commit":"675da59","manifest_id":null,…}`, and that equalled HEAD. The first candidate, `T6-C1`, is created at the P2 commit and committed with P3, as evidence.
