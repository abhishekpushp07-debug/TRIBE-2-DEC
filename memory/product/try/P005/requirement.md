# P005 Requirement: Test and evidence spine

- **Phase version:** try-P005
- **Overall goal:** build the machinery every feature phase must use to prove its promises:
  - real-PostgreSQL test layers;
  - a provable concurrency barrier;
  - fault injection;
  - the standard fixtures;
  - the second-account device harness;
  - an Android UI runner;
  - the evidence pack generator;
  - a **machine-enforced tests-first gate (D-145)**;
  - report hygiene (labels, redaction, secrets, no skipped tests).
- Plus two carried items:
  - an audited sweep of expired idempotency keys (D-146, V-32);
  - recording the CPU truth: the cgroup quota is 4 CPUs (`cpu.max 400000 100000`), while 16 are visible; measured by E3 (V-35).
- **Sources:** ED03 Engineering p023–026 and p041–042 (tests, fixtures); V3 Engineering p985–986 (testing guide) and p997 (session rules).
- **Context:** pockets `../phases/P005.md`; rules `../README.md`; reports `../P002..P004/`.

## Functional requirements
- REQ-1401 [always] The system shall provide one command per test layer (api-unit, api-integration on real PostgreSQL, worker, mobile-unit) plus `make verify` running all of them.
- REQ-1402 [always] The system shall provide the standard synthetic fixture set: one creator, one buyer, a second buyer on the same device, one expired session, and one staff reviewer.
- REQ-1403 [unwanted] If a concurrency test's recorded transactions never overlapped, then the system shall fail that test (the barrier proves the overlap).
- REQ-1404 [always] The system shall offer fault injection for: the response dropped after the server acted, the worker killed mid-job, a provider timeout, and a slow network.
- REQ-1405 [always] The system shall offer helpers that use an expired or revoked session, grant, consent or staff access after expiry.
- REQ-1406 [event] When a mutation is queued as account A, the client switches to account B, and the late response is released, the system shall reject the response in both the reducer and the persisted cache (RN logic harness).
- REQ-1407 [event] When the Android UI runner executes its proof screen, the system shall capture a named screenshot. The runner choice is recorded with evidence.
- REQ-1408 [event] When a feature's evidence is generated, the system shall write `evidence/<id>/{scope.md, contract.diff, red.log, green.log, restore.md, device.md}`.
- REQ-1409 [unwanted] If a production source file covered by a pocket was committed or modified before that pocket's red log was recorded, then the system shall make `make verify` fail and name the file (the tests-first gate, D-145).
- REQ-1410 [unwanted] If a red log shows an import, syntax or setup error instead of the intended assertion failing, then the system shall reject it.
- REQ-1411 [unwanted] If any test is skipped, marked only, or quarantined, then the system shall fail `make verify`.
- REQ-1412 [unwanted] If an unlabelled numeric claim appears in a report, then the system shall flag it (measured, inferred or guessed lint).
- REQ-1413 [unwanted] If test output, evidence or reports contain an email, token, phone number or media URL, then the redaction scanner shall fail.
- REQ-1414 [unwanted] If the repository or evidence contains a secret, then the secrets scanner shall fail.
- REQ-1415 [event] When the same failing point is recorded 3 times, the system shall mark the pocket blocked and append it to `VISIT-LIST.md`.
- REQ-1416 [event] When a feature's OpenAPI changes, the system shall produce a contract diff file for its evidence.
- REQ-1417 [event] When a migration rehearsal runs, the system shall produce an up, down and up report with row counts.
- REQ-1418 [event] When a founder-check script is generated from a Product page, the system shall produce six steps, two phones and pass boxes.
- REQ-1419 [event] When the expired-key sweep runs, the system shall delete only expired idempotency records in batches, as an audited worker job, and never delete one inside its replay window (D-146).
- REQ-1420 [always] The system shall record the measured CPU quota in the performance reports and label throughput numbers with it (V-35).
- REQ-1421 [always] The system shall keep the P002–P004 behaviour unchanged.

## Quality requirements
```
Q-1401  Tag: Harness.PlantedFailures
        Scale: planted faults (overlap missing, import-error red log, skipped test, unlabelled number, planted secret, planted email, code-before-red) NOT caught
        Meter: planted-failure suite
        Must: 0   Plan: 0
Q-1402  Tag: Suite.Speed
        Scale: minutes for make verify on the 4-CPU quota
        Meter: 3 runs, median
        Must: <= 15 min   Plan: <= 6 min (estimate)
Q-1403  Tag: Device.LateResponse
        Scale: late responses accepted after account switch
        Meter: 200 randomized switch timings
        Must: 0   Plan: 0
```
