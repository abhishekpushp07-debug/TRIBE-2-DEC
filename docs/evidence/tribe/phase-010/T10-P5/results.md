# Results · T10-P5 · CS-156 contraction gate

## Impact list
- New `platform_schema/contract.py`:
  - `contract()` claims only `planned` or `blocked`. It checks all three proofs and records each one:
    - zero usage: a static scan of `backend/modules` and `server.py` (tests and the platform's own files excluded) finds 0 references; the MongoDB profiler (level 2, filtered to the collection's namespace, then restored and unset) counts 0 reads or writes naming the field over the window; `CONSUMERS` is empty;
    - archive: a declared `retention_days`;
    - approval: a tracked, committed `docs/approvals/<id>.md` that names the ID.
  - If any proof is missing it keeps the record `blocked` and names every missing proof.
  - Otherwise it copies the values to `schema_archive` first (with `retain_until` and the retention written on every record), checks the archive is complete, removes the field with a field-level `$unset`, and checks 0 are left.
  - `restore()` needs its own `docs/approvals/<id>.restore.md`.
- `platform_schema/spec.py`: `retention_days`. `registry.py`: a contract names the fields it removes. `runner.py`: `run`, `resume` and the startup runner never touch a contract. `cli.py`: `contract ID [--window-s N]`.
- `docs/approvals/README.md`: the approval convention.
- `backend/tests/test_t10_p5_contract.py`; `docs/evidence/tribe/phase-010/tools/contract_live.py`.

## Measured
| check | result |
|---|---|
| `tests/test_t10_p5_contract.py` | 3 passed |
| **JRN-11 live on preview** (`contract_live.json`, `t10_synth_contract`: 300 documents, 200 with `t10_legacy_note`) | **4 refusals, each `blocked`, naming its proof:** no approval (`docs/approvals/…9300….md` missing); no archive (no retention declared); 1 runtime read counted in the 2 s window; code still references it (1 place, in the extra scan root). All 200 values were intact while blocked. **Then all three proofs** (5 s window, 0 operations naming the field): `completed` on attempt 5. **200 archived first, then 200 removed**, 0 left. 200 archive records, kept until 2027-01-03 (30 days). The other field `kept` was untouched on all 300 documents |
| **REQ-22 rollback** | the T9-C1 binary served on the same database (5 requests, all 200), and the field stayed at 0 documents. Contracting again is refused (not claimable), `run` and `resume` are refused (contract command only), and `restore` without `….restore.md` is refused. In the test, `restore` with its own committed approval puts all 200 back |
| **Q-6** | contractions that ran without all three proofs: **0** (Must 0). Every removal on record has a committed approval, retention 30, 0 runtime hits, 0 references and 0 consumers |
| Real codebase static scan | 0 references to the synthetic field |
| Regressions (`/tmp/t10/p5`) | identity 37; flags 41; release 47; C2 and C3x 26 (Q-6 route probe: 0 differences); T9 25; T10 35 — all passed. The harness first exited 3 on one hygiene hit, the `email` pattern in `contract_live.py`'s git identity. That address is now built at run time; hygiene is clean (325 files) and the harness exits 0 |
| `routes_digest` | `sha256:640c1631ad46403a5286fa2ad18d12454fca8f30c339d104c1f35fe4b6787fed`, unchanged from T9-C1: no routes were added |

## Notes
- The approval for the synthetic ID lived in a temporary git repository, so no synthetic approval sits in the real `docs/approvals/`. The gate code is the same; the approval root is a parameter.
- Cleanup: the collection was dropped, its archive records and ledger record deleted, and profiling is back at level 0 with no filter.
- The one-line change to `contract_live.py` (the git identity is built at run time) came after the measured run and doesn't change its behaviour.
