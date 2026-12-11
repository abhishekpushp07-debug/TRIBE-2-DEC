# Crosswalk: guide phases, ChatGPT units (set G) and Claude features (set C)

Use this to go from a guide phase, a set C feature or a set G unit to the exact book pages in one lookup, for example `grep -n 'B04' docs/books/CROSSWALK.md`.

- **Set G** (`docs/books/gpt/`): 180 units. Each unit is on the same 5 pages in the Mission book and the Engineering book.
- **Set C** (`docs/books/claude/`): 111 features. Each feature is on the same 8 pages in the Product book and the Engineering book.
- **Page numbers** are the printed ones in each page's footer ("055 / 1000"). They equal the PDF page numbers, so `pdftotext -f 55 -l 62` reads A02.
- **Names:** the guide calls set C "ED03" and set G "V3". Set C features G01-G24 are not set G units.

Three parts: guide phases to pages (the guide's own pairing), set G units to set C features (a word match), and the pages outside the units and features.

## Guide phases to pages

One row per set C feature, in the guide's build order, and one row per phase with no feature. Source: the **Source** and **V3** lines of each phase file in `memory/product/TRIBE-BUILD-GUIDE/phases/`; every range was checked in the PDFs on 9 Dec 2026.
- **Set C pages** are in both set C books. A **lifecycle** page (the allowed moves of one stored state) is in the Engineering book only.
- **Set G units** and **steps** are on the same pages in both set G books. Step NN is on page 940 + NN.
- **Eng.** means that set's Engineering book: front and back matter differ between the two books of a set.
- Every feature phase also cites set G Eng. 011 (a late-response test on Android) and Eng. 040 (an approval file for a new dependency).

| Phase | Feature (set C) or phase | Set C pages | Set G units (pages) | Set G steps (page) |
|---|---|---|---|---|
| P001 | Foundation: preview proof and a safe freeze | none | none |  |
| P002 | Foundation: monorepo, contracts and errors | none | none |  |
| P003 | Foundation: database spine | Eng. 027-031; G22 (923-930) | Eng. 006 | Step 04 (944) |
| P004 | Foundation: command spine | Eng. 028-029 | Eng. 007 |  |
| P005 | Foundation: test and evidence spine | Eng. 023-026, 041-042 | Eng. 011, 985-986 |  |
| P006 | Foundation: Android app shell and Galaxy Glass | none | Eng. 011; S18 (126-130) |  |
| P007 | A02 Sign-up and account recovery | 055-062 | S13 (101-105), S24 (156-160) | Step 02 (942) |
| P008 | G16 Audit history and accountability | 875-882 | T33 (926-930) | Step 04 (944) |
| P009 | A03 Age and pilot eligibility | 063-070 | S14 (106-110) | Step 02 (942) |
| P010 | A04 Profile identity and handles | 071-078 | S15 (111-115) |  |
| P010 | A06 Public profile and privacy controls | 087-094 | S17 (121-125) |  |
| P011 | A05 Switching on professional mode | 079-086 | S16 (116-120), S01 (041-045), S08 (076-080) | Step 05 (945) |
| P012 | B01 Creation menu and drafts | 145-152 | V13 (226-230) | Step 07 (947) |
| P013 | B04 Resumable media uploads | 169-176; lifecycle Eng. 962-963 | V15 (236-240), V08 (201-205) | Step 08 (948) |
| P014 | B05 Reels and short videos | 177-184 | V16 (241-245), S02 (046-050) | Step 07 (947) |
| P015 | B07 Media inspection and quarantine | 193-200 | V18 (251-255) | Step 09 (949) |
| P016 | B08 Video conversion and packaging | 201-208; lifecycle Eng. 964 | V19 (256-260), V09 (206-210), V01 (166-170) | Step 09 (949) |
| P017 | B09 Adaptive playback and orientation | 209-216 | V20 (261-265), V02 (171-175) | Step 11 (951), Step 12 (952) |
| P018 | G14 Device and session controls | 859-866 | S25 (161-165) | Step 03 (943) |
| P019 | Wave 1 gate: proves P007-P018 | 947 (build plan, week 1); Eng. 994-995 (release gates) | Eng. 977 (week 1 review), 019 (switch drill), 995 (restore drill), 996 (decision record) |  |
| P020 | C01 Permission to earn | 267-274 | T11 (816-820), T01 (766-770) | Step 21 (961) |
| P020 | C02 Price catalogue and quotes | 275-282 | T12 (821-825), L02 (296-300) | Step 22 (962) |
| P021 | C04 Checkout by channel | 291-298; lifecycle Eng. 956 | T13 (826-830), T02 (771-775) | Step 24 (964), Step 25 (965) |
| P022 | C06 Access grants and locked media | 307-314; lifecycle Eng. 957 | T15 (836-840), S04 (056-060), S06 (066-070) | Step 11 (951), Step 26 (966) |
| P023 | C05 Receipts and restoring purchases | 299-306 | T14 (831-835), S05 (061-065) | Step 27 (967) |
| P024 | C08 Creator money and payables | 323-330 | T16 (841-845), M10 (686-690) | Step 26 (966) |
| P025 | C12 Payment reconciliation | 355-362 | T20 (861-865), T05 (786-790) | Step 25 (965), Step 29 (969) |
| P026 | B13 Scheduling and publishing | 241-248; lifecycle Eng. 965 | V24 (281-285) | Step 10 (950) |
| P027 | B11 Covers and discovery previews | 225-232 | V22 (271-275), V06 (191-195) |  |
| P027 | A01 Guest discovery | 047-054 | S12 (096-100) | Step 01 (941) |
| P028 | G23 Release and regression checks | 931-938 | T35 (936-940), S11 (091-095) | Step 32 (972) |
| P029 | Wave 2 gate: proves P020-P028 | 948 (build plan, week 2); Eng. 994-995 (release gates) | Eng. 978 (week 2 review), 019 (switch drill), 995 (restore drill), 996 (decision record) |  |
| P030 | G10 Privacy choices and consent | 827-834 | T30 (911-915) |  |
| P030 | G09 Blocking across surfaces | 819-826 | T23 (876-880), S06 (066-070) | Step 20 (960) |
| P031 | D03 Proposing and publishing a class | 405-412 | L19 (381-385), L01 (291-295) | Step 13 (953) |
| P032 | D02 Instructor profiles and evidence | 397-404 | L18 (376-380) |  |
| P032 | D18 Teaching resources and downloads | 525-532 | L34 (456-460) |  |
| P033 | D04 Curriculum and mobile micro-lessons | 413-420 | L20 (386-390), L03 (301-305) | Step 13 (953) |
| P034 | D07 Free and paid enrolment | 437-444; lifecycle Eng. 967 | L23 (401-405) | Step 15 (955), Step 23 (963) |
| P035 | B10 Captions and transcripts | 217-224 | V21 (266-270), V07 (196-200) |  |
| P035 | B06 Long vertical and horizontal video | 185-192 | V17 (246-250) |  |
| P036 | A07 Home navigation and return paths | 095-102 | S18 (126-130) |  |
| P036 | A10 Notifications and quiet hours | 119-126 | S21 (141-145) |  |
| P037 | Wave 3 gate: proves P030-P036 | 949 (build plan, week 3); Eng. 994-995 (release gates) | Eng. 979 (week 3 review), 019 (switch drill), 995 (restore drill), 996 (decision record) |  |
| P038 | D05 Batches and timetables | 421-428; lifecycle Eng. 968 | L21 (391-395), L04 (306-310) | Step 14 (954) |
| P039 | D06 Seat inventory and fair waitlists | 429-436; lifecycle Eng. 966 | L22 (396-400) | Step 15 (955), Step 23 (963) |
| P040 | D08 Reminders and calendar export | 445-452 | L24 (406-410) |  |
| P040 | D09 Classroom equipment checks | 453-460 | L25 (411-415) | Step 16 (956) |
| P041 | D10 Small interactive classrooms | 461-468 | L26 (416-420), V03 (176-180) | Step 16 (956) |
| P042 | D12 Questions and hand-raising | 477-484 | L28 (426-430) | Step 17 (957) |
| P042 | D13 Screen sharing and a teaching board | 485-492 | L29 (431-435) |  |
| P043 | D14 Live classroom moderation | 493-500 | L30 (436-440) | Step 17 (957) |
| P043 | D15 Weak connections and rejoining | 501-508 | L31 (441-445), V11 (216-220) | Step 17 (957) |
| P044 | D16 Recording choices and consent | 509-516; lifecycle Eng. 969 | L32 (446-450), V05 (186-190) | Step 18 (958) |
| P044 | D17 Class replay and mobile chapters | 517-524 | L33 (451-455) | Step 18 (958) |
| P045 | D21 Attendance and course completion | 549-556 | L37 (471-475) | Step 19 (959), Step 31 (971) |
| P046 | Wave 4 gate: proves P038-P045 | 950 (build plan, week 4); Eng. 994-995 (release gates) | Eng. 980 (week 4 review), 019 (switch drill), 995 (restore drill), 996 (decision record) |  |
| P047 | C09 Payout holds and disbursement | 331-338; lifecycle Eng. 959 | T17 (846-850), T09 (806-810) | Step 29 (969) |
| P048 | C10 Refunds and affected rights | 339-346; lifecycle Eng. 960 | T18 (851-855), T08 (801-805) | Step 28 (968) |
| P049 | C11 Disputes and chargebacks | 347-354; lifecycle Eng. 961 | T19 (856-860), T08 (801-805) |  |
| P049 | C15 Financial support and corrections | 379-386 | T22 (871-875) |  |
| P050 | C13 Creator statements and fees | 363-370 | T21 (866-870), T03 (776-780) |  |
| P050 | C14 Spending limits and voluntary pauses | 371-378 | T03 (776-780) |  |
| P051 | D23 Cancellations and make-up classes | 565-572 | L39 (481-485) | Step 28 (968), Step 31 (971) |
| P052 | G15 Administrator and reviewer access | 867-874 | T32 (921-925) | Step 04 (944) |
| P053 | G01 Community rules in practice | 755-762 | T23 (876-880) |  |
| P053 | G17 Help centre and support tickets | 883-890 | T22 (871-875), T24 (881-885) |  |
| P054 | G02 Reporting and evidence | 763-770; lifecycle Eng. 974 | T24 (881-885) | Step 20 (960) |
| P055 | G04 Multilingual review and moderation | 779-786 | T24 (881-885), S22 (146-150) |  |
| P055 | G05 Creator notices and appeals | 787-794; lifecycle Eng. 975 | T26 (891-895) |  |
| P056 | G03 Urgent escalation and response | 771-778 | T25 (886-890) | Step 20 (960) |
| P056 | G08 Minors and exploitation response | 811-818 | T29 (906-910) |  |
| P057 | Wave 5 gate: proves P047-P056 | 951 (build plan, week 5); Eng. 994-995 (release gates) | Eng. 981 (week 5 review), 019 (switch drill), 995 (restore drill), 996 (decision record) |  |
| P058 | E01 Creating a drama series | 583-590 | R19 (581-585), R05 (511-515) |  |
| P058 | E02 Seasons, episodes and bonus material | 591-598 | R20 (586-590), R11 (541-545) |  |
| P059 | B12 Music permission and attribution | 233-240 | V23 (276-280) |  |
| P059 | E08 Series review before release | 639-646; lifecycle Eng. 970 | R04 (506-510), R17 (571-575), R07 (521-525) |  |
| P060 | C03 One-time sales and season passes | 283-290 | R24 (606-610), R14 (556-560), M11 (691-695) | Step 35 (975) |
| P061 | E05 Episode samples and paid boundaries | 615-622 | R23 (601-605), R14 (556-560) | Step 33 (973), Step 35 (975) |
| P062 | E03 Continue watching and next episode | 599-606 | R21 (591-595) |  |
| P062 | E07 The vertical episode player | 631-638 | R08 (526-530), R02 (496-500) |  |
| P063 | E06 The series page and trailer | 623-630 | R12 (546-550), R01 (491-495) |  |
| P063 | E04 Release calendars and spoiler controls | 607-614; lifecycle Eng. 971 | R22 (596-600), R13 (551-555) |  |
| P064 | E09 The house series as the free hook | 647-654 | R09 (531-535), R25 (611-615) | Step 33 (973) |
| P064 | E10 From an episode to a class | 655-662 | S09 (081-085) | Step 34 (974) |
| P065 | E11 Series insight: completion and unlocks | 663-670 | R18 (576-580) |  |
| P066 | Wave 6 gate: proves P058-P065 | 952 (build plan, week 6); Eng. 994-995 (release gates) | Eng. 982 (week 6 review), 019 (switch drill), 995 (restore drill), 996 (decision record) |  |
| P067 | D11 Large broadcasts and the live stage | 469-476 | L27 (421-425), V03 (176-180) |  |
| P068 | F01 Creator memberships and tiers | 673-680 | M19 (731-735), M10 (686-690) | Step 36 (976) |
| P068 | F09 Fan club content rules and review | 737-744; lifecycle Eng. 973 | M15 (711-715), T23 (876-880) |  |
| P069 | C07 Renewal, pause and cancellation | 315-322; lifecycle Eng. 958 | M20 (736-740), M13 (701-705), T07 (796-800) | Step 36 (976) |
| P070 | F03 The fan club page and joining | 689-696 | M01 (641-645), M12 (696-700) |  |
| P071 | B03 Photographs and carousels | 161-168 | M22 (746-750) |  |
| P071 | F04 Members-only posts and videos | 697-704 | M02 (646-650), M04 (656-660) |  |
| P072 | F05 Paid single videos | 705-712 | M03 (651-655), M09 (681-685) |  |
| P073 | F07 The benefits calendar | 721-728 | M05 (661-665), M14 (706-710) |  |
| P073 | F06 Members' live | 713-720; lifecycle Eng. 972 | M07 (671-675), M08 (676-680) |  |
| P074 | F08 Comments and creator broadcasts | 729-736 | M15 (711-715) |  |
| P074 | F02 Members-only creator channels | 681-688 | M21 (741-745) |  |
| P075 | F10 Fan club insight: joins, churn and earnings | 745-752 | M16 (716-720), M17 (721-725) |  |
| P076 | Wave 7 gate: proves P067-P075 | 953 (build plan, week 7); Eng. 994-995 (release gates) | Eng. 983 (week 7 review), 019 (switch drill), 995 (restore drill), 996 (decision record) |  |
| P077 | G06 Copyright and takedowns | 795-802 | T27 (896-900) |  |
| P078 | G07 Impersonation and synthetic media | 803-810 | T28 (901-905) |  |
| P079 | G24 Targeted harassment and ragging | 939-946 | T23 (876-880), M15 (711-715) |  |
| P080 | G11 Access, export and correction | 835-842 | T30 (911-915), T15 (836-840) |  |
| P080 | G12 Deletion, retention and legal holds | 843-850 | T31 (916-920) |  |
| P081 | G13 Account takeover response | 851-858 | S24 (156-160) |  |
| P082 | G18 Measuring outcomes | 891-898 | V12 (221-225), M17 (721-725) | Step 31 (971) |
| P083 | G19 Experiments and emergency controls | 899-906 | S07 (071-075), T10 (811-815) | Step 06 (946) |
| P084 | G20 High-traffic release readiness | 907-914 | V10 (211-215), V12 (221-225) |  |
| P085 | G21 Incident communication and service continuity | 915-922 | T10 (811-815), V11 (216-220) |  |
| P085 | G22 Backup and recovery | 923-930 | T34 (931-935), T31 (916-920) | Step 30 (970) |
| P086 | Wave 8 gate: proves P077-P085 | 954 (build plan, week 8); Eng. 994-995 (release gates) | Eng. 984 (week 8 review), 019 (switch drill), 995 (restore drill), 996 (decision record) |  |
| P087 | A08 Search across creators, classes and series | 103-110 | S19 (131-135) |  |
| P088 | A09 Private saves and collections | 111-118 | S20 (136-140) |  |
| P089 | A11 Accessibility and interface language | 127-134 | S22 (146-150) | Step 12 (952) |
| P090 | A12 Limited data and offline use | 135-142 | S23 (151-155) |  |
| P091 | B02 Camera and recording permissions | 153-160 | V14 (231-235) |  |
| P092 | B14 Corrections, editions and deletion | 249-256 | V25 (286-290) |  |
| P093 | B15 Creator studio and audience insight | 257-264 | M25 (761-765), S10 (086-090) |  |
| P094 | D01 Ask a peer to teach | 389-396 | L17 (371-375) |  |
| P095 | D19 Assignments and private submissions | 533-540 | L35 (461-465) | Step 19 (959) |
| P096 | D20 Peer feedback and practice quizzes | 541-548 | L36 (466-470) |  |
| P097 | D22 Office hours and short mentoring sessions | 557-564 | L38 (476-480) |  |
| P098 | D24 Class reviews and learning outcomes | 573-580 | L40 (486-490) |  |
| P099 | Wave 9 gate: proves P087-P098 | 955 (build plan, finish list); Eng. 994-995 (release gates) | Eng. 019 (switch drill), 995 (restore drill), 996 (decision record) |  |
| P100 | Launch readiness | Eng. 995; G20 (907-914), G21 (915-922) | Eng. 995-996 |  |

## Set G units to set C features

**How the match was made:** by comparing the words on each unit's pages with each feature's pages. It is a reading aid, not a ruling.
- **strong:** clearly the same topic.
- **check:** related, but check both books.
- **weak:** the closest pages found, but the topic may differ.

Always read both, and decide from the text.


## Shared engine

| Unit | Title | Pages (G) | Closest features (C) | Match |
|---|---|---|---|---|
| S01 | One studio across three products | 041-045 | A04 Profile identity and handles (p. 071-078); C03 One-time sales and season passes (p. 283-290) | weak |
| S02 | Collections and editions | 046-050 | D04 Curriculum and mobile micro-lessons (p. 413-420); A09 Private saves and collections (p. 111-118) | weak |
| S03 | The offer is a promise | 051-055 | C02 Price catalogue and quotes (p. 275-282); C04 Checkout by channel (p. 291-298) | weak |
| S04 | Independent rights to the same work | 056-060 | C07 Renewal, pause and cancellation (p. 315-322); C06 Access grants and locked media (p. 307-314) | weak |
| S05 | A purchase library that survives a device change | 061-065 | C05 Receipts and restoring purchases (p. 299-306); D04 Curriculum and mobile micro-lessons (p. 413-420) | weak |
| S06 | When permission changes during playback | 066-070 | B14 Corrections, editions and deletion (p. 249-256); B12 Music permission and attribution (p. 233-240) | weak |
| S07 | Open one product at a time | 071-075 | G19 Experiments and emergency controls (p. 899-906); C04 Checkout by channel (p. 291-298) | weak |
| S08 | The assistant who only needs one lesson | 076-080 | D14 Live classroom moderation (p. 493-500); D10 Small interactive classrooms (p. 461-468) | weak |
| S09 | Reuse a moment without leaking the source | 081-085 | D17 Class replay and mobile chapters (p. 517-524); E05 Episode samples and paid boundaries (p. 615-622) | weak |
| S10 | A creator dashboard that earns trust | 086-090 | G18 Measuring outcomes (p. 891-898); B15 Creator studio and audience insight (p. 257-264) | weak |
| S11 | Proof that the next launch leaves the last one intact | 091-095 | G23 Release and regression checks (p. 931-938); G01 Community rules in practice (p. 755-762) | weak |
| S12 | A guest’s first minute | 096-100 | A01 Guest discovery (p. 047-054) | strong |
| S13 | Sign-in and account recovery | 101-105 | A02 Sign-up and account recovery (p. 055-062) | strong |
| S14 | Adult eligibility and appeal | 106-110 | A03 Age and pilot eligibility (p. 063-070) | strong |
| S15 | Creator names and handles | 111-115 | A04 Profile identity and handles (p. 071-078) | strong |
| S16 | Creator mode and seller status | 116-120 | A05 Switching on professional mode (p. 079-086) | strong |
| S17 | The public profile boundary | 121-125 | A06 Public profile and privacy controls (p. 087-094) | strong |
| S18 | Navigation and return paths | 126-130 | A07 Home navigation and return paths (p. 095-102) | strong |
| S19 | Search for a creator or title | 131-135 | A08 Search across creators, classes and series (p. 103-110) | strong |
| S20 | Private saves and collections | 136-140 | A09 Private saves and collections (p. 111-118) | strong |
| S21 | Reminders and quiet hours | 141-145 | A10 Notifications and quiet hours (p. 119-126) | strong |
| S22 | Accessible interfaces and languages | 146-150 | A11 Accessibility and interface language (p. 127-134) | strong |
| S23 | Weak data and offline use | 151-155 | A12 Limited data and offline use (p. 135-142) | strong |
| S24 | Account takeover and recovery | 156-160 | G13 Account takeover response (p. 851-858) | strong |
| S25 | Device and session controls | 161-165 | G14 Device and session controls (p. 859-866) | strong |

## Video and live

| Unit | Title | Pages (G) | Closest features (C) | Match |
|---|---|---|---|---|
| V01 | Picture quality by purpose | 166-170 | B06 Long vertical and horizontal video (p. 185-192); B11 Covers and discovery previews (p. 225-232) | weak |
| V02 | Playback on a limited data budget | 171-175 | B09 Adaptive playback and orientation (p. 209-216); B05 Reels and short videos (p. 177-184) | weak |
| V03 | The stage and the audience | 176-180 | D11 Large broadcasts and the live stage (p. 469-476); D10 Small interactive classrooms (p. 461-468) | check |
| V04 | Audio continuity and trustworthy live cues | 181-185 | D15 Weak connections and rejoining (p. 501-508); D09 Classroom equipment checks (p. 453-460) | weak |
| V05 | Recording choices and replay lineage | 186-190 | D16 Recording choices and consent (p. 509-516); D14 Live classroom moderation (p. 493-500) | weak |
| V06 | What a preview can accidentally reveal | 191-195 | E05 Episode samples and paid boundaries (p. 615-622); B09 Adaptive playback and orientation (p. 209-216) | weak |
| V07 | When captions change the meaning | 196-200 | B10 Captions and transcripts (p. 217-224); A11 Accessibility and interface language (p. 127-134) | weak |
| V08 | From finished upload to dependable release | 201-205 | B08 Video conversion and packaging (p. 201-208); B07 Media inspection and quarantine (p. 193-200) | weak |
| V09 | Choose a video supplier you can leave | 206-210 | B08 Video conversion and packaging (p. 201-208); B06 Long vertical and horizontal video (p. 185-192) | weak |
| V10 | Capacity comes in several currencies | 211-215 | G20 High-traffic release readiness (p. 907-914); D11 Large broadcasts and the live stage (p. 469-476) | weak |
| V11 | Recover a live promise after interruption | 216-220 | D15 Weak connections and rejoining (p. 501-508); D11 Large broadcasts and the live stage (p. 469-476) | weak |
| V12 | A playback scorecard the founder can trust | 221-225 | B09 Adaptive playback and orientation (p. 209-216); D15 Weak connections and rejoining (p. 501-508) | weak |
| V13 | Creation menu and drafts | 226-230 | B01 Creation menu and drafts (p. 145-152) | strong |
| V14 | Camera and recording permissions | 231-235 | B02 Camera and recording permissions (p. 153-160) | strong |
| V15 | Resumable media uploads | 236-240 | B04 Resumable media uploads (p. 169-176) | strong |
| V16 | Reels and short videos | 241-245 | B05 Reels and short videos (p. 177-184) | strong |
| V17 | Long vertical and horizontal video | 246-250 | B06 Long vertical and horizontal video (p. 185-192) | strong |
| V18 | Media inspection and quarantine | 251-255 | B07 Media inspection and quarantine (p. 193-200) | strong |
| V19 | Video conversion and packaging | 256-260 | B08 Video conversion and packaging (p. 201-208) | strong |
| V20 | Adaptive playback and orientation | 261-265 | B09 Adaptive playback and orientation (p. 209-216) | strong |
| V21 | Captions and transcripts | 266-270 | B10 Captions and transcripts (p. 217-224) | strong |
| V22 | Covers and discovery previews | 271-275 | B11 Covers and discovery previews (p. 225-232) | strong |
| V23 | Music permission and attribution | 276-280 | B12 Music permission and attribution (p. 233-240) | strong |
| V24 | Scheduling and publishing | 281-285 | B13 Scheduling and publishing (p. 241-248) | strong |
| V25 | Corrections, editions and deletion | 286-290 | B14 Corrections, editions and deletion (p. 249-256) | strong |

## Classes

| Unit | Title | Pages (G) | Closest features (C) | Match |
|---|---|---|---|---|
| L01 | A teaching business with one front door | 291-295 | D03 Proposing and publishing a class (p. 405-412); A04 Profile identity and handles (p. 071-078) | weak |
| L02 | Selling a lesson, a pack or a place | 296-300 | C02 Price catalogue and quotes (p. 275-282); D07 Free and paid enrolment (p. 437-444) | weak |
| L03 | A vertical lesson that leads to practice | 301-305 | D04 Curriculum and mobile micro-lessons (p. 413-420); A07 Home navigation and return paths (p. 095-102) | weak |
| L04 | A syllabus that survives a batch change | 306-310 | D07 Free and paid enrolment (p. 437-444); D05 Batches and timetables (p. 421-428) | weak |
| L05 | Teaching assistants with a narrow job | 311-315 | G15 Administrator and reviewer access (p. 867-874); G13 Account takeover response (p. 851-858) | weak |
| L06 | Course discounts with a fixed budget | 316-320 | C02 Price catalogue and quotes (p. 275-282); C14 Spending limits and voluntary pauses (p. 371-378) | weak |
| L07 | A sample lesson with a voluntary return | 321-325 | G10 Privacy choices and consent (p. 827-834); B15 Creator studio and audience insight (p. 257-264) | weak |
| L08 | A course receipt that leads back to learning | 326-330 | D07 Free and paid enrolment (p. 437-444); C04 Checkout by channel (p. 291-298) | weak |
| L09 | Question banks teachers can safely reuse | 331-335 | D20 Peer feedback and practice quizzes (p. 541-548); D24 Class reviews and learning outcomes (p. 573-580) | weak |
| L10 | The paper blueprint and a fair test series | 336-340 | D20 Peer feedback and practice quizzes (p. 541-548); D06 Seat inventory and fair waitlists (p. 429-436) | weak |
| L11 | A timed paper on an unreliable connection | 341-345 | D20 Peer feedback and practice quizzes (p. 541-548); D19 Assignments and private submissions (p. 533-540) | weak |
| L12 | Marking, challenges and a defensible regrade | 346-350 | D20 Peer feedback and practice quizzes (p. 541-548); D24 Class reviews and learning outcomes (p. 573-580) | weak |
| L13 | Solution releases and an answerable doubt queue | 351-355 | D17 Class replay and mobile chapters (p. 517-524); D20 Peer feedback and practice quizzes (p. 541-548) | weak |
| L14 | Progress reports that change the next lesson | 356-360 | D24 Class reviews and learning outcomes (p. 573-580); B15 Creator studio and audience insight (p. 257-264) | weak |
| L15 | The instructor’s daily operating desk | 361-365 | D07 Free and paid enrolment (p. 437-444); G03 Urgent escalation and response (p. 771-778) | weak |
| L16 | An instructor’s economics before the first sale | 366-370 | C13 Creator statements and fees (p. 363-370); C08 Creator money and payables (p. 323-330) | weak |
| L17 | Discover what learners want taught | 371-375 | D01 Ask a peer to teach (p. 389-396) | strong |
| L18 | Instructor pages and teaching evidence | 376-380 | D02 Instructor profiles and evidence (p. 397-404) | strong |
| L19 | Proposing and publishing a class | 381-385 | D03 Proposing and publishing a class (p. 405-412) | strong |
| L20 | Curriculum and mobile micro-lessons | 386-390 | D04 Curriculum and mobile micro-lessons (p. 413-420) | strong |
| L21 | Batches and timetables | 391-395 | D05 Batches and timetables (p. 421-428) | strong |
| L22 | Seat inventory and fair waitlists | 396-400 | D06 Seat inventory and fair waitlists (p. 429-436) | strong |
| L23 | Free and paid enrolment | 401-405 | D07 Free and paid enrolment (p. 437-444) | strong |
| L24 | Reminders and calendar export | 406-410 | D08 Reminders and calendar export (p. 445-452) | strong |
| L25 | Classroom equipment checks | 411-415 | D09 Classroom equipment checks (p. 453-460) | strong |
| L26 | Small interactive classrooms | 416-420 | D10 Small interactive classrooms (p. 461-468) | strong |
| L27 | Large broadcasts and the live stage | 421-425 | D11 Large broadcasts and the live stage (p. 469-476) | strong |
| L28 | Questions and hand-raising | 426-430 | D12 Questions and hand-raising (p. 477-484) | strong |
| L29 | Screen sharing and a teaching board | 431-435 | D13 Screen sharing and a teaching board (p. 485-492) | strong |
| L30 | Live classroom moderation | 436-440 | D14 Live classroom moderation (p. 493-500) | strong |
| L31 | Weak connections and rejoining | 441-445 | D15 Weak connections and rejoining (p. 501-508) | strong |
| L32 | Recording choices and consent | 446-450 | D16 Recording choices and consent (p. 509-516) | strong |
| L33 | Class replay and mobile chapters | 451-455 | D17 Class replay and mobile chapters (p. 517-524) | strong |
| L34 | Teaching resources and downloads | 456-460 | D18 Teaching resources and downloads (p. 525-532) | strong |
| L35 | Assignments and private submissions | 461-465 | D19 Assignments and private submissions (p. 533-540) | strong |
| L36 | Peer feedback and practice quizzes | 466-470 | D20 Peer feedback and practice quizzes (p. 541-548) | strong |
| L37 | Attendance and course completion | 471-475 | D21 Attendance and course completion (p. 549-556) | strong |
| L38 | Structured group office hours | 476-480 | D22 Office hours and short mentoring sessions (p. 557-564) | strong |
| L39 | Cancellations and make-up classes | 481-485 | D23 Cancellations and make-up classes (p. 565-572) | strong |
| L40 | Class reviews and learning outcomes | 486-490 | D24 Class reviews and learning outcomes (p. 573-580) | strong |

## Micro-drama

| Unit | Title | Pages (G) | Closest features (C) | Match |
|---|---|---|---|---|
| R01 | A beginning worth staying for | 491-495 | B11 Covers and discovery previews (p. 225-232); E03 Continue watching and next episode (p. 599-606) | weak |
| R02 | Direct the frame for both orientations | 496-500 | B06 Long vertical and horizontal video (p. 185-192); B03 Photographs and carousels (p. 161-168) | weak |
| R03 | Captions that keep a secret | 501-505 | B10 Captions and transcripts (p. 217-224); A11 Accessibility and interface language (p. 127-134) | weak |
| R04 | Continuity across tiny episodes | 506-510 | B01 Creation menu and drafts (p. 145-152); E02 Seasons, episodes and bonus material (p. 591-598) | weak |
| R05 | A writers’ room that can finish a draft | 511-515 | E01 Creating a drama series (p. 583-590); D13 Screen sharing and a teaching board (p. 485-492) | weak |
| R06 | Permission follows each use | 516-520 | B12 Music permission and attribution (p. 233-240); G06 Copyright and takedowns (p. 795-802) | weak |
| R07 | Mastering for the weakest acceptable picture | 521-525 | B08 Video conversion and packaging (p. 201-208); E05 Episode samples and paid boundaries (p. 615-622) | weak |
| R08 | Catch up without losing your place | 526-530 | E02 Seasons, episodes and bonus material (p. 591-598); E03 Continue watching and next episode (p. 599-606) | weak |
| R09 | The opening pair as a complete invitation | 531-535 | E06 The series page and trailer (p. 623-630); A01 Guest discovery (p. 047-054) | weak |
| R10 | Translate the clue as well as the dialogue | 536-540 | B10 Captions and transcripts (p. 217-224); G04 Multilingual review and moderation (p. 779-786) | weak |
| R11 | Alternate cuts and optional chapters | 541-545 | E02 Seasons, episodes and bonus material (p. 591-598); C03 One-time sales and season passes (p. 283-290) | weak |
| R12 | A trailer with its own boundary | 546-550 | E05 Episode samples and paid boundaries (p. 615-622); B08 Video conversion and packaging (p. 201-208) | weak |
| R13 | An honest release calendar | 551-555 | E04 Release calendars and spoiler controls (p. 607-614); B13 Scheduling and publishing (p. 241-248) | weak |
| R14 | The cheaper route through a finished season | 556-560 | C02 Price catalogue and quotes (p. 275-282); C04 Checkout by channel (p. 291-298) | weak |
| R15 | A live chapter with a controlled stage | 561-565 | D11 Large broadcasts and the live stage (p. 469-476); F02 Members-only creator channels (p. 681-688) | weak |
| R16 | When the performance disappears mid-line | 566-570 | D11 Large broadcasts and the live stage (p. 469-476); D15 Weak connections and rejoining (p. 501-508) | weak |
| R17 | Keep the reveal out of the interface | 571-575 | E04 Release calendars and spoiler controls (p. 607-614); A01 Guest discovery (p. 047-054) | weak |
| R18 | Earn the decision to make another season | 576-580 | B15 Creator studio and audience insight (p. 257-264); G18 Measuring outcomes (p. 891-898) | weak |
| R19 | Creating a drama series | 581-585 | E01 Creating a drama series (p. 583-590) | strong |
| R20 | Seasons, episodes and bonus material | 586-590 | E02 Seasons, episodes and bonus material (p. 591-598) | strong |
| R21 | Continue watching and next episode | 591-595 | E03 Continue watching and next episode (p. 599-606) | strong |
| R22 | Release calendars and spoiler controls | 596-600 | E04 Release calendars and spoiler controls (p. 607-614) | strong |
| R23 | Episode samples and paid boundaries | 601-605 | E05 Episode samples and paid boundaries (p. 615-622) | strong |
| R24 | One-time sales and season passes | 606-610 | C03 One-time sales and season passes (p. 283-290) | strong |
| R25 | The 8:17 / The announcement | 611-615 | E05 Episode samples and paid boundaries (p. 615-622); B11 Covers and discovery previews (p. 225-232) | weak |
| R26 | The 8:17 / A message in chalk | 616-620 | E05 Episode samples and paid boundaries (p. 615-622); B05 Reels and short videos (p. 177-184) | weak |
| R27 | The 8:17 / The second stamp | 621-625 | E03 Continue watching and next episode (p. 599-606); E05 Episode samples and paid boundaries (p. 615-622) | weak |
| R28 | The 8:17 / Wrong stop | 626-630 | E04 Release calendars and spoiler controls (p. 607-614); E02 Seasons, episodes and bonus material (p. 591-598) | weak |
| R29 | The 8:17 / Listeners wanted | 631-635 | E05 Episode samples and paid boundaries (p. 615-622); B05 Reels and short videos (p. 177-184) | weak |
| R30 | The 8:17 / Return to sender | 636-640 | E05 Episode samples and paid boundaries (p. 615-622); E06 The series page and trailer (p. 623-630) | weak |

## Fan club (memberships)

| Unit | Title | Pages (G) | Closest features (C) | Match |
|---|---|---|---|---|
| M01 | A first month worth joining | 641-645 | F01 Creator memberships and tiers (p. 673-680); F03 The fan club page and joining (p. 689-696) | weak |
| M02 | One post with several doors | 646-650 | F02 Members-only creator channels (p. 681-688); F01 Creator memberships and tiers (p. 673-680) | weak |
| M03 | A sample that earns a one-time sale | 651-655 | C03 One-time sales and season passes (p. 283-290); C02 Price catalogue and quotes (p. 275-282) | weak |
| M04 | The archive behind a membership | 656-660 | F01 Creator memberships and tiers (p. 673-680); A09 Private saves and collections (p. 111-118) | weak |
| M05 | A drop that lands when promised | 661-665 | B13 Scheduling and publishing (p. 241-248); E04 Release calendars and spoiler controls (p. 607-614) | weak |
| M06 | An original serial inside the fan club | 666-670 | C03 One-time sales and season passes (p. 283-290); E02 Seasons, episodes and bonus material (p. 591-598) | weak |
| M07 | A live performance sold two ways | 671-675 | D11 Large broadcasts and the live stage (p. 469-476); D15 Weak connections and rejoining (p. 501-508) | weak |
| M08 | The line between audience and stage | 676-680 | D14 Live classroom moderation (p. 493-500); D16 Recording choices and consent (p. 509-516) | weak |
| M09 | From a live show to a finished film | 681-685 | C03 One-time sales and season passes (p. 283-290); D16 Recording choices and consent (p. 509-516) | weak |
| M10 | Two creators and one accountable seller | 686-690 | C08 Creator money and payables (p. 323-330); C09 Payout holds and disbursement (p. 331-338) | weak |
| M11 | A bundle should explain its overlap | 691-695 | C02 Price catalogue and quotes (p. 275-282); F01 Creator memberships and tiers (p. 673-680) | weak |
| M12 | A first-month offer with a visible second bill | 696-700 | C07 Renewal, pause and cancellation (p. 315-322); F03 The fan club page and joining (p. 689-696) | weak |
| M13 | The last month of membership | 701-705 | C07 Renewal, pause and cancellation (p. 315-322); F01 Creator memberships and tiers (p. 673-680) | weak |
| M14 | When a creator misses a promise | 706-710 | F01 Creator memberships and tiers (p. 673-680); F07 The benefits calendar (p. 721-728) | weak |
| M15 | Protect the creator and the quiet buyer | 711-715 | D14 Live classroom moderation (p. 493-500); G02 Reporting and evidence (p. 763-770) | weak |
| M16 | What forty members really pay for | 716-720 | C13 Creator statements and fees (p. 363-370); C08 Creator money and payables (p. 323-330) | weak |
| M17 | Measure a useful second month | 721-725 | G18 Measuring outcomes (p. 891-898); B15 Creator studio and audience insight (p. 257-264) | weak |
| M18 | A graceful ending for the club | 726-730 | F01 Creator memberships and tiers (p. 673-680); C07 Renewal, pause and cancellation (p. 315-322) | weak |
| M19 | Creator memberships and tiers | 731-735 | F01 Creator memberships and tiers (p. 673-680) | strong |
| M20 | Renewal, pause and cancellation | 736-740 | C07 Renewal, pause and cancellation (p. 315-322) | strong |
| M21 | Members-only creator channels | 741-745 | F02 Members-only creator channels (p. 681-688) | strong |
| M22 | Photographs and carousels | 746-750 | B03 Photographs and carousels (p. 161-168) | strong |
| M23 | Articles and illustrated essays | 751-755 | A01 Guest discovery (p. 047-054); B01 Creation menu and drafts (p. 145-152) | weak |
| M24 | Audio editions for a fan club | 756-760 | B10 Captions and transcripts (p. 217-224); E05 Episode samples and paid boundaries (p. 615-622) | weak |
| M25 | Creator studio and audience insight | 761-765 | B15 Creator studio and audience insight (p. 257-264) | strong |

## Money and trust

| Unit | Title | Pages (G) | Closest features (C) | Match |
|---|---|---|---|---|
| T01 | Who sells the first course? | 766-770 | C01 Permission to earn (p. 267-274); C09 Payout holds and disbursement (p. 331-338) | weak |
| T02 | A channel decision for every offer | 771-775 | C04 Checkout by channel (p. 291-298); C02 Price catalogue and quotes (p. 275-282) | weak |
| T03 | When the smallest sale costs too much | 776-780 | C13 Creator statements and fees (p. 363-370); C02 Price catalogue and quotes (p. 275-282) | weak |
| T04 | Documents and accounting before the first rupee | 781-785 | C13 Creator statements and fees (p. 363-370); C08 Creator money and payables (p. 323-330) | weak |
| T05 | The month in which money actually arrives | 786-790 | C12 Payment reconciliation (p. 355-362); C09 Payout holds and disbursement (p. 331-338) | weak |
| T06 | One owner across several payment channels | 791-795 | C05 Receipts and restoring purchases (p. 299-306); C07 Renewal, pause and cancellation (p. 315-322) | weak |
| T07 | Club access while renewal is uncertain | 796-800 | C07 Renewal, pause and cancellation (p. 315-322); F01 Creator memberships and tiers (p. 673-680) | weak |
| T08 | When a bank dispute meets a pending refund | 801-805 | C10 Refunds and affected rights (p. 339-346); C11 Disputes and chargebacks (p. 347-354) | weak |
| T09 | Changing where a creator gets paid | 806-810 | C09 Payout holds and disbursement (p. 331-338); C12 Payment reconciliation (p. 355-362) | check |
| T10 | Proving one paid product can stop safely | 811-815 | C05 Receipts and restoring purchases (p. 299-306); C04 Checkout by channel (p. 291-298) | weak |
| T11 | Permission to earn | 816-820 | C01 Permission to earn (p. 267-274) | strong |
| T12 | Price catalogue and quotes | 821-825 | C02 Price catalogue and quotes (p. 275-282) | strong |
| T13 | Checkout by channel | 826-830 | C04 Checkout by channel (p. 291-298) | strong |
| T14 | Receipts and restoring purchases | 831-835 | C05 Receipts and restoring purchases (p. 299-306) | strong |
| T15 | Access grants and locked media | 836-840 | C06 Access grants and locked media (p. 307-314) | strong |
| T16 | Creator money and payables | 841-845 | C08 Creator money and payables (p. 323-330) | strong |
| T17 | Payout holds and disbursement | 846-850 | C09 Payout holds and disbursement (p. 331-338) | strong |
| T18 | Refunds and affected rights | 851-855 | C10 Refunds and affected rights (p. 339-346) | strong |
| T19 | Disputes and chargebacks | 856-860 | C11 Disputes and chargebacks (p. 347-354) | strong |
| T20 | Payment reconciliation | 861-865 | C12 Payment reconciliation (p. 355-362) | strong |
| T21 | Creator statements and fees | 866-870 | C13 Creator statements and fees (p. 363-370) | strong |
| T22 | Financial support and corrections | 871-875 | C15 Financial support and corrections (p. 379-386) | strong |
| T23 | Community rules in practice | 876-880 | G01 Community rules in practice (p. 755-762) | strong |
| T24 | Reporting and evidence | 881-885 | G02 Reporting and evidence (p. 763-770) | strong |
| T25 | Urgent escalation and response | 886-890 | G03 Urgent escalation and response (p. 771-778) | strong |
| T26 | Creator notices and appeals | 891-895 | G05 Creator notices and appeals (p. 787-794) | strong |
| T27 | Copyright and takedowns | 896-900 | G06 Copyright and takedowns (p. 795-802) | strong |
| T28 | Impersonation and synthetic media | 901-905 | G07 Impersonation and synthetic media (p. 803-810) | strong |
| T29 | Minors and exploitation response | 906-910 | G08 Minors and exploitation response (p. 811-818) | strong |
| T30 | Privacy choices and consent | 911-915 | G10 Privacy choices and consent (p. 827-834) | strong |
| T31 | Deletion, retention and legal holds | 916-920 | G12 Deletion, retention and legal holds (p. 843-850) | strong |
| T32 | Administrator and reviewer access | 921-925 | G15 Administrator and reviewer access (p. 867-874) | strong |
| T33 | Audit history and accountability | 926-930 | G16 Audit history and accountability (p. 875-882) | strong |
| T34 | Backup and recovery | 931-935 | G22 Backup and recovery (p. 923-930) | strong |
| T35 | Release and regression checks | 936-940 | G23 Release and regression checks (p. 931-938) | strong |

## Features only in set C (no close unit in set G)

These are mostly new in set C: the vertical player, series review, the house series, and the fan club page, posts, paid videos, members' live, calendar, comments, review and insight. Read them in set C. The guide still pairs each one with set G units: see the first table.

- C14 Spending limits and voluntary pauses (p. 371-378)
- E07 The vertical episode player (p. 631-638)
- E08 Series review before release (p. 639-646)
- E09 The house series as the free hook (p. 647-654)
- E10 From an episode to a class (p. 655-662)
- E11 Series insight: completion and unlocks (p. 663-670)
- F03 The fan club page and joining (p. 689-696)
- F04 Members-only posts and videos (p. 697-704)
- F05 Paid single videos (p. 705-712)
- F06 Members' live (p. 713-720)
- F07 The benefits calendar (p. 721-728)
- F08 Comments and creator broadcasts (p. 729-736)
- F09 Fan club content rules and review (p. 737-744)
- F10 Fan club insight: joins, churn and earnings (p. 745-752)
- G04 Multilingual review and moderation (p. 779-786)
- G09 Blocking across surfaces (p. 819-826)
- G11 Access, export and correction (p. 835-842)
- G17 Help centre and support tickets (p. 883-890)
- G21 Incident communication and service continuity (p. 915-922)
- G24 Targeted harassment and ragging (p. 939-946)

## Pages outside the units and features

- **Set C, both books (same parts on the same pages):** cover 001; reading paths 002; founder decisions 003-008 (map of the first release 005); chapter directories 009-015; how to read a packet 016; the plan at a glance 044; part openings 045-046 (A), 143-144 (B), 265-266 (C), 387-388 (D), 581-582 (E), 671-672 (F), 753-754 (G); the build plan 947-955 (weeks 1-8, then the finish list on 955).
- **Set C Product:** the fan club line 017-018; who uses TRY 019; three journeys 020-034; money in plain words 035-038; before you build 039-040; working with Emergent 041-043; release gates 956-957; screen index 958-963, message deck 964-982 and numbers dictionary 983-994 (each in feature order); glossary 995-996; parked for later 997; sources 998; using the two books together 999; the first task 1000.
- **Set C Engineering:** build rules for Emergent 017-018; the four skills 019-035 (spec first 019-022, tests first 023-026, Postgres 027-031, web and app 032-035); the engine 036-043; lifecycles 956-975 (owners in the first table); data catalogue 976-982; endpoint index 983-990; event catalogue 991-993; release gates 994-995; glossary 996-997; parked for later 998; sources 999; the first task 1000.
- **Set G, both books (same parts on the same pages):** cover 001; reader guide 002; eight-week plan 013-016; design directory 021-038; the 36 steps 941-976 (Step NN on 940 + NN); weekly reviews 977-984 (week N on 976 + N); working guides 985-988; decision checks 989-996; the Emergent session contract 997-1000.
- **Set G Mission:** founder brief 003-012 and 017-020; interaction studies 039-040. **Set G Engineering:** architecture brief 003-012 and 017-020; system decisions 039-040.
