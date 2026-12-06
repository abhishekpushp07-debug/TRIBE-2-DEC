# T19-C1 — D-83 environment check against the T18-C1 cut (read only), drop of leftover test databases

Labels: **measured**, **inferred**, **guessed**. Snapshot 2026-12-06T02:49:54Z (measured).

## Then vs now

| item | T18-C1 cut (recorded) | now (measured) |
|---|---|---|
| WiredTiger cache used / dirty / max | not recorded | 128.0 / 0.0 / 3584.0 MB |
| databases (count, size on disk) | not recorded at T18-C1; 36 at T15-R2 (`docs/ops/preview-environment.md`) | 41, 68.1 MB |
| preview app `events_*` | not recorded | events_control: 9 docs, 0.0 MB data, 0.0 MB on disk; events_dlq: 1041 docs, 0.4 MB data, 0.2 MB on disk; events_leases: 5 docs, 0.0 MB data, 0.0 MB on disk; events_outbox: 30728 docs, 5.9 MB data, 1.7 MB on disk; events_receipts: 37054 docs, 15.7 MB data, 2.7 MB on disk |
| mongod connections (current / total created) | not recorded | 24 / 188629 |
| mongod open files (soft / hard limit) | not recorded (limit 64000 since T15-R2) | 836 (64000/1048576) |
| free disk on /data/db | not recorded | 5889M of 9980M (41% used) |
| /proc/stat over 5 s | not recorded | user 9.6%, system 1.3%, iowait 0.1%, steal 0.0% |
| host load (1/5/15 min, 16 CPUs) | per-CPU load before passes 1–3: 0.02, 0.096, 0.133 (T18-C1 manifest) | 1.22 / 1.82 / 2.31 |
| mongod uptime | — | 44891 s |

`vmstat 1 5` (measured):
```
procs -----------memory---------- ---swap-- -----io---- -system-- ------cpu-----
 r  b   swpd   free   buff  cache   si   so    bi    bo   in   cs us sy id wa st
 2  0      0 14756664 2100036 36057860    0    0    27   438 1873 2847  5  2 93  1  0
 3  0      0 14756664 2100036 36057860    0    0     0   556 13534 14853  9  1 90  0  0
 2  0      0 14756664 2100036 36057860    0    0     0   776 16887 20420  9  1 90  0  0
 2  0      0 14756664 2100036 36057860    0    0     0   668 13328 15446  8  1 91  0  0
 2  0      0 14756664 2100036 36057860    0    0     0  1484 43592 67137 12  4 83  0  0
```

- The cache is not bloated (3.6% of max) and holds no dirty bytes, so the documented mongod restart was **not**  done (measured). No iowait or steal to speak of (measured).

## Leftover test databases — measured
- Dropped: 30 databases matching `tribe_harness_*` (the suite's prefix, `tests/worker_db.py`, `tests/harness/checks.py`, e1 `tribe_harness_tscheck_*`), 21.2 MB, 166 documents in all:

| database | size MB | collections | documents |
|---|---|---|---|
| `tribe_harness_identity_236ae379` | 0.62 | 10 | 14 |
| `tribe_harness_identity_7fdae6c6` | 0.08 | 2 | 0 |
| `tribe_harness_identity_96c97319` | 0.21 | 6 | 0 |
| `tribe_harness_identity_98f93bb3` | 0.62 | 10 | 14 |
| `tribe_harness_identity_a2e9817a` | 0.62 | 10 | 13 |
| `tribe_harness_identity_gw0` | 0.34 | 10 | 0 |
| `tribe_harness_identity_gw1` | 0.34 | 10 | 0 |
| `tribe_harness_identity_main` | 0.64 | 10 | 0 |
| `tribe_harness_integ_3bf80e07` | 0.12 | 3 | 0 |
| `tribe_harness_integ_3e3cf35d` | 0.08 | 2 | 0 |
| `tribe_harness_integ_66839cf2` | 0.04 | 1 | 0 |
| `tribe_harness_integ_dcc324f4` | 0.04 | 1 | 0 |
| `tribe_harness_tscheck_09c8a8c5` | 0.25 | 5 | 11 |
| `tribe_harness_tscheck_1b4813e9` | 0.21 | 6 | 83 |
| `tribe_harness_tscheck_38288afe` | 2.05 | 10 | 0 |
| `tribe_harness_tscheck_38b8c9c3` | 0.04 | 1 | 4 |
| `tribe_harness_tscheck_6abadea5` | 0.04 | 1 | 3 |
| `tribe_harness_tscheck_7e9a56b0` | 0.04 | 1 | 2 |
| `tribe_harness_tscheck_a6df5922` | 0.04 | 1 | 3 |
| `tribe_harness_tscheck_aa0d7fcf` | 0.04 | 1 | 3 |
| `tribe_harness_tscheck_cb2bfc1e` | 0.29 | 6 | 16 |
| `tribe_harness_w_gw0` | 2.96 | 61 | 0 |
| `tribe_harness_w_gw1` | 3.7 | 61 | 0 |
| `tribe_harness_w_gw2` | 1.84 | 33 | 0 |
| `tribe_harness_w_gw3` | 0.51 | 18 | 0 |
| `tribe_harness_w_gw4` | 0.25 | 12 | 0 |
| `tribe_harness_w_gw5` | 0.17 | 8 | 0 |
| `tribe_harness_w_gw6` | 0.46 | 17 | 0 |
| `tribe_harness_w_gw7` | 0.27 | 10 | 0 |
| `tribe_harness_w_main` | 4.32 | 61 | 0 |

- Kept: `admin`, `config`, `local`, the preview app database (`DB_NAME`), `tribe_probe_tester_w_gw0`, `tribe_probe_tester_w_gw1`, `tribe_probe_tester_w_gw4`, `tribe_probe_tester_w_main`, `tribe_probe_unittest_w_gw0`, `tribe_probe_unittest_w_gw1`, `tribe_probe_unittest_w_main`. `tribe_probe_*` belongs to the backend's probe module (`modules/platform_probe/common.py`), not to conftest or the e1 helpers, so it was left.
- Preview app database (`DB_NAME`): 56 collections, 219929 documents before and after; per-collection counts equal: True.

## The projection test's fake (D-83 item 1) — measured
- Positive control, the same worker string for 12 s on a scratch database: the old `async def on()` logged `events relay paused: TypeError` 3 times; `async def on(*_)` 0 times.
- In the diagnostic run below, the projection test's worker logged it 0 times (8 per run in the D-82 arm B).

## Diagnostic run, T19 as shipped (with the fake fix), calm conditions — measured
- `t14`: load before 0.088, p95 **5.75 s** (per surge [4.54, 4.49, 6.02]), 63.7 s
- `t15`: load before 0.092, p95 **6.531 s**, 42.2 s

Both at or over 5 s, so per D-83 no candidate was cut, the housekeeping was not committed and the suite was not run.
Why the margin moved is not established; nothing in this snapshot stands out (inferred).
