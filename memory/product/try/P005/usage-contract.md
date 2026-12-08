# P005 usage contract: how every later pocket uses the test and evidence spine

## 1. At the start of a phase
- Set `phase` and `base` (the last accepted commit) in `/app/gate.config.json`. This is the first change of the phase, before any production file is touched.
- From then on, `make verify` runs `scripts/gate.mjs check`. It fails and names any production file that changed after `base` without an earlier red log, or that changed before its first red log.

## 2. For each pocket, in this order
1. Write the failing test. A brand-new module is loaded softly (`try { require(...) } catch { return {} }`), so the first red is an assertion such as "X is exported", not an import crash.
2. Record the red log before you touch any production file it covers:
   `node scripts/redlog.mjs record <PHASE-POCKET> --covers <file> [<file>…] -- <test command>`
   - The recorder refuses a run that passes.
   - It also refuses a run that crashed on an import, syntax or setup error.
   - It stores the time, HEAD, the uncommitted files and a hash of each covered file in `P0xx/evidence/redlogs/<pocket>.{json,log}`.
   - Put a child process's output into failure messages on one line (`JSON.stringify`), so the red log shows your assertion.
3. Make the change, then keep the green run's log in the evidence folder.
4. A later pocket may add another red log for a file that is already covered. The first red log of a file is the one that counts.

## 3. Shared helpers (all synthetic, from `@tribe/fixtures` unless noted)
| Need | Use |
|---|---|
| The standard people | `STANDARD.creator`, `.buyer`, `.buyer2` (same `device_id` as the buyer), `.expiredSession`, `.staffReviewer`. Emails are `@example.invalid`, phones are `+91 99999…`, money is integer paise in INR, times are IST wall-clock |
| Concurrency | `barrier(n)` releases n callers together. `assertOverlap(intervals)` fails the test if the recorded transactions never overlapped. Record transaction ids next to the intervals |
| Response lost after the server acted | `faultProxy(apiUrl, { kind: "drop-after-act" })` |
| Slow network | `faultProxy(apiUrl, { kind: "slow", delayMs })` |
| Provider timeout | `hangingServer()`. The worker gives up after `OUTBOX_REMOTE_TIMEOUT_MS` |
| Worker killed mid-job | `providerDouble({ delayMs })` plus `SIGKILL` on the worker process; then assert one remote and one consumer effect |
| Expired or revoked access | `useAfterExpiry(byClock(kind, clock, expiresAt) \| byRevoke(kind, fn) \| sessionViaEpoch(apiUrl, actor), attempt)`. Kinds: session, grant, consent, staff_access |
| Late responses in the app (`@tribe/validators`, Metro-safe) | `createLatestGate()` is for screens. `startAccount`, `ticketFor`, `reduceResponse` and `persistResponse` are for the second account on one device |

## 4. Test doubles
- Doubles exist only for paid providers.
- Each double carries `TEST-DOUBLE(provider=<name>, paid=yes)` on its line or up to two lines above.
- `node scripts/doubles.mjs` lists them and fails on an unmarked double or an unpaid one. The clock is a port, not a double.

## 5. Evidence for a feature
- Evidence pack: `node scripts/evidence-pack.mjs <ID> --base <ref> --red <log> --green <log> --device "<text or file>" [--scope f] [--restore f]`. It writes `evidence/<ID>/{scope.md, contract.diff, red.log, green.log, restore.md, device.md}`. It refuses if the red log has no failing assertion, or if the green log has a fail, skip or todo.
- Contract diff: `node scripts/contract-diff.mjs ref:<base> packages/contracts/openapi.json`.
- Migration rehearsal: `node db/rehearse.mjs > r.json && node scripts/rehearsal-report.mjs r.json` gives up, down and up, with the row count of every table.
- Founder check: `node scripts/founder-check.mjs <A01…>` gives six steps, two phones and pass boxes, generated from the Product page in `digest/features/`.
- Screens: `node scripts/ui-runner.mjs --url <expo web url> --feature <ID> --state <kebab-state> --expect "<visible text>" --out <dir>`.
  - It uses Chromium with an Android phone profile at 390×844, with touch.
  - It always saves `<dir>/<ID>/screens/<state>.png`.
  - It exits 1 if the text is missing.
- Tester briefing: copy `tools/TESTER-BRIEFING.md`. Use at most 8 criteria per run, plus seed facts and deviations. `make verify` checks briefings named `P0xx/briefing-*.md`.

## 6. Reports
- Every number with a unit in a report from P005 on carries `[measured]`, `[inferred]` or `[guessed]`.
- Every throughput number names the CPU quota (`node scripts/cpu-quota.mjs`; `p004-meters.mjs` stamps it on each line).
- The redaction scanner runs over `.run`, the P005-onward green logs and the reports.

## 7. Stop rule
- `node scripts/strikes.mjs fail <pocket> "<failing point>"` records a strike.
- The third strike on the same point appends a `VISIT-LIST.md` item and marks the pocket blocked: `strikes.mjs status <pocket>` exits 1. Then move on to independent pockets.

## 8. Never
- Skipping, todo-ing, focusing or quarantining a test. `make verify` fails on any of these.
- Ignoring a warning in the test output. It counts as a failure.
