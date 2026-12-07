# Tribe: the final 100-phase plan (from the TRY books, E3, 2026-12-07)

> - **Source:** the four TRY books (`../sources/books/`).
>   - ED03 supplies the 111 features and their 8-week order.
>   - V3 supplies 180 design units, 36 adversarial build steps and 8 weekly reviews, folded into the matching phases.
> - **Rules:** `README.md` (the owner's golden rules, verbatim).
> - **Pockets:** every phase has at least 26 (A–Z). A two-feature phase has 52 (1A–1Z, then 2A–2Z), built strictly one feature after the other.
> - **Order:** a wave starts only when the previous wave's gate passes. A phase starts only when the features in its 'Build after' list are proven.
>   - The order follows ED03 p947–955, with three safety moves taken from V3 (D-128):
>     - audit G16 comes right after A02;
>     - product switches (V3 Step 06) come in W2;
>     - urgent escalation G03 and minors response G08 come in W5, before any real learner is invited.
> - **Products stay closed until they pass:** classes, then micro-drama, then fan club, each behind its own switch (G19), which is off by default.

| Phase | Wave | Kind | What | Pockets |
|---|---|---|---|---|
| [P001](phases/P001.md) | W0 Foundation | foundation | Preview proof and a safe freeze (POC) | 26 |
| [P002](phases/P002.md) | W0 Foundation | foundation | Monorepo, contracts and errors | 26 |
| [P003](phases/P003.md) | W0 Foundation | foundation | Database spine: roles, forced RLS, pool discipline, migrations | 26 |
| [P004](phases/P004.md) | W0 Foundation | foundation | Command spine: idempotency, outbox, worker, provider inbox, clock | 26 |
| [P005](phases/P005.md) | W0 Foundation | foundation | Test and evidence spine | 26 |
| [P006](phases/P006.md) | W0 Foundation | foundation | Android app shell: account partitions, five screen states, Hindi and English, accessibility | 26 |
| [P007](phases/P007.md) | W1 Accounts and the first video | feature | A02 Sign-up and account recovery | 26 |
| [P008](phases/P008.md) | W1 Accounts and the first video | feature | G16 Audit history and accountability | 26 |
| [P009](phases/P009.md) | W1 Accounts and the first video | feature | A03 Age and pilot eligibility | 26 |
| [P010](phases/P010.md) | W1 Accounts and the first video | feature | A04 Profile identity and handles + A06 Public profile and privacy controls | 52 |
| [P011](phases/P011.md) | W1 Accounts and the first video | feature | A05 Switching on professional mode | 26 |
| [P012](phases/P012.md) | W1 Accounts and the first video | feature | B01 Creation menu and drafts | 26 |
| [P013](phases/P013.md) | W1 Accounts and the first video | feature | B04 Resumable media uploads | 26 |
| [P014](phases/P014.md) | W1 Accounts and the first video | feature | B05 Reels and short videos | 26 |
| [P015](phases/P015.md) | W1 Accounts and the first video | feature | B07 Media inspection and quarantine | 26 |
| [P016](phases/P016.md) | W1 Accounts and the first video | feature | B08 Video conversion and packaging | 26 |
| [P017](phases/P017.md) | W1 Accounts and the first video | feature | B09 Adaptive playback and orientation | 26 |
| [P018](phases/P018.md) | W1 Accounts and the first video | feature | G14 Device and session controls | 26 |
| [P019](phases/P019.md) | W1 Accounts and the first video | gate | Wave 1 gate | 26 |
| [P020](phases/P020.md) | W2 The paywall and the ledger | feature | C01 Permission to earn + C02 Price catalogue and quotes | 52 |
| [P021](phases/P021.md) | W2 The paywall and the ledger | feature | C04 Checkout by channel | 26 |
| [P022](phases/P022.md) | W2 The paywall and the ledger | feature | C06 Access grants and locked media | 26 |
| [P023](phases/P023.md) | W2 The paywall and the ledger | feature | C05 Receipts and restoring purchases | 26 |
| [P024](phases/P024.md) | W2 The paywall and the ledger | feature | C08 Creator money and payables | 26 |
| [P025](phases/P025.md) | W2 The paywall and the ledger | feature | C12 Payment reconciliation | 26 |
| [P026](phases/P026.md) | W2 The paywall and the ledger | feature | B13 Scheduling and publishing | 26 |
| [P027](phases/P027.md) | W2 The paywall and the ledger | feature | B11 Covers and discovery previews + A01 Guest discovery | 52 |
| [P028](phases/P028.md) | W2 The paywall and the ledger | feature | G23 Release and regression checks | 26 |
| [P029](phases/P029.md) | W2 The paywall and the ledger | gate | Wave 2 gate | 26 |
| [P030](phases/P030.md) | W3 Classes: a recorded course | feature | G10 Privacy choices and consent + G09 Blocking across surfaces | 52 |
| [P031](phases/P031.md) | W3 Classes: a recorded course | feature | D03 Proposing and publishing a class | 26 |
| [P032](phases/P032.md) | W3 Classes: a recorded course | feature | D02 Instructor profiles and evidence + D18 Teaching resources and downloads | 52 |
| [P033](phases/P033.md) | W3 Classes: a recorded course | feature | D04 Curriculum and mobile micro-lessons | 26 |
| [P034](phases/P034.md) | W3 Classes: a recorded course | feature | D07 Free and paid enrolment | 26 |
| [P035](phases/P035.md) | W3 Classes: a recorded course | feature | B10 Captions and transcripts + B06 Long vertical and horizontal video | 52 |
| [P036](phases/P036.md) | W3 Classes: a recorded course | feature | A07 Home navigation and return paths + A10 Notifications and quiet hours | 52 |
| [P037](phases/P037.md) | W3 Classes: a recorded course | gate | Wave 3 gate | 26 |
| [P038](phases/P038.md) | W4 Classes: live batches | feature | D05 Batches and timetables | 26 |
| [P039](phases/P039.md) | W4 Classes: live batches | feature | D06 Seat inventory and fair waitlists | 26 |
| [P040](phases/P040.md) | W4 Classes: live batches | feature | D08 Reminders and calendar export + D09 Classroom equipment checks | 52 |
| [P041](phases/P041.md) | W4 Classes: live batches | feature | D10 Small interactive classrooms | 26 |
| [P042](phases/P042.md) | W4 Classes: live batches | feature | D12 Questions and hand-raising + D13 Screen sharing and a teaching board | 52 |
| [P043](phases/P043.md) | W4 Classes: live batches | feature | D14 Live classroom moderation + D15 Weak connections and rejoining | 52 |
| [P044](phases/P044.md) | W4 Classes: live batches | feature | D16 Recording choices and consent + D17 Class replay and mobile chapters | 52 |
| [P045](phases/P045.md) | W4 Classes: live batches | feature | D21 Attendance and course completion | 26 |
| [P046](phases/P046.md) | W4 Classes: live batches | gate | Wave 4 gate | 26 |
| [P047](phases/P047.md) | W5 Money out, money back, and the reviewers | feature | C09 Payout holds and disbursement | 26 |
| [P048](phases/P048.md) | W5 Money out, money back, and the reviewers | feature | C10 Refunds and affected rights | 26 |
| [P049](phases/P049.md) | W5 Money out, money back, and the reviewers | feature | C11 Disputes and chargebacks + C15 Financial support and corrections | 52 |
| [P050](phases/P050.md) | W5 Money out, money back, and the reviewers | feature | C13 Creator statements and fees + C14 Spending limits and voluntary pauses | 52 |
| [P051](phases/P051.md) | W5 Money out, money back, and the reviewers | feature | D23 Cancellations and make-up classes | 26 |
| [P052](phases/P052.md) | W5 Money out, money back, and the reviewers | feature | G15 Administrator and reviewer access | 26 |
| [P053](phases/P053.md) | W5 Money out, money back, and the reviewers | feature | G01 Community rules in practice + G17 Help centre and support tickets | 52 |
| [P054](phases/P054.md) | W5 Money out, money back, and the reviewers | feature | G02 Reporting and evidence | 26 |
| [P055](phases/P055.md) | W5 Money out, money back, and the reviewers | feature | G04 Multilingual review and moderation + G05 Creator notices and appeals | 52 |
| [P056](phases/P056.md) | W5 Money out, money back, and the reviewers | feature | G03 Urgent escalation and response + G08 Minors and exploitation response | 52 |
| [P057](phases/P057.md) | W5 Money out, money back, and the reviewers | gate | Wave 5 gate | 26 |
| [P058](phases/P058.md) | W6 Micro-drama | feature | E01 Creating a drama series + E02 Seasons, episodes and bonus material | 52 |
| [P059](phases/P059.md) | W6 Micro-drama | feature | B12 Music permission and attribution + E08 Series review before release | 52 |
| [P060](phases/P060.md) | W6 Micro-drama | feature | C03 One-time sales and season passes | 26 |
| [P061](phases/P061.md) | W6 Micro-drama | feature | E05 Episode samples and paid boundaries | 26 |
| [P062](phases/P062.md) | W6 Micro-drama | feature | E03 Continue watching and next episode + E07 The vertical episode player | 52 |
| [P063](phases/P063.md) | W6 Micro-drama | feature | E06 The series page and trailer + E04 Release calendars and spoiler controls | 52 |
| [P064](phases/P064.md) | W6 Micro-drama | feature | E09 The house series as the free hook + E10 From an episode to a class | 52 |
| [P065](phases/P065.md) | W6 Micro-drama | feature | E11 Series insight: completion and unlocks | 26 |
| [P066](phases/P066.md) | W6 Micro-drama | gate | Wave 6 gate | 26 |
| [P067](phases/P067.md) | W7 Fan club | feature | D11 Large broadcasts and the live stage | 26 |
| [P068](phases/P068.md) | W7 Fan club | feature | F01 Creator memberships and tiers + F09 Fan club content rules and review | 52 |
| [P069](phases/P069.md) | W7 Fan club | feature | C07 Renewal, pause and cancellation | 26 |
| [P070](phases/P070.md) | W7 Fan club | feature | F03 The fan club page and joining | 26 |
| [P071](phases/P071.md) | W7 Fan club | feature | B03 Photographs and carousels + F04 Members-only posts and videos | 52 |
| [P072](phases/P072.md) | W7 Fan club | feature | F05 Paid single videos | 26 |
| [P073](phases/P073.md) | W7 Fan club | feature | F07 The benefits calendar + F06 Members' live | 52 |
| [P074](phases/P074.md) | W7 Fan club | feature | F08 Comments and creator broadcasts + F02 Members-only creator channels | 52 |
| [P075](phases/P075.md) | W7 Fan club | feature | F10 Fan club insight: joins, churn and | 26 |
| [P076](phases/P076.md) | W7 Fan club | gate | Wave 7 gate | 26 |
| [P077](phases/P077.md) | W8 Safety, privacy and release | feature | G06 Copyright and takedowns | 26 |
| [P078](phases/P078.md) | W8 Safety, privacy and release | feature | G07 Impersonation and synthetic media | 26 |
| [P079](phases/P079.md) | W8 Safety, privacy and release | feature | G24 Targeted harassment and ragging | 26 |
| [P080](phases/P080.md) | W8 Safety, privacy and release | feature | G11 Access, export and correction + G12 Deletion, retention and legal holds | 52 |
| [P081](phases/P081.md) | W8 Safety, privacy and release | feature | G13 Account takeover response | 26 |
| [P082](phases/P082.md) | W8 Safety, privacy and release | feature | G18 Measuring outcomes | 26 |
| [P083](phases/P083.md) | W8 Safety, privacy and release | feature | G19 Experiments and emergency controls | 26 |
| [P084](phases/P084.md) | W8 Safety, privacy and release | feature | G20 High-traffic release readiness | 26 |
| [P085](phases/P085.md) | W8 Safety, privacy and release | feature | G21 Incident communication and service + G22 Backup and recovery | 52 |
| [P086](phases/P086.md) | W8 Safety, privacy and release | gate | Wave 8 gate and the public-launch gate rehearsal | 26 |
| [P087](phases/P087.md) | W9 The finish list | feature | A08 Search across creators, classes and | 26 |
| [P088](phases/P088.md) | W9 The finish list | feature | A09 Private saves and collections | 26 |
| [P089](phases/P089.md) | W9 The finish list | feature | A11 Accessibility and interface language | 26 |
| [P090](phases/P090.md) | W9 The finish list | feature | A12 Limited data and offline use | 26 |
| [P091](phases/P091.md) | W9 The finish list | feature | B02 Camera and recording permissions | 26 |
| [P092](phases/P092.md) | W9 The finish list | feature | B14 Corrections, editions and deletion | 26 |
| [P093](phases/P093.md) | W9 The finish list | feature | B15 Creator studio and audience insight | 26 |
| [P094](phases/P094.md) | W9 The finish list | feature | D01 Ask a peer to teach | 26 |
| [P095](phases/P095.md) | W9 The finish list | feature | D19 Assignments and private submissions | 26 |
| [P096](phases/P096.md) | W9 The finish list | feature | D20 Peer feedback and practice quizzes | 26 |
| [P097](phases/P097.md) | W9 The finish list | feature | D22 Office hours and short mentoring | 26 |
| [P098](phases/P098.md) | W9 The finish list | feature | D24 Class reviews and learning outcomes | 26 |
| [P099](phases/P099.md) | W9 The finish list | gate | Wave 9 gate: the finish list | 26 |
| [P100](phases/P100.md) | Launch | launch | Launch readiness: Android release candidate and the owner's go/no-go | 26 |

**Totals:**
- 100 phases;
- 111 features (every ED03 feature, exactly once);
- 180 V3 units and 36 V3 steps mapped;
- **3302 pockets** in all.
