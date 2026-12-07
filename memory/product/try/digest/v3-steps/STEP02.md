# V3 Step 02 (week 1, ACCESS BOUNDARIES): One adult account

Engineering p942 + Mission p942. Verbatim.

## ENGINEERING p942
```
try. STEP 02 / WEEK 1 / ACCESS BOUNDARIES PLAN / 13
One adult account
Bind eligible applicants to a verified issuer
subject
Build scope
Contract POST /v1/auth/start, POST /v1/eligibility/age-attempts and separate
POST operations under /v1/recovery/ for requests, challenges/verify and
complete. Use test adapters for identity and age checks. Migrate
auth_transaction, eligibility_attempt, account and identity_binding under
forced row policies with narrowly scoped pre-account access.
Start red
Two valid callbacks for one issuer and subject must resolve one account.
Replay a consumed transaction, submit a forged adult verdict and deliver a
stale success after a newer denial. Each must fail to grant access. Identical
emails from different issuers cannot automatically merge accounts.
Small implementation
Use transaction-bound state, nonce and PKCE S256. Verify signature, issuer,
audience and expiry before resolving the subject. For new accounts, lock the
subject key, require current approved evidence and enforce uniqueness on
issuer plus subject. Return a neutral 202 on request. Consume recovery proof
once and revoke old sessions.
Show the result
Compare redacted callback traces, account counts and restored library
ownership. Demonstrate that rollback stops new registrations while keeping
existing identity references and live recovery cases intact.
S24 / Account takeover and recovery + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 02 / WEEK 1 / ACCESS BOUNDARIES PLAN / 13
One adult account
A replacement phone should not cost
another course
Why return matters
Ira’s phone breaks before her final practice review. She opens a class link
from her laptop and sees two choices, “Sign in” and “Recover an account.” She
remembers her personal sign-in method but no longer has access to her
college inbox. Let her use a previously verified recovery channel.
The first visit
For a new applicant, explain that registered access in this pilot begins at
eighteen. Separate “Check pending” from “You can return when eligible.”
Make the approved public preview easy to reopen. Leave classroom and seller
actions unavailable during review.
What support can say
Show the same initial recovery confirmation for a known or unknown address.
A receipt can identify the order under discussion. It cannot prove ownership
of the account.
Founder rehearsal
Use a seeded library and fictional age results. Recover Ira’s original profile,
then run two simultaneous sign-ins for a new eligible adult. Ask to see exactly
one account in each case.
S24 / Account takeover and recovery + Session rules / 997 +
```
