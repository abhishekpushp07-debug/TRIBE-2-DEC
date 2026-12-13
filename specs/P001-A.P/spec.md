# P001-A.P · Payments: Play policy route and test double

Phase P001-A (Build), pocket P, a doc pocket (D-167), kept by D-195 (register :719; `reports/P001-A.md:25`); level L3 (D-226,
register :1302): one agent, one Opus review. Guide source: `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:65-68`. Version 1,
13 Dec 2026. Changes a screen: no

## Restatement

The rule is "Razorpay, plus Google Play billing wherever Play policy requires it. Check the current Play policy before payment
work starts" (`docs/CLAUDE-DETAIL.md:275`; Rule 77). D-186 gives payments and store billing one capability file each, with one
entitlement path (register :552, :559). The guide asks P to design the test-connector double and to record what Razorpay test
mode and Google Play Billing license testing would need, as visit items, with no live keys (P001.md:65-68). D-195's proof: "which
purchase needs Play billing or Razorpay; the double's design" (`reports/P001-A.md:25`).
P answers, from Google Play's own policy pages and Razorpay's own docs, each read once with link and read date: for each purchase
Tribe sells in Phase 1, is Play Billing required in the app, is Razorpay allowed, or may the user choose; India first, since the
app ships in India. It designs the double as a document and writes the owner's visit items as text for `OWNER-ACTIONS.md`. P opens
no account, uses no key, calls neither Razorpay nor Google and writes no code (CLAUDE.md:104; Rule 86).

**A person can:** see which route each purchase takes and why (the owner, the head); build the double and the two capability files
from a written design (P021, below); sign the payment accounts from ready steps (the owner, OA-05); re-run every quote (a reviewer).

**Restatement for the owner (Hinglish; D-195 :724; it goes into the next report, and work moves to the next pocket until the owner has seen it):** Tribe mein jo cheezein
bikengi (credits, membership, Professional fee, shop ka saaman), har ek ke liye hum Google Play ki policy aur Razorpay ke docs
padhkar likhenge: app ke andar Play Billing zaroori hai, Razorpay chalega, ya user chun sakta hai. Asli paisa kahin nahi lagega: ek
nakli "test connector" ka design banega jo paid, failed, refund aur galat signature wala webhook sab simulate karega. Razorpay test
mode aur Play license testing ke accounts, keys aur tester Gmail sirf aap banayenge; unki list OWNER-ACTIONS mein jayegi.

## What Tribe sells in Phase 1 (the purchase table)

The blueprint wins where the product files differ (`17-phase1-blueprint.md:5`), and nothing is built from it until the owner's PDFs
arrive (:6). Files are under `memory/product/plan/tribe/` (17 is the blueprint, 14 the central features, 15 the roadmap). What a
product file says about Play ("4% lower fee", 17:121; "Play Billing does not cover physical goods (measured)", 17:125) is a claim
T002 checks, not a read.

| # | Kind | Product source | What the buyer gets | Route the product file names | Answer (T003) |
|---|---|---|---|---|---|
| 1 | Credit packs | 17:120-121 | credits for gifts and unlocks of digital Works (17:122), never cashed out (17:123) | Play Billing in the app, Razorpay on the web (17:121) | **Play Billing required**, user choice possible in India: virtual currencies are named (s18) under "must use" (s16); India may add an alternative at a fee 4% lower (s54, s58) with each transaction reported within 24 hours (s64). Ruling Q2 A keeps Play alone [documented]. Credits bought in the app may be used only in the app (s30), so credits bought on the web (17:121) and in the app need two balances or a rule that keeps Play-bought credits in the app [inferred] |
| 2 | Gifts, tips and unlocks | 17:122; episodes 17:46; access 17:56; tips (proposed) 14:147 | a gift to a creator, an unlocked Work | paid in credits, no provider call [inferred] | **No provider call**; the credits are row 1's. A rupee tip is outside Play Billing only if 100% goes to the creator and it grants nothing digital, not even a badge (s38) [documented]; a platform commission (14:159) or a place on Top Supported (17:167) would end that, so tips stay in credits [inferred] |
| 3 | Memberships | 17:124, 17:50; 14:142 | monthly tiers: exclusive posts, members-only chat | Play subscriptions in the app, UPI AutoPay through Razorpay on the web (17:124) | **Play Billing required**, user choice possible in India (s20, s58); subscription fee 15% (s72). The app may not lead users to another payment method (s28, s46); outside the app it may (s44). Web AutoPay: s313, s316 [documented] |
| 4 | Professional activation fee | 17:36; 14:129-130, :136 | the Professional badge and the storefront (14:130), one-time or periodic (14:136) | none named | **Play Billing required**: "app functionality or content (such as ... new features not available in the free version)" is under "must use" (s22, s16) [documented] |
| 5 | Digital products | 17:51; 14:141 | a file through a purchase-bound grant | none named; access "purchase" (17:56) | **Row 1** (credits, ruling Q1 A); sold for rupees in the app it would be Play Billing required (s16) [documented] |
| 6 | Courses and live classes | 17:47-48, :170; 14:143-144 | recorded modules; a scheduled live class, "paid or free" (17:48) | none named | Recorded modules: **row 1** (credits; content, s22) [documented]. A group live class: **not documented** (s48; the one-to-one exemption, s40, names two individuals), so treated as Play Billing required [inferred] |
| 7 | 1:1 sessions | 14:145, :161; card 68 (15:88); not in the blueprint's build order (17:145-172) | a chat, audio or video call, paid at booking (14:161) | none named | **Razorpay allowed** only for a live audio or video call between two individuals that "is not recorded and cannot be accessed or used again" (s40); a chat consult stays readable afterwards, so it goes through credits (row 1) [documented] |
| 8 | Physical products | 17:125, 17:51 | goods shipped by the seller (Shiprocket, Qikink) | Razorpay, in INR (17:125) | **Razorpay allowed**, Play forbidden: Play's billing "must not be used" for physical goods (s24); a bundle with more digital than physical goods is Play's (s42) [documented] |

Money out, not a purchase: creator payouts after KYC through Razorpay (17:37, :129; 14:164), live only with the owner's sheet
(17:172); Play is not involved [inferred]. Payouts are out of scope (P047, C09 Payout holds and disbursement). Paid event tickets
come later (14:53).

**Read on 13 Dec 2026** (`evidence/P001-A.P/sources.txt`, made at 450ecb2 and run again for the review; `sN` is its line N). Play Console Help pages show no date
(s14, s36, s52, s68, s76, s82, s88); the billing pages were updated 8 to 11 Dec 2026 (s103, s112, s123, s130, s137), and the Play
Developer API pages 2 Jun 2025 and 18 Nov 2026 (s177, s188). Razorpay's pages are read as
India's, with its `preferred_country=IN` cookie (s9-10), since a US address is sent to the US docs (the head's ruling on T002).
The product files' claims hold: the 4% (17:121) is India's alternative billing (s54), and physical goods are outside Play (17:125;
s24). Ruling Q2 A stands: India's alternative is optional ("may offer", s32).

**Answer format (as P001-A.F's support statements):** one of "Play Billing required", "Razorpay allowed", "user choice" (Play
Billing plus an alternative, with Play's fee) or "not documented", with its `sources.txt` line, the page's link, the read date and
the page's own last-updated date where it shows one. Where Play's rule differs by country, India's rule is the answer. "Not
documented" means unknown: the entry treats that row as a risk, never as "allowed".

## The test double (a design, not code)

Precedent [legacy]: the Emergent-era design (`memory/product/try/P001/findings.md:212-238`; legacy D-142,
`memory/product/plan/02-decision-register.md:1234`). P restates it for D-186's two capability files and the routes R1 finds.

- **Where it sits:** two implementations, one behind each capability file (D-186): payments (Razorpay) and store billing (Play),
  each exporting supplier-neutral `kind` unions (`docs/CLAUDE-DETAIL.md:249`). Features import the capability file, never the
  double. Paths and union names are the builder's. Amounts are integer paise (14:236).
- **A clock the tests control:** every rule that depends on time reads an injectable clock, which a test moves: Play's three-day
  acknowledgement (s115), Razorpay's six-month refund limit (s294), a subscription's `start_at` (s390), an unpaid order's expiry
  and IST midnight (14:278).
- **Payments (Razorpay) calls, each with the step it stands in for:** `createOrder(orderId, amountPaise, idempotencyKey)`: Orders,
  amount in the smallest sub-unit (s237). `verifyPayment(orderId, paymentId, signature)`: `hmac_sha256(order_id + "|" +
  razorpay_payment_id, secret)` on the server before fulfilment (s246, s249). `verifyWebhook(rawBody, signatureHeader, eventId)`:
  `X-Razorpay-Signature`, HMAC SHA256 of the raw body with the webhook secret (s255, s257); a duplicate is known by
  `x-razorpay-event-id` (s260). `refund(paymentId, amountPaise, idempotencyKey)`: whole or part (s291). `createSubscription(planId,
  totalCount, startAt?)`: a plan first (s344), then `POST /v1/subscriptions` with `plan_id` and `total_count` (s356, s358, s360);
  `startAt` is optional, a request field [inferred: the create page's lines read do not name it], and once set an unauthenticated
  subscription expires at it (s390; the clock rule above); the customer's
  authentication returns the payment id, the subscription id and a signature (s347, s350). `cancelSubscription(subscriptionId,
  atCycleEnd)`: `POST /v1/subscriptions/:id/cancel` with `cancel_at_cycle_end` (s366, s368). `fetchStatus(ref)` stands in for no
  step read here [inferred].
- **Store billing (Play) calls:** no server order: a purchase starts in the app with `launchBillingFlow()`, and Play shows its
  purchase screen (s117, s119), so this file has no `createOrder` [inferred from those two lines]. `verifyPurchase(purchaseToken)`
  before any entitlement (s126). `acknowledge(purchaseToken)` within three days, or Play refunds and revokes it (s115).
  `refund(orderId, revoke)`: `orders.refund` with `revoke`; orders over 3 years old cannot be refunded (s180, s182, s184).
  `cancelSubscription(token)` and `revokeSubscription(token)`: `subscriptionsv2.cancel` and `.revoke` (s191, s193, s200, s202).
  Notifications come through Pub/Sub (s133); the double hands them to the same handler.
- **One-time order states (payments):** `created` → `pending`, an order placed but not yet collected (`payment.pending`, s275) →
  `authorized` (`payment.authorized`, s273) → `paid` (`payment.captured`, s269), in that order [inferred: the pages list the events,
  not their order]; the capture step between `authorized` and `paid` (a call or Razorpay's automatic capture) was not read; `failed` (`payment.failed`, s271) from any state
  before `paid`; one never paid ends `expired` [inferred: no page read sets an order's lifetime]. Each change is one event, and an
  event seen before (its event id, s260) changes nothing; webhooks may come out of order (s262).
- **Refund states (payments):** `pending` (s301; `refund.created`, s281) → `processed` (s303; `refund.processed`, s283) or `failed`
  (s305; `refund.failed`, s285), the six-month case among them (s294); an account where the refund pending state is not enabled
  goes straight to `processed` or `failed` (s307). An order is refunded, whole or in part, by its processed refunds.
- **Subscription states:** Razorpay's created, authenticated, active, pending, halted, cancelled, paused, expired and completed
  (s374 to s392), with its events authenticated, activated, charged, pending, halted, cancelled, completed, paused and resumed (s322
  to s338); only an active one can be paused, a paused authenticated one is cancelled, and a cancelled one cannot restart (s384 to
  s388). Play's active, in grace period, on hold, paused, canceled, expired and revoked (s157 to s173), with its events purchased,
  renewed, canceled and expired (s140 to s146); a canceled one keeps access to the end of its cycle (s167, s97). Play's notifications
  for grace period, hold, pause, revocation, recovery and restart were not read, so a test token may set any listed state of either
  provider as its starting state, and every later move obeys the rules above (s384 to s388) [inferred]; the adapter's pocket reads the rest. Each of the 16 states maps to one
  supplier-neutral entitlement. Razorpay: active and pending entitled (pending follows a failed auto-charge, s380, and retries follow until halted, s330, s382) [inferred]; created,
  authenticated (its billing cycle starts only at active, s378), halted, paused, expired and completed not entitled [inferred]; cancelled not entitled, since a cancel at the end of
  the cycle keeps it active until then (s368) [inferred]. Play: active and in grace period entitled [inferred]; canceled entitled
  until its expiry time (s165, s167); paused not entitled (s163); on hold not entitled [inferred from s161's past expiry time with s165]; expired and revoked not entitled (s169, s173).
- **Events, scripted per test token:** order created; pending, authorized, then paid; pending then failed; failed; one order paid
  twice, the second payment refunded once (14:271); a refund pending then processed; a refund failed, the six-month case by moving
  the clock; a refund after a payout (14:276); a duplicate and an out-of-order webhook (s260, s262; 14:275); a webhook before the
  client returns (14:274); a webhook for another account (findings.md:226); a valid and an invalid signature; each subscription event
  of both providers; a Play purchase acknowledged in time, and one left past three days and refunded (s115); a voided Play purchase
  (s150). Webhooks are signed with an HMAC key made in memory for each run (findings.md:228); the raw webhook is stored as evidence
  before any state changes (:229).
- **Never:** move real money; hold or accept a live key (it refuses any key it did not make); call the network; run in a
  production build or with the production flag open (17:131; 14:154); print its key (CLAUDE.md:102-103).
- **Who builds it:** no pocket names the double. The nearest is P021 (C04 Checkout by channel), the first guide phase with payment
  tables and a payment-events endpoint (`memory/product/TRIBE-BUILD-GUIDE/phases/P021.md:80-81`); its line "A test double stands
  in for any paid provider" (:78) is boilerplate in 84 of 100 phase files [measured, grep]. The roadmap's money core card holds the
  "provider seam with a preview-only TEST provider (MOCKED)" (15:83). Finding for P001-A.X: name the builder, P021-A.B (Build or
  adopt) by default [inferred]. Money and supplier adapters with their webhooks are crucial kinds 1 and 9 (`plan/crucial-test.md:15`,
  :23), so that pocket is L1.


## Visit items (the owner's, written at the fold for `OWNER-ACTIONS.md`; never done by an agent)

OA-05 holds one line today: "Payments: Razorpay test mode, and Google Play Console with a payments profile (P020 onward; Google Play
Console costs $25 once)" (`OWNER-ACTIONS.md:59`). Each item below has its steps, its cost as read on 13 Dec 2026, and the phase that
needs it. The double needs none of them; the real adapters do, in the pocket that builds them (P021-A.B by default, the finding for
P001-A.X) [inferred].
- **Razorpay test mode:** an account; a test-mode key ID and key secret, made without a website (s218), and a webhook secret. Keys
  are declared by name, and the owner pastes each value into the host's settings (CLAUDE.md:102; Rule 82). Test mode moves no real
  money (s211); no fee for it was read. Phase: the Razorpay adapter's pocket.
- **Razorpay live mode:** only after account activation (s208); what activation asks (KYC) is not documented on the page read (s398,
  s400); its cost (Razorpay's fees) was not read, so it is unknown. Phase: before the first real payment, the owner's call
  (CLAUDE.md:104).
- **Google Play Console:** the account, "a US$25 one-time registration fee" (s84,
  https://support.google.com/googleplay/android-developer/answer/6112435, no page date shown); its payments profile (one already set
  up links itself, s78); the final package name (OA-04); the app on an internal testing track; the in-app products and subscriptions
  made in the console. Phase: P020 onward (OA-05).
- **License testers:** Gmail accounts named as license testers, since a test purchase charges real money to anyone else (s106,
  s108); no fee. Phase: the Play adapter's pocket.
- **Server-side checks:** real-time developer notifications through Pub/Sub in the owner's own Google Cloud project (s133), and a
  service account for the Play Developer API; their costs are not documented in the reads, so the fold names them as unknown. Phase:
  the Play adapter's pocket.

India's alternative billing is not a visit item (ruling Q2 A). If it is chosen later, its eligibility (s56), a fee 4% lower (s54)
and reporting within 24 hours (s64) are the start, and its enrolment steps are read then.

## Requirements

- **R1. The purchase table.** Every row answered in the format above. *Success:* no empty answer cell; each answer has a
  `sources.txt` line that holds the quoted words.
- **R2. Play's reads (T002).** What Play Billing must cover (digital goods, subscriptions, in-app currency, tips); its exceptions
  (physical goods, real-world or one-to-one services); India's alternative and user choice billing, the fee and who may enrol; what
  the app may show or link about other prices; Play's service fee; license testing (who, what is charged); purchase verification,
  acknowledgement and real-time notifications. *Success:* each a quote or "not documented" with the pages searched.
- **R3. Razorpay's reads (T002).** Test mode (keys, test cards and UPI, KYC first or not); Orders; payment signature verification;
  webhook signature (header, algorithm); the paid, failed and refunded events; Refunds; Subscriptions or UPI AutoPay; activation
  for live mode. *Success:* as R2.
- **R4. The double's design.** The interface, states, events, never-rules and builder above, completed from R2 and R3. *Success:*
  every event of the bullet list is reachable from a scripted token; every interface call names the documented provider step it
  stands in for, or is labelled inferred.
- **R5. Visit items.** Exact text for OA-05: each item with its steps, cost and the phase that needs it. *Success:* no item asks
  an agent to act; every price has a link and read date.
- **R6. The entry.** D-227 or the next free id at the fold: the route of each kind and the double's design. *Success:* Options,
  Choice, Reason and Undo (swap the capability file, D-186); every fact links its page with the read date (D-195 labels, :725).
- **R7. Labels, hygiene, report.** Labels measured, documented, inferred, legacy (D-195); `evidence/P001-A.P/sources.txt` in
  `evidence/P001-A.N/sources.txt`'s format; no account, key or provider call; no scratch path, UUID or secret committed. P's
  section in `reports/P001-A.md` (at most 5 lines), a report line of at most 160 characters (D-177), the Hinglish restatement and
  the `HANDOFF.md` line, as exact text for the fold. *Success:* `bash scripts/secret-scan.sh specs/P001-A.P evidence/P001-A.P` clean.

## Out of scope and must not

No code, SDK, account, key or call to Razorpay or Google; no change to `OWNER-ACTIONS.md` before the fold pastes T005's text (Rule
86). The double, the capability files and their tests are P021's; payouts are P047's; going live is the owner's (17:172;
P100.md:32). No legal or tax reading: the opinions of 17:132-135 are the owner's lawyer's and CA's.

## Tests

None: a doc pocket (CLAUDE.md section 4; D-167).

## How success is measured

A reviewer re-runs each command in `sources.txt` and gets the same quotes, except where a page changed after the read date; every
row of the table has an answer with its line; the double's every event and never-rule is in the design; the entry's routes follow
from cited facts, with its undo.

## Assumptions

Policy pages as read at T002; Play's rules can change, and the newer read wins. The blueprint is a draft until the owner's PDFs
(17:1); a new purchase kind there adds a row and a re-read. Prices and commission are the owner's (14:288-289).

## Open questions (each with a default, Rule 14)

- **Q1. Are digital products, courses and live classes paid in credits or in rupees?** A: credits only, so each one-time digital
  purchase in the app is a credit pack (row 1); B: rupees, each item its own Play product or Razorpay order; C: both. Default A
  (17:122 spends credits on "unlocks of digital Works").
- **Q2. If Play allows a choice in India, what does the app offer?** A: Play Billing alone in the app until reporting, margin and
  reversals pass (the guide's ED03 ruling, P021.md:76); B: Play Billing plus Razorpay as user choice from the start; C: no in-app
  sale of digital goods, the web only. Default A.
- **Q3. One double or two?** A: one per capability file (payments, store billing), sharing one table of scripted outcomes; B: one
  double behind both; C: Razorpay only, with Play tested only by license testing. Default A (D-186: one file per capability).

The head's rulings on the aim (13 Dec 2026): Q1 A, Q2 A and Q3 A, the defaults. T003 checks Q2's A against the reads: if
Google's own pages forbid Play Billing alone for a row, that row's answer wins and the ruling is reopened at the fold.
