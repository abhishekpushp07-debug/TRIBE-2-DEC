# Tribe 15 P2 · CS-218 results (safe operator report export)

Base: T15 P1 `c3fbfda`. Freeze: `freeze.md`.

## What was built
- **Command:** `ops export <report> --operator --reason [--out FILE] [--max-rows N]`.
  - It is command line only, with no route. `exports.run()` refuses to run inside an event loop, so an export never
    runs inside a request.
  - `@` is refused in the operator and the reason, and a blank value is refused too. An unknown report is refused.
  - An `--out` outside the export directory is refused, including `docs/` and `../` escapes.
- **Reports** read existing data:
  - `dlq_summary`: entry, consumer, event, entity, type, reason code, attempts, state, time.
  - `receipt_outcomes`: receipt, consumer, event, entity, type, status, reason code, attempt, time.
  - Each declares `allowed classes = ["ids_only"]`. A row's class is its event type's `data_class` in the P1
    registry, and a row with an unregistered type is never exported (`excluded.class`).
- **Restrictions:**
  - Each row's entity is checked against `events_restrictions` as the row is written, and a restricted entity is
    excluded whole.
  - A restriction set mid-export excludes that entity's remaining rows. The counts go in `excluded.restricted`.
- **CSV:**
  - RFC 4180, with `csv.QUOTE_MINIMAL`, CRLF line ends and UTF-8.
  - **No BOM, by decision.** Every allowed column is ASCII IDs and codes, and a file without a BOM keeps its sha256
    stable and is plain UTF-8 for every tool. The manifest records `bom: false`.
- **Neutralising:** a cell gets a leading `'` if it starts with `=`, `+`, `-`, `@`, a tab or a CR.
  - The same applies after leading whitespace or zero-width characters (NBSP, ideographic space, ZWSP, ZWNJ, ZWJ,
    WJ, BOM, LS, PS, LF).
  - It also applies after NFKC folding, which covers the fullwidth `＝＋－＠` and the small `﹦﹢﹣﹫`. U+2212 MINUS
    SIGN is listed explicitly, because it does not fold to `-`.
- **Manifest:** one document per export in `contracts_export_manifests`. The collection's index is added by the
  migration `platform_contracts.0001_index_export_manifests`, through `platform_schema`.
  - It records report, rows, classes, allowed classes, columns, sha256, bytes, file name, operator, reason,
    excluded (restricted and class), `truncated`, row cap, `bom`, and start, finish and duration.
  - It holds **no row contents**. The test checks that no exported ID appears in the manifest.
- **Bounded:**
  - A row cap of 50,000, which `--max-rows` can lower; a capped export is marked `truncated`.
  - Streaming writes, with a 500-row cursor and each row hashed as it is written.
  - A budget of at most 5,000 rows per second.
- **Files:** written only under `backend/exports/`, which is gitignored, or under `OPS_EXPORT_DIR`. The tests use a
  per-test temporary directory.

## Measurements
| Check | Result | Target |
|---|---|---|
| **Q-3**: 50 hostile values | 42 risky values all got a leading `'`; the other 8 safe values were kept literal. The 50 include formulas, DDE, a lone `=` `+` `-` `@`, tab and CR leads, fullwidth and small-form lookalikes, U+2212, leading whitespace and zero-width characters, embedded `\n` / `\r\n`, quotes and commas. **Formula-like cells: 0. Round-trip mismatches: 0.** | 0 ✅ |
| **Q-4**: 1,000 rows over 100 entities; 45 restricted before and 5 restricted mid-export (at row 200) | 500 exported. `excluded.restricted` 500. **Restricted rows exported: 0.** | 0 ✅ |
| JRN-34 | 20 rows, all `ids_only`. 1 unregistered-type row excluded. The file's sha256 and bytes match the manifest. The manifest keys are exactly the list above, with no row contents. The refusals hold, and there are 0 CSV files under `docs/`. | ✅ |
| Privacy of the files (both reports) | No email, 6-digit code, IP or token, and no account address fragment. | ✅ |
| Cap | `--max-rows 40` gives 40 rows, `truncated: true`. | ✅ |
| Budget against sign-in: a 20,000-row export as a separate process, overlapping every call | Export 4.0 s, about 4,999 rows/s. Sign-in p95 went from 2.34 to 2.72 ms, **+0.37 ms**. | +20 ms ✅ |
| **Q-9** re-check | 200 events: p50 1.09 s, **p95 1.32 s**, 0 contract violations. | 5 s ✅ |

## Deviations
1. **A restricted entity is excluded whole**, not only for rows at or before its watermark. An export is a
   disclosure, so any restriction keeps the entity out.
2. **`tests/test_t10_p1_schema.py`'s migration-prefix allowlist now includes `platform_contracts.`** That is the new
   module's migration. The test's own checks are unchanged.
3. **A smoke export on preview.** One run of `ops export dlq_summary` (415 rows) wrote its file to a temporary
   directory outside the repository (`OPS_EXPORT_DIR`). It also wrote one manifest on preview.

## Freeze (final tree)
See `full_suite.md`.
