# P007-A02 · Sign-up and account recovery

## Outcome
Mobile number aur PIN se login hoga. Naye phone par code bhi lagega. Shared phone par agle insaan ko pehle ka kaam nahi dikhega.
PIN bhoolne par pehle se jude phone par code se naya PIN bana sakte hain. Dusre phone par madad maangni hogi.
SMS aur chhote PIN ki seemaayein hain. Khula phone aur uski SIM saath kho jaane par account ko khatra hai (D-196, §11).

## Scope and assumptions
Use D-196 and `docs/design/sign-in.md` as the contract for P007. The pilot accepts the configured Indian SMS route and adults only.
Real SMS, review login, staff resolution and A03's age decision stay with their owners. An absent age decision refuses sign-up.
The acceptance tests below are planned. This stage implements the scaffold tool.

## S1 · Contracts and data
- R1 · D · The nine POST contracts in §5 use the documented response and problem variants. No submitted secret appears in a response or log.
- R2 · E/F · One migration for accounts, sessions, otp_challenges and recovery_requests preserves session epochs and reverses on seeded data.
- R3 · G · The app role cannot read a PIN hash, a challenge or another person's sessions or recovery cases, even with a forged actor.

## S2 · Rules and effects
- R4 · H/I · Sign-up requires the correct, verified, unexpired challenge and an eligible age decision. Reject a second registration for the same number.
- R5 · J · Account B cannot read A's private data on the same phone. Use sessions and recovery cases today. Repeat direct draft access against B01 when available (C-079).
- R6 · K/L · A repeat within the resend window reuses one challenge. A lost successful sign-up response can rotate the live token after PIN verification, with no new account or session row.
- R7 · M/N · Revocation wins over replay. Concurrent registration of a number yields one account and one creation event.
- R8 · O · Enforce §10's parallel limits, matching public responses for unknown numbers, safe recovery and redaction. A missing production sender or required configuration prevents startup.
- R9 · P/OTP · Port the outbox checks first. Commit before dispatch. Re-read challenge state before sending via the test adapter. Enforce purpose, device binding, one use and the separate reset bucket.
- R10 · PIN · Apply §6's refusal and lock rules. Reset requires a bound device and a verified reset challenge. Issue no token on reset. Clear counters, invalidate challenges and end other sessions atomically.
- R11 · Q · Record §4's events in the same transaction. Protect staff-only fields. Leave retention changes to the approved policy.

## S3 · Android and failure states
- R12 · R/S · Support number, code, PIN, shared mode, settings and Find my work in both languages. Protect sensitive screens and require no SMS or Call Log permission.
- R13 · T/U/V · Show recovery for a lost connection, expired challenge and locked PIN. Never infer a successful sign-in on failure.
- R14 · W · On sign-out clear private local state. Drop the in-memory shared session after one minute in background. A shared login never binds a phone.
- R15 · X · Show feedback within the tap budget from §8. Save the phone evidence separately from emulator runs.

## Tests
Planned names below refer to the checks in §10. Expand the matrix before implementing each stage.
- P007-A.D · R1 · auth contracts reject unsupported variants and redact supplied values
- P007-A.E · R2 · accounts migration round trip preserves the seeded schema
- P007-A.G · R3 · app role sees neither private rows nor PIN hashes
- P007-A.H · R4 · only an eligible verified person can register a number once
- P007-A.I · R4 · an expired or mismatched challenge creates nothing
- P007-A.J · R5 · the second account sees none of the first account's private rows
- P007-A.K · R6 · a repeated start queues one message
- P007-A.L · R6 · retry after response loss rotates one live session
- P007-A.M · R7 · a revoked session cannot be revived by retry
- P007-A.N · R7 · racing sign-ups create one account and one event
- P007-A.O · R8 · public responses preserve privacy and missing sender fails closed
- P007-A.P · R9 · dispatch observes only committed and still eligible effects
- P007-A.OTP · R9 · verification consumes one challenge for the right device and purpose
- P007-A.PIN · R10 · resetting a PIN requires a binding and invalidates other sessions
- P007-A.Q · R11 · account changes and restricted audit events commit together
- P007-A.R · R12 · both languages expose the same sign-in actions
- P007-A.S · R12 · PIN and recovery screens protect sensitive data
- P007-A.T · R13 · lost connections offer a safe retry
- P007-A.U · R13 · expired challenges return to number entry
- P007-A.V · R13 · a locked PIN offers the correct recovery route
- P007-A.W · R14 · shared sessions expire locally without binding the phone
- P007-A.X · R15 · sign-in taps meet the device feedback budget

## Converge and close
Y and Z require a result for each named case and all §10 checks, plus the §9 demo founder checks. Track forward references separately. No SMS leaves the test process.

## Generator acceptance
- G1 · creates the four draft files for exactly one feature, with source pages and ledger stages
- G2 · keeps both additional A02 pockets after the outbox and before convergence
- G3 · refuses malformed, unknown and ambiguous requests before writes
- G4 · protects an existing unit on repeat or simultaneous requests
- G5 · refuses inconsistent ledgers and unsafe parent folders before writes
- G6 · refuses a missing source reference or a broken builder assignment
