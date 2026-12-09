# P001-A.G · Worker spike: retired

The guide's pocket G, "Worker spike" (memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:39): a Node worker claims one job from PostgreSQL with `FOR UPDATE SKIP LOCKED` and re-reads it before acting.
Retired by D-195 (plan/02-decision-register.md:697, :709, :713): one server process and no worker (D-181, register :447); the outbox's loop runs inside the API and re-reads the current rows before acting (CLAUDE.md:226, :316).
Lines are cited at 479408d; "register" is plan/02-decision-register.md, and PNNN.md is memory/product/TRIBE-BUILD-GUIDE/phases/PNNN.md.

## Requirements

- **R1.** The loop goes to P002-A.L (P002.md:33), retitled "periodic loop inside the API" (D-181, register :435).
- **R2.** The claim, the re-read and at-least-once (books set C, docs/books/claude/TRY_02_Engineering_V3.pdf, p. 29) go to P004-A.J, P004-A.K and P004-A.L (P004.md:27-29). D-181 moves them to the first pocket with a remote supplier call (register :436), and D-196 makes that call the SMS, so they go to P007-A.P (docs/design/sign-in.md:410).
- **R3.** Three tests go with them, by intended name:
  - P004-A.J: `two loops race for one row behind a barrier with transaction ids recorded` (the barrier and the ids prove the overlap: memory/product/TRIBE-BUILD-GUIDE/GUIDE.md:501; more than one loop runs because API instances are stateless: D-194, register :684 [inferred]);
  - P004-A.K: `a row changed after the claim is re-read and its effect skipped`;
  - P004-A.L: `a crash between the provider call and "done" gives one provider effect on re-run, through the idempotency key` (CLAUDE.md:314; set C p. 29: "Provider calls use the provider's own idempotency key where one exists."; send() takes no key and the outbox loop sends a code while its challenge is still 'sent', so a crash before "done" sends it again (docs/design/sign-in.md:111-112) [inferred]; the supplier's own key: not verified until OA-09, CLAUDE.md:439).
- **R4.** No documented fact is handed on.
