# Queue (D-233): five lanes, one unit each; the head dispatches, rules and merges

| Lane | Unit | Stage | Status | Started | Cost | Note |
|---|---|---|---|---|---|---|
| 1 | P001 close | S4 T006-T013, LINT 1b T013-T018, then Y and Z | running | 14 Dec | - | LINT 1c moves to a W8 row |
| 2 | P002 | A.E (health module), then the rest as one unit | running | 14 Dec | - | merges after P001-A closes |
| 3 | P003 | unit spec, then S1 | running | 14 Dec | - | database: migrations, row security |
| 4 | P006-1 | unit spec, then build | running | 14 Dec | - | Android design tokens and shell |
| 5 | P007 A02 | golden unit spec and `scripts/unit-new.mjs` | running | 14 Dec | - | builds after P002 and P003 S1 |

Next in line: P006-2, P004, P005, then W1 units in the ledger's order.
