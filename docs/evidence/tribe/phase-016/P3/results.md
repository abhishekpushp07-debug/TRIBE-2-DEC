# Tribe 16 P3 (CS-177): reconcile incomplete uploads: results

Requirements REQ-73 to REQ-75; journeys JRN-58 and JRN-59; Q-5, Q-9. Measurements: `measure.json`. Preview:
`preview_apply.json`, `preview_status.json`. What changed: `freeze.md`. No new route; no real storage writes (fake
store and injected delays only).

## How it decides
- **Abandon (REQ-73):** an asset is abandoned only when it is `reserved`, past its grant deadline, and its claim is
  missing or `claim.until` is past. One compare-and-set moves it to `abandoned` with `reconcile: pending`.
- **In-flight safety (REQ-74):**
  - A send claims the asset (`claim: {id, until: now + 120 s}`) before its first put. The grant window alone never
    protects a send; the claim does.
  - The pin compare-and-set needs `reserved`, rev 0, the same claim id and a live `claim.until`.
  - Abandon and pin exclude each other by state, and their conditions on `claim.until` are opposite. So a stalled
    upload is decided by whichever lands first, and a put that "succeeds" later finds `abandoned`: `409
    upload_closed`, never revived.
  - An attempt is recorded only while `reserved`, so no try starts after abandonment.
- **Orphans:** a `ready` asset whose attempts include paths other than the pinned one (earlier failed or timed-out
  tries) is marked `orphans: pending`, its residue counted, then closed. The pinned object stays readable.
- **Shred and residue:** data keys live only in memory until the pin (P1), so the only key ever in Mongo is the pinned
  one. Abandoned assets have none, and attempts never carry one. `settle` still `$unset`s any `pinned.wrapped_key`/
  `nonce`. Every recorded attempt path that is not the live pinned object is counted as provider residue: ciphertext
  with no key, counts and bytes only. The case never holds a path.
- **Cases (REQ-75):** `storage_reconcile` `{_id: "<kind>:<asset>", state: pending | closed, residue_objects,
  residue_bytes, checks}`. A case is closed only after a fresh Mongo read confirms `no_key_material` and
  `decrypt_fails`, a decrypt attempted with whatever key material is left. A pass that crashed after the abandon
  leaves it `pending`, and the next pass finishes it (tested).
- **Sweeper:** started at app startup. It runs when `platform.storage_uploads` is on and `storage_sweeper` is not
  paused (`events ops pause --kind storage_sweeper` works). It checks for work with reads only, and takes the T13/T14
  lease (kind `storage_sweeper`, 1 slot, 30 s) only when there is some. Every 60 s.

## Ops (no user data, audited)
- `python -m modules.platform_storage.ops status`: assets by state, cases by state, residue objects and bytes, the
  oldest unreconciled reservation's seconds past its deadline, and `alarm.reconcile_overdue` (more than 1 h past).
- `reconcile --dry-run` is the plan, from reads only (tested: nothing written).
- `reconcile --apply --operator --reason` runs one pass under the sweeper lease, is audited as
  `storage_audit` `ops_reconcile`, and refuses `@`.
- `events ops status` alarms gain `storage_reconcile_oldest_s` and `storage_reconcile_overdue` (T14 style).

## Measured
| Item | Result | Must | Meter |
|---|---|---|---|
| Q-9 in-flight safety | 100 races, fake store with injected put delays. 50 uploads mid-put with live claims while their grant deadlines were forced past and a pass ran: **0 abandoned, 0 shredded**, all 50 pinned (200). 50 uploads whose put outlived a 0.3 s claim: the pass abandoned all 50, the late puts landed, every pin was refused (409 `upload_closed`): **0 revived**, all 50 cases closed | 0 | 100 |
| Q-5 shredded set | 100 abandoned reservations: **0 decryptable** (no key material; decrypt attempts fail), **0 served** (every read grant 404) | 0 | 100 |
| JRN-58 | an unsent reservation and a send whose 3 tries all failed, both past the deadline: 2 abandoned, 2 cases closed, residue 3 objects / 9264 bytes. A reservation inside its window: untouched. The following idle pass: **no write at all** (storage collections and leases byte-identical) | n/a | |

## Journeys
- **JRN-58:** the abandoned upload is reconciled, as above. Orphans: a send that pinned on its 3rd try leaves 2
  orphan attempts. They were reconciled (case closed, 2 residue objects), the pinned object still decrypts, and the
  orphan ciphertexts do not decrypt with the pinned key.
- **JRN-59:** an upload in progress past its deadline is never touched while its claim is live, and a stalled one
  is decided deterministically (Q-9).
- Flag off, or `storage_sweeper` paused: the sweeper does nothing.

## Preview
- The one live-check reservation left by P1 (`reserved` since 22:07, deadline 22:17) was abandoned by the preview
  sweeper once it started. Its case is `closed` (`no_key_material`, `decrypt_fails`), with residue 0 objects (that
  send was refused before any put).
- An audited `reconcile --apply` (operator `E1`) afterwards found nothing left to do. `status`: assets
  `{"abandoned": 1}`, cases `{"closed": 1}`, residue 0, alarm off.

## Gates and hygiene
- `python -m modules.platform_api.contract check`: `"findings": []`. `python -m modules.platform_contracts.gate`:
  `"findings": []`. Direct access: `[]`.
- `routes_digest` is unchanged from P2:
  `sha256:89f56c9ca8e2ba92e0cfcaec170c14e5a421ca7e8839db7cf33123e14b560ac4`. No route was added.
- Harness `--profile read-only`: exit 0 (`docs/evidence/tribe/runs/run_20261204t230006z_8d742a.json`).
- Hygiene: `clean: files_scanned=468 binary_skipped=200 hits=0`.
- `ops status`: `paused` all false, including `storage_sweeper`; `scopes` `{}`.
