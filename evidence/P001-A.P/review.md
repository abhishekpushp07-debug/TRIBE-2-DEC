# P001-A.P · Review, typed and graded (Rule 72)

## T006: one Opus reviewer, both pairs of lenses (13 Dec 2026, on 450ecb2): 1 blocker, 5 majors, 5 minors

The reviewer re-ran the transcript in one shell (curl 8.5.0): byte-identical to `sources.txt`. Every other product, register,
guide and CLAUDE.md citation and the "84 of 100" count checked out; R1 to R3 were met (R1 apart from P-E1), R4 and R5 were not.

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| P-E1: row 7's quote stopped before Play's condition "(that is, the session is not recorded and cannot be accessed or used again)", so a 1:1 chat consult, readable afterwards, was routed to Razorpay | blocker | wrong route | Razorpay only for an unrecorded live audio or video call; a chat consult goes through credits; the fact quotes the condition (s40) | T002 again, T007 |
| P-E2: memberships had no subscription calls or states, so the subscription events had nowhere to land | major | design gap | Subscription calls per provider and both providers' states and events, mapped to one entitlement | T002 again, T007 |
| P-E3: one interface for both capability files; store billing's `createOrder` and `refund` named no Play step | major | design gap | One interface per capability file, each call with its provider step or a label | T002 again, T007 |
| P-E4: no `authorized` state, no refund `pending` or `failed`, though Razorpay documents them | major | design gap | Order and refund states from Razorpay's own lists (s273, s275, s299 to s307) | T002 again, T007 |
| P-C1: 14:271 is "paid twice (idempotent: one activation, one refund)", not "a repeated event changes nothing"; 14:269 is a Professional approval expiring | major | wrong citation | A "paid twice, refunded once" token; order expiry labelled inferred | T007 |
| P-E5: the visit items had no cost or phase, and the $25 had no read | major | missing fact | Each item has its steps, cost (the US$25 read at s84) and phase | T002 again, T007 |
| P-C2: s16 stopped at "Section 3" (`&nbsp;` not decoded) | minor | read | `page` decodes `&nbsp;`; s16 quotes "unless Section 3, 8, or 9 applies" | T002 again |
| P-C3: row 6 cited subscriptions for recorded modules and labelled a treated-as answer documented; row 4 had an unread clause | minor | label | Rows 4 and 6 cite "app functionality or content" (s22); the treated-as answer is inferred | T002 again, T007 |
| P-E6: a rupee tip fails the exemption with a commission (14:159) or Top Supported (17:167); the virtual-currency line was unread | minor | missing condition | Both conditions in row 2; row 1 quotes s30 and names the shared-balance risk | T002 again, T007 |
| P-E7: time rules had no clock the tests control | minor | design gap | An injectable clock | T007 |
| P-C4: "work does not wait" against D-195 :724 | minor | wording | :724's words | T007 |

The head's ruling: P is a doc pocket whose minors sit in the same reads and design as its majors, so all eleven are fixed in this
pass rather than handed to a follow-up pocket; T002 ran again for the new facts (139 of 149 found).

## T008: the fix check, one new Opus reviewer on 450ecb2..776444e: 4 majors, 1 minor

It found every other answer as the table says: the 77 old facts unchanged but s16 and s40, every other `sN` holding its words,
and the routes holding on the live pages.

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| P-F1: Play's grace period, hold and pause had no event (only four notification types read), and Razorpay's expired needs a `start_at` the call lacked | major | design gap | The double sets any listed state per token [inferred]; the adapter's pocket reads the other notification types; `createSubscription` takes `startAt` (s390), on the clock | 63b8f0e |
| P-F2: Razorpay's created, authenticated and cancelled had no entitlement | major | design gap | All 16 states mapped, each labelled | 63b8f0e |
| P-F3: s307 does not say "an account without instant refunds" | major | wrong citation | "an account where the refund pending state is not enabled" | 63b8f0e |
| P-F4: live mode had no cost; India enrolment had no steps or phase | major | missing fact | Live mode's cost unknown (not read); India is not a visit item (Q2 A) | 63b8f0e |
| P-F5: the order chain and the capture step had no label | minor | label | The order labelled inferred; capture named as not read | 63b8f0e |

A third reader runs on this second fix, since the fix check found new majors (D-213).

## The third reader (one new Opus reviewer, on 776444e..63b8f0e): 2 majors, 4 minors, all fixed

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| P-T1: "pending retries a failed charge" cited s380, which holds only the failed charge | major | wrong citation | The retries cited at s330 and s382 | b740401 |
| P-T2: on hold "not entitled (s161)" read as documented, though s161 holds only a past expiry time | major | wrong label | Labelled inferred, from s161 with s165 | b740401 |
| P-T3: `startAt` made a required body field the create page's lines do not name | minor | label | Optional, labelled inferred | b740401 |
| P-T4: authenticated mapped not entitled with no reason | minor | missing reason | Its billing cycle starts only at active (s378) | b740401 |
| P-T5: a token setting any state did not say later moves obey s384 to s388 | minor | design gap | The token sets the starting state; every later move obeys the rules | b740401 |
| P-T6: the India paragraph rendered inside the bullet above it | minor | layout | A blank line before it | b740401 |

The head's ruling: no fourth reader. Both majors are a citation and a label, each checked by hand against its `sources.txt` line
(s330, s382, s161, s165), and the reader found no route against Google's or Razorpay's words.
