# P007-A02 · Sign-up and account recovery

## Sources
- `docs/books/CROSSWALK.md` maps A02 to the Claude books pp. 55–62 and GPT S13 pp. 101–105 and S24 pp. 156–160, plus step 02 on p. 942.
- Claude Product p. 60 gives the number entry, shared-phone warning, Find my work and sign-out copy. Engineering p. 61 requires account isolation, retry and migration rollback.
- GPT Engineering p. 158 bars a reused recovery grant from creating another session or repeating a change.
- Read `memory/product/TRIBE-BUILD-GUIDE/phases/P007.md` through C-008 and D-196. `docs/design/sign-in.md` §§2–10 defines the revised flows, contract and tests. Its §11 records residual risks.
- Use `plan/builder-checklist.md` at each stage. D-233 assigns one review per stage.

## Scope
A person signs in by mobile number and PIN. A code verifies the number on a new device.
A person who forgot the PIN on a bound phone can reset it. On another phone they need Find my work.
A shared phone forgets its session after a minute in the background. A new phone number holder gets no claim on earlier work.

## Dependencies and conflicts
- D-196 replaces the books' issuer flow. Retire the issuer double with the replacement contract, including its harness references listed in `HANDOFF.md`.
- P002 and P003 S1 precede the build. A03 alone supplies age eligibility. B01 owns drafts (C-079). Keep those boundaries in the tests.
- C-036, C-067 and C-069 require checking the original book reference and test pages for truncated guide text. D-196 controls the changed endpoints.
- Real SMS and store-review access belong to P100-A.SMS. P007 uses an isolated test sender and demo data. Production fails closed.
