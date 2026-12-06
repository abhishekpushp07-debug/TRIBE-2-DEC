# Storage lifecycle: retention, legal holds, disposition (Tribe 16 P6, REQ-80..REQ-82)

## Retention per purpose (`purposes.py`; avatar values are interpreted)
| State / condition | Avatar rule | Field |
|---|---|---|
| `ready` | no time limit | — |
| `revoked` | disposed 30 days after `revoked_at` (abuse / safety review grace) | `revoked_retention_days=30` |
| owner covered by a restriction or erasure watermark (asset pinned at or before it) | disposed 7 days after the watermark | `restricted_retention_days=7` |
| `abandoned` | handled by the P3 reconcile pass | — |

## Disposition: the one deliberate irreversible path (`disposition.py`)
1. CAS mark `disposition: pending` (state `ready`/`revoked`, not held).
2. Re-check holds; a hold placed in between undoes the mark (nothing irreversible done yet).
3. Crypto-shred: `$unset pinned.wrapped_key, pinned.nonce`.
4. Tombstone: `state: disposed`, `disposed_reason` (`retention_revoked` | `retention_restricted`), `disposed_at`.
5. Case `storage_reconcile` `disposed:<asset>`: residue bytes counted once (`$setOnInsert`), closed only after a
   fresh read shows no key material and decryption fails (same proof as P3).
Every step is idempotent, so a crash between shred and tombstone resumes from the pending mark with nothing lost
or double counted. Reads of a disposed asset are the canonical 404. A test holds the `$unset` of
`pinned.wrapped_key` to `disposition.py` and `reconcile.py` only.

## Legal holds (`storage_holds`)
- Scope `asset`, `owner` or `purpose`; operator, reason, optional `until`; audited in `storage_audit`; `@` refused.
- A hold always wins: never disposed (disposition, erasure, crypto-shred: `holds_for`, every kind).
- **Kinds (T20 P1-R1, D-87):** `legal` (the default; a hold with no `kind`) is also never read
  (`reads.readable` via `held`). `retain` (`disposition.retain(d, asset_id, operator, reason, until, hold_id)`,
  idempotent on `hold_id`) blocks only disposition and crypto-shred; reads follow normal policy. Safety's
  `case_evidence` holds (`hold_ev_<decision>`) are `retain`. Fail safe: a kind this build does not know reads as
  `legal`, and builds before T20 ignore `kind`, so they treat a `retain` hold as legal (tested against T19-C1).
  The ops command line places `legal` holds only.
- Due but held: open case `storage_cases` `hold_blocks_disposal:<asset>` (ids and counts only). Cleared as
  `hold_released` or `hold_expired` when the disposal later goes ahead.

## Runner
Inside the P3 `storage_sweeper` pass and lease (no new kind). An idle pass only reads.

## Ops
```
ops storage hold --scope asset|owner|purpose --target ID --operator NAME --reason CODE [--until ISO]
ops storage release --id HOLD --operator NAME --reason CODE
ops storage assets [--state STATE]   ops storage holds   ops storage cases
```
Output: ids, states, times, counts and reason codes only; never bytes, paths or user data.

## Rollback
The P5 build (`015138e`) reads only `state == ready`, so a disposed asset stays a 404 and it has no key to decrypt
with; it has no disposition code, so it cannot dispose a held asset. Proven by
`test_rollback_to_the_p5_build_neither_reads_a_disposed_asset_nor_disposes_a_held_one`. Residual: the P5 build
does not know `storage_holds`, so during a rollback a held but still `ready` asset stays readable by its owner.
