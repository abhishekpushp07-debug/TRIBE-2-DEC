# Who builds each open pocket of P001 to P004, and what it costs (12 Dec 2026)

This is a plan, not a decision.
- The ceremony levels are proposed for D-226. The head writes D-226 at the resume.
- Every retire candidate needs the head's ruling.
- Conflicts are flagged here. They are not decided here.

Scope: the 109 open rows of `plan/progress.csv`: P001 (19 of 35), P002 (30), P003 (30) and P004 (30). Costs are dollars at list prices, for each pocket's whole life: aim, build, review, fixes and fold. For a unit already in flight (P001-A.F, O, GP and S4), the range is only what is left; its spend so far is inside the meter.

## Ceremony levels (proposed, D-226)
- **L1, crucial**: the kinds of `plan/crucial-test.md` (money, sign-in, privacy, data, security, the gate).
  - Spec, then tests first with red logs.
  - A planted-defect list, run to 0 survivors.
  - Reviews as D-213 runs them (amended by D-226): one reviewer per lens on the build, then one new reviewer per lens on the fixed code, which is also the fix check; a third only on a new blocker or major.
  - Opus 5.5 builds.
- **L2, ordinary code**: spec and tasks in one aim step; tests first; a planted-defect list run by `scripts/mutate.mjs` (Rule 63).
  - Two independent Opus 5.5 reviewers on each slice (Rule 69). A fix check only after a blocker or major. At most 2 versions.
- **L3, doc, spike, retired note or mechanical edit**: one agent aims and builds.
  - One Opus 5.5 review. A fix check only after a blocker or major. At most 2 versions.

## How to read the tables
- Builder rules: tool scripts stay with Opus 5.5 (D-210). Documented reads stay with Opus 5.5 (D-224). Every crucial pocket is Opus 5.5 (Rule 32).
- K1 and K2 are the two Sonnet trial kinds (see the trial plan). Sonnet goes only where its kind passes (Rule 2). It goes back to Opus 5.5 at the first miss (Rule 34).
- Every review is by Opus 5.5. A trial job gets two Opus 5.5 reviewers (Rule 33).
- The first build in `apps/`, `db/` and `packages/` is reference only (D-179).
  - A first-build file comes back only through its pocket's red test, simplified.
  - So the first build lowers the cost of aim and test design. It does not remove the build.
  - P003 B, G and O and P004's code are rebuilt from their tests, never pasted back (C-063, pending in P002-A.A).
- Retire candidates cost only their note. The note is written by Opus 5.5 and reviewed in one batch.
- Each phase is built as one unit: its pockets are task lines, reviewed in slices, with one aim and one fold. This is where most of the saving comes from (assumption 4).
- The high end of each row is its cap, added by the head for D-226. A pocket that reaches its cap stops, and the head rules before more is spent. The target is the low end.

## P001: 19 open pockets

| Pocket | Title | Kind | Level | Builder | Trial and fallback | Reviewer | Cost | Reason |
|---|---|---|---|---|---|---|---|---|
| A.F | NestJS spike | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $8-18 | Left: the measuring run on a quiet machine, review, fold. |
| A.O | LiveKit feasibility | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $12-28 | Left: probe, Go build, runs R2 to R8 on a quiet machine. |
| A.P | Payment sandbox feasibility | documented read | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $12-25 | Razorpay and Play test modes; the double is designed, not built. |
| A.Q | Identity issuer feasibility | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $15-30 | Re-aimed to number and PIN; D-196 adds two 10-run measurements. |
| A.R | Supabase | documented read | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $10-22 | Re-aimed to the managed PostgreSQL host's facts and limits (D-195). |
| A.S | Android build path | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $15-35 | Throwaway Gradle spike; peak build memory moved here (D-221). |
| A.V | Wiring ADR | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $8-16 | Records how a phone reaches the API; no shim (D-190). |
| A.W | Delete the spike code | mechanical edit | L3 | Sonnet 5.5 (xhigh) | K2 job 1; Opus fallback | two Opus 5.5 | $4-9 | Deletes I's spike tree from the head's exact file list. |
| A.X | Decision register | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $6-14 | The head writes decisions (Rule 29): D-225's owner, ruling G1. |
| A.Y | STATUS and HANDOFF | mechanical edit | L3 | Sonnet 5.5 (xhigh) | K2 job 2; Opus fallback | two Opus 5.5 | $4-9 | Edits from exact text the head gives. |
| A.Z | Close | mechanical edit | L3 | Sonnet 5.5 (xhigh) | K2 job 3; Opus fallback | two Opus 5.5 | $4-9 | Close commit; the review checks every claimed number. |
| A.S4 | Move legacy folders | mechanical edit | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $14-30 | Lint and the gate read its paths (kinds 8, 11; ruled L1 by D-226). |
| A.LINT | Lint is the law | tool script | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $45-110 | Lint config is crucial (kind 11); D-200 plans three versions. |
| A.COST | Cost per unit | retire candidate | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $2-6 | `scripts/cost-report.py` (D-202) and `scripts/budget.py` (GP) meet it. |
| A.RIV | Rival metrics | documented read | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $10-20 | Named by D-198 (register :793-798): OnlyFans and Classplus beside YouTube and Instagram. |
| A.GP | God's Plan tools | tool script | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $20-45 | Left: CRUCIAL's defect re-run, T006, T007, merge; G1 to G7. |
| B.1 | Benchmark run | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $5-12 | Re-runs the spikes' numbers, 10 runs each, on the closed base. |
| B.2 | Design gate | mechanical edit | L3 | Sonnet 5.5 (xhigh) | after K2 passes; else Opus | Opus 5.5 | $1-3 | No screen in P001; a short note, never skipped (Rule 8). |
| B.3 | Independent review | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $6-14 | A fresh reader of the phase's evidence. |
| B.4 | Device regression | mechanical edit | L3 | Sonnet 5.5 (xhigh) | after K2 passes; else Opus | Opus 5.5 | $1-3 | No app build is left after A.W; a short note (Rule 8). |

P001: $198 to $450. Opus 14, Sonnet 5, retire candidates 1. P001-A.CRUCIAL has no row of its own; it is the rest of GP.

## P002: 31 open pockets (a crucial unit: shared contracts and errors)

| Pocket | Title | Kind | Level | Builder | Trial and fallback | Reviewer | Cost | Reason |
|---|---|---|---|---|---|---|---|---|
| A.A | Restate the scope | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $5-10 | Spec work; it must settle C-063's amendment of D-179. |
| A.B | Layout ADR | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $5-10 | D-183 and D-184 already fix the folders; the ADR records them. |
| A.C | Workspace tooling | retire candidate | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $2-5 | One TS app is left: D-180, D-181 and D-184. |
| A.D | Shared strict TS config | retire candidate | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $2-5 | LINT carries TS strictness and scoped lint (D-200 items 6 and 10). |
| A.E | Health endpoint | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $25-50 | First module; sets the pattern for seven part folders (kind 12). |
| A.F | Committed contract and drift check | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $25-55 | Retitled by D-184; holds the D1 schema-source spike (kind 7). |
| A.G | RFC 9457 errors | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $18-38 | The public API's errors (kind 7). |
| A.H | Shared validators | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $18-38 | Parses untrusted input (kind 9); folded into `apps/api` (D-184). |
| A.I | Generated typed client | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $15-35 | Generated Kotlin client (D-184); its first consumer is P006. |
| A.J | Correlation IDs and redaction | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $22-45 | Privacy (kind 3); many planted secret shapes must leak zero times. |
| A.K | Config registry | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $12-25 | Secrets (kind 9); about 8 keys only (D-183). |
| A.L | Periodic loop inside the API | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $15-35 | Retitled by D-181; it has nothing to sweep before P004-A.B. |
| A.M | Graceful API shutdown | ordinary code | L2 | Sonnet 5.5 (xhigh) | K1 job 1; Opus fallback | two Opus 5.5 | $10-22 | Behaviour fully pinned by Opus tests; reuses A.G's problem helper. |
| A.N | Rate-limit primitive | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $18-38 | IP from `do-connecting-ip`, a sent value replaced (D-183, kind 9). |
| A.O | Security headers | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $12-28 | CORS allowlist, no-store and body limits are security (kind 9). |
| A.P | Dependency approval files | documented read | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $6-15 | Licences read from sources (D-224); first-build notes are reference. |
| A.STORE | The storage file | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $25-55 | D-225's owner: private reads, per-bucket keys, the public copy, the mint counter and its alert (kinds 3, 6, 9). |
| A.Q | Preview wiring | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $12-28 | Becomes `.do/app.yaml` (D-190, register :1155); deploys nothing. |
| A.R | Shim fallback | retire candidate | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $1-3 | D-190 already retired it (register :633); only the note is left. |
| A.S | Recovery rehearsal | tool script | L2 | Opus 5.5 (xhigh) | no | Opus 5.5 | $8-18 | No shim or child (D-190); re-aim to database loss and reconnect. |
| A.T | make verify | tool script | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $8-18 | The target exists; trim it to rebuilt checks; gate config (kind 11). |
| A.U | CI run on a fresh clone | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $15-35 | The first workflow and runner size (register :1176); kind 8. |
| A.V | Speed baseline | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $6-14 | p95 of health and one route; no runtime openapi (D-184). |
| A.W | Converge | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $3-7 | The head appends any missing task. |
| A.X | Evidence pack | mechanical edit | L3 | Sonnet 5.5 (xhigh) | after K2 passes; else Opus | Opus 5.5 | $2-5 | `scripts/evidence-pack.mjs` output, from exact steps. |
| A.Y | The tester | doc or spike, then three deletions on production paths | L2 | Opus 5.5 (xhigh) | no | Opus 5.5, two reviewers (D-226 L2) | $9-22 | The live check needs the first deploy after OA-08 (D-195); then deletes the shim and two scripts (D-229): L3's $6-14 plus a second Opus reviewer and the deletion commit. |
| A.Z | Close | mechanical edit | L3 | Sonnet 5.5 (xhigh) | after K2 passes; else Opus | Opus 5.5 | $2-5 | Commit and STATUS from exact text. |
| B.1 | Benchmark run | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $4-10 | Reuses A.V's tool on the closed phase. |
| B.2 | Design gate | mechanical edit | L3 | Sonnet 5.5 (xhigh) | after K2 passes; else Opus | Opus 5.5 | $1-3 | No screen; a short note (Rule 8). |
| B.3 | Independent review | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $8-18 | A crucial unit: both lens pairs over the whole phase. |
| B.4 | Device regression | mechanical edit | L3 | Sonnet 5.5 (xhigh) | after K2 passes; else Opus | Opus 5.5 | $1-3 | No app yet; a short note (Rule 8). |

P002: $315 to $698. Opus 23, Sonnet 5, retire candidates 3.

## P003: 30 open pockets (a crucial unit: migrations and row security)

| Pocket | Title | Kind | Level | Builder | Trial and fallback | Reviewer | Cost | Reason |
|---|---|---|---|---|---|---|---|---|
| A.A | Restate | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $4-9 | Spine only; the probe tables go (D-184). |
| A.B | Roles | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $18-38 | Rebuilt from its test (C-063); the role list is open (conflict :82). |
| A.C | Migration runner | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $22-45 | Data (kind 3); many refusal cases; `db/migrate.mjs` is reference. |
| A.D | Up, down, up harness | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $18-38 | `db/rehearse.mjs` is reference; first use P009-A.E (conflict :98). |
| A.E | Transaction-local context | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $12-28 | Binds identity (kind 2); small. |
| A.F | Context resolver | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $12-28 | Refuses untrusted payloads before SQL (kinds 2 and 9). |
| A.G | RLS convention | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $18-40 | The row security pattern every table copies; rebuilt (C-063). |
| A.H | Pool-of-one isolation | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $15-32 | Zero foreign rows over commit, rollback and exception. |
| A.I | Forged actor | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $10-24 | A small test over A.G's policy; no existence leak. |
| A.J | Expired session epoch | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $12-28 | Carries D-182; sessions (kind 2). |
| A.K | Cross-owner insert and update | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $10-24 | WITH CHECK refusals; small. |
| A.L | Policy inventory query | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $10-22 | A check that fails on any unprotected table (kind 8). |
| A.M | Naming and types | tool script | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $10-22 | A migration lint guards the schema; `db/lint.mjs` is reference. |
| A.N | Index lint | tool script | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $8-18 | Same lint file as A.M; build them back to back. |
| A.O | Append-only helper | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $12-28 | Audit history (kind 3); rebuilt from its test (C-063). |
| A.P | NOT VALID then VALIDATE | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $10-22 | The first migration pattern for big tables (kind 12). |
| A.Q | One lock order | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $4-10 | `db/LOCK-ORDER.md` exists; its lint waits for real tables. |
| A.R | No network inside transactions | retire candidate | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $2-5 | No outbound adapter before the first remote call (D-181). |
| A.S | pg_stat_statements on | tool script | L2 | Opus 5.5 (xhigh) | no | Opus 5.5 | $8-16 | Slow-query report; host support comes from P001-A.R. |
| A.T | EXPLAIN helper | ordinary code | L2 | Sonnet 5.5 (xhigh) | K1 job 2; Opus fallback | two Opus 5.5 | $10-22 | A test helper pinned by Opus tests; it guards nothing. |
| A.U | Disposable database per test file | tool script | L2 | Opus 5.5 (xhigh) | no | Opus 5.5 | $10-20 | `db/testdb.mjs` exists (D-223); adopt it through a red test. |
| A.V | Backup and restore smoke | tool script | L2 | Opus 5.5 (xhigh) | no | Opus 5.5 | $10-20 | Owned here (corrected 12 Dec); `scripts/restore-smoke.sh` is reference. |
| A.W | Converge | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $3-7 | The head appends any missing task. |
| A.X | Evidence | mechanical edit | L3 | Sonnet 5.5 (xhigh) | after K2 passes; else Opus | Opus 5.5 | $2-5 | Saved outputs gathered from exact steps. |
| A.Y | The tester | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $6-14 | Runs the isolation suite independently. |
| A.Z | Close | mechanical edit | L3 | Sonnet 5.5 (xhigh) | after K2 passes; else Opus | Opus 5.5 | $2-5 | Commit and STATUS from exact text. |
| B.1 | Benchmark run | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $4-10 | Clone time and policy plan loops, 10 runs each. |
| B.2 | Design gate | mechanical edit | L3 | Sonnet 5.5 (xhigh) | after K2 passes; else Opus | Opus 5.5 | $1-3 | No screen; a short note (Rule 8). |
| B.3 | Independent review | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $8-18 | A crucial unit: both lens pairs over the whole phase. |
| B.4 | Device regression | mechanical edit | L3 | Sonnet 5.5 (xhigh) | after K2 passes; else Opus | Opus 5.5 | $1-3 | No app yet; a short note (Rule 8). |

P003: $272 to $604. Opus 24, Sonnet 5, retire candidates 1.

## P004: 30 open pockets (a crucial unit: idempotency and the outbox)

| Pocket | Title | Kind | Level | Builder | Trial and fallback | Reviewer | Cost | Reason |
|---|---|---|---|---|---|---|---|---|
| A.A | Restate and approve | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $4-9 | Records D-181's moves and D-182's rules. |
| A.B | idempotency_keys table | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $18-38 | Migration pair and RLS; correctness under load (kind 5). |
| A.C | Same key, same body | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $15-32 | Stored response, one effect; rebuilt test-first (C-063). |
| A.D | Same key, other body | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $10-24 | 409 IDEMPOTENCY_CONFLICT; small. |
| A.E | Concurrent duplicate | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $18-38 | A barrier test; helper first (conflict :82). |
| A.F | Keys scoped by actor | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $10-24 | A key from account A is unusable by B (kind 2). |
| A.G | No long-lived secret | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $10-22 | A CHECK plus its test (kind 9). |
| A.H | outbox_events table | retire candidate | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $1-3 | Moved to the first remote supplier call (D-181). |
| A.I | Rollback leaves no outbox row | retire candidate | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $1-3 | Moves with the outbox (D-181). |
| A.J | Worker claim | retire candidate | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $1-3 | Moved (D-181); no worker component (D-190). |
| A.K | Re-read hook | retire candidate | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $1-3 | Moved (D-181); the rule runs in the API's loop. |
| A.L | At-least-once | retire candidate | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $1-3 | Moves with the outbox (D-181). |
| A.M | Retry, backoff, dead letter | retire candidate | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $1-3 | Moves with the outbox (D-181). |
| A.N | provider_inbox table | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $18-38 | Webhook evidence stored before projection (D-181; kind 9). |
| A.O | Raw-body preservation | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $15-32 | Signature check with a test-double signer (kind 9). |
| A.P | Remote calls outside transactions | retire candidate | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $1-3 | No remote call or worker yet (D-181, D-190); pairs with P003-A.R. |
| A.Q | Controllable clock | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $8-18 | Retitled by D-183: database time; tests set timestamps. |
| A.R | Time rules | crucial code | L1 | Opus 5.5 (xhigh) | no | Opus 5.5, both lens pairs | $10-24 | The clock is crucial kind 5 (ruled by D-226). |
| A.S | Metrics | retire candidate | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $1-3 | Outbox and queue metrics move with the outbox (D-181). |
| A.T | Graceful drain | retire candidate | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $1-3 | No worker (D-190); the API's drain is P002-A.M. |
| A.U | Load sanity | retire candidate | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $1-3 | 10k outbox jobs move with the outbox (D-181). |
| A.V | Docs | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $5-12 | A one-page usage contract; the first build's is reference. |
| A.W | Converge | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $3-7 | The head appends any missing task. |
| A.X | Evidence pack | mechanical edit | L3 | Sonnet 5.5 (xhigh) | after K2 passes; else Opus | Opus 5.5 | $2-5 | Saved outputs gathered from exact steps. |
| A.Y | The tester | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $6-14 | Runs the idempotency and inbox suites independently. |
| A.Z | Close | mechanical edit | L3 | Sonnet 5.5 (xhigh) | after K2 passes; else Opus | Opus 5.5 | $2-5 | Commit and STATUS from exact text. |
| B.1 | Benchmark run | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $4-10 | Replay and conflict latency, 10 runs each. |
| B.2 | Design gate | mechanical edit | L3 | Sonnet 5.5 (xhigh) | after K2 passes; else Opus | Opus 5.5 | $1-3 | No screen; a short note (Rule 8). |
| B.3 | Independent review | doc or spike | L3 | Opus 5.5 (xhigh) | no | Opus 5.5 | $8-18 | A crucial unit: both lens pairs over the whole phase. |
| B.4 | Device regression | mechanical edit | L3 | Sonnet 5.5 (xhigh) | after K2 passes; else Opus | Opus 5.5 | $1-3 | No app yet; a short note (Rule 8). |

P004: $178 to $404. Opus 15, Sonnet 5, retire candidates 10.

## Totals (if both trials pass)

Superseded on 13 Dec by D-226. The rulings on A.S4 and P004-A.R, Rule 69's two reviewers and Rule 63's defect list on L2 code change these sums. The current totals are generated in `plan/05-builders-all.md` and `plan/05-builders-all.csv`; the rows above stay the source.

| Phase | Open | Opus 5.5 | Sonnet 5.5 | Retire candidates | Low | High |
|---|---|---|---|---|---|---|
| P001 | 20 | 14 | 5 | 1 | $198 | $450 |
| P002 | 31 | 23 | 5 | 3 | $315 | $698 |
| P003 | 30 | 24 | 5 | 1 | $272 | $604 |
| P004 | 30 | 15 | 5 | 10 | $178 | $404 |
| All rows | 111 | 76 | 20 | 15 | $963 | $2,156 |
| Head's work outside the rows | | | | | $40 | $90 |
| **Grand total** | | | | | **$1,003** | **$2,246** |

- The head's work outside the rows: writing D-226, rulings, and the follow-ups E T014, FU-N1, PROG T077 to T079 and C-127.
- If the head keeps every retire candidate and builds it now: add about $130 to $330.
- The same 109 rows at this week's measured $25 to $70 a pocket would cost about $2,700 to $7,600.

Opus share (Rule 32's band is 28% to 32%; D-214 judges it on the finished build):
- All 109 rows, retired notes counted as Opus: 89 of 109, 82%.
- Rows that build something (retire candidates out): 74 of 94, 79%.
- Also without the 13 overview rows (restate, converge, tester, independent review): 61 of 81, 75%.
- If both trials fail: every row is Opus, 100%.
- Why it is high:
  - P001 is spikes, tool scripts and documented reads, which D-210 and D-224 keep with Opus.
  - P002 to P004 are crucial units (`plan/crucial-units.csv`).
  - `plan/crucial-test.md` says that when crucial pockets alone pass 32%, quality wins.
- What it asks of the rest: 30% of 3,733 pockets is about 1,120. The 16 done and the 89 here use about 105. So the other 3,608 pockets must average about 28% Opus.

What is left of the budget:
- Now: $10,000 less $993.88 is $9,006.12.
- After P001 to P004: $6,843 to $8,041.
- That is $1.90 to $2.23 for each of the other 3,608 pockets. This plan spends $8.85 to $19.84 per open pocket.
- So lighter checking alone does not finish the build. The judge's change 2 (feature-sized units, each with a cap) must also cut or merge pockets. That is the owner's and the head's call.
- Flag for D-226: Rule 21's wave 0 cap is $858 for P001 to P006, below even the low end here. Rule 22 targets a crucial unit at $80; P002 alone is $287 to $635.

## Trial plan (Rule 2, Rules 33 and 34)
The sums in this section, and the phase lines under each table, predate D-226. The generated sums in `plan/05-builders-all.md` supersede them.
Machine checks come first in both kinds (the judge's change 3).

**K1, test-pinned ordinary code.**
- Opus 5.5 writes the tests and red logs. Sonnet 5.5 writes the code under them.
- Opus plants defects that the tests must catch. Two Opus reviewers check each job.
- Machine checks: the red log recorder, the gate's crucial path check (a Sonnet commit may not touch a listed path), the defect list at 0 survivors.
- Jobs: P002-A.M, P003-A.T and P006-A.1F (i18n). D-226 ruled P004-A.R crucial (the clock, kind 5), and P005 is all tool scripts (D-210), so job 3 is P006's first test-pinned pocket.
- If it passes: $30 to $66 for the three jobs.
- If it fails at job 1: Opus redoes A.M's code (add $5 to $10); A.T and P006-A.1F go to Opus at L2. Total $31 to $68.

**K2, mechanical edit from exact text** (GODS-PLAN's step 2 names this kind).
- The head gives the exact text or file list. Sonnet applies it.
- Machine check: the changed files equal the list (`git diff --name-only`).
- Jobs: P001-A.W, A.Y and A.Z.
- If it passes: $12 to $27 for the trial, then 14 later rows at $20 to $54: $32 to $81.
- The 14 rows: B.2 and B.4 of every phase, and A.X and A.Z of P002 to P004.
- If it fails at job 1: A.W is redone, then every row goes to Opus. Total $43 to $103.
- Two reviewers on a $2 edit cost more than the edit. The trial pays back only in later waves, where these rows repeat in every phase.

Both totals:
- Both kinds pass: $965 to $2,163.
- Both fail at the first job: $977 to $2,187.
- So the model choice moves the total by about 1%. The savings come from the three levels, task lines grouped in one unit per phase, and retiring what D-181, D-184 and D-190 already moved.

## Conflicts and flags (not decided)
1. P004's worker against D-190's "no worker component" (register :633). It touches P004-A.J, A.P and A.T, all retire candidates here.
2. P003-A.V's restore smoke is owned there (corrected 12 Dec). It is planned as an Opus tool script.
3. P002-A.L, the loop inside the API, has nothing to sweep until P004-A.B. C-013 lets the head re-sequence it.
4. P002-A.I: the Kotlin client's first consumer is P006 (register :709).
5. P002-A.Y: the live check needs the first deploy, after the owner's OA-08 steps (D-195).
6. P001-A.S4 waits for LINT and for P005-A.U, outside this plan.
7. D-184 names P002-A.C as a carrier. If A.C retires, the fold moves to P002-A.E.
8. Rule 8 forbids skipping a B half. B.2 and B.4 here are short notes, since P001 to P004 have no screen and no app.

## Assumptions
1. Prices per million tokens [documented, `claude-api` skill models table, read 12 Dec 2026]:
   - Opus 5.5: $4 in, $20 out, cache reads $0.20.
   - Sonnet 5.5: $2 in, $10 out, cache reads $0.10.
2. Pocket costs this week [measured, the head's estimates from briefs and meter deltas]:
   - P001-A.C, doc, one major: about $25.
   - P001-A.E, crucial code, one major: about $70.
   - P001-A.N, documented read, a failed trial and 3 majors: about $45.
   - M and T, retired notes, one major: about $19 together. Six notes refreshed: about $5.
   - A documented read on Sonnet $1.50, about $5 on Opus. The judge's run about $1.
   - Meter: $993.88 at 09:55 IST, 12 Dec.
3. Bands per pocket [inferred from item 2]:
   - L1 crucial code: small $10-28, medium $15-38, large $22-55. LINT is an outlier at $45-110.
   - L2: Opus $8-18; a Sonnet trial job $10-22.
   - Doc $3-14; spike $12-35; documented read $6-25.
   - Mechanical edit $1-9; retired note $1-6.
4. Pockets go as task lines in one unit per phase, reviewed in slices [inferred from the judge's change 2]. As one-pocket units, like A.C and A.E, costs run 2 to 3 times higher [inferred].
5. The first build as reference cuts aim and test design by about a quarter [guessed].
6. Each extra fix loop on an L1 pocket adds $8 to $15 [inferred from A.E and A.N]. There are 39 L1 rows.
7. A Sonnet build run costs about half an Opus run, and the build run is about a third of a pocket's life [inferred from item 1 and the read job].
8. The 16 done pockets were all built by Opus [inferred].
9. In-flight work and what is left [documented, `evidence/paused-2026-12-12/README.md`].
10. The head's work outside the rows, $40 to $90 [guessed].
