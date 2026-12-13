# P001-A.RIV · Review, typed and graded (Rule 72)

## T007: one Opus reviewer, both pairs of lenses (13 Dec 2026, on 627a413): no blocker, 1 major, 10 minors

The reviewer re-ran every `$` line of `sources.txt` in one shell: 187 output lines, byte-identical to the file's, and 141 facts,
84 found, 57 not found, 19 refused (counted). Every `:n` of answers 1 to 28 and of the R1 and R2 cells held its words, apart from
the labels of RIV-C5 and RIV-C6; R4 to R7 matched `git diff 48942de..627a413 -- benchmarks/` word for word, and R8 held (no line
moved, K11's lines and :32 and :38 on the same rows). No page was a third party's, no refused page was read as read, no documents
cell counted as a win, no row compared a message feature, the owning phases matched the guide's titles, and "no register entry"
was right. `sN` below is line N of `evidence/P001-A.RIV/sources.txt` after T008's run of T002.

T002 ran again (made at 627a413): the same script with a block of 43 output lines at its end (s404 to s446: 8 facts, 5 found),
three comments that stated facts (s175, s196, s353) rewritten to point to it, and every other line unchanged, so no `:n` of the
spec moved; 149 facts, 89 found, 60 not found, 19 of them refused; two runs byte-identical (cmp).

| Finding | Severity | Type | Answer | Commit |
|---|---|---|---|---|
| RIV-C1: row 25's YouTube cell and answer 24 said "block, export and deletion not documented (none sought)", but no grep sought them, and YouTube Help documents a channel-level hide | major | claim with no read | T002 again with one grep per fact on YouTube Help: "Hide a user To hide someone from your channel" (s410; the same page's line on blocking messages is not quoted, C-115), Google Takeout for uploaded videos (s415), and channel deletion (s420). Row 25's cell and answer 24 quote the three lines word for word; the cell stays "documents" | a988051 (T002 again), 1d01eb2 |
| RIV-C2: Instagram's "not documented" cells rest on one grep of watermark and identity words; privacy controls, a single post sold, capture block and takedown time were never sought | minor | missing read | Known limit (the head's ruling): one Help Centre article fetched without JavaScript holds only the title "Help Center" and a description (s426-427) and no article text, not even on its own subject, blocking (s430). Instagram's not-documented parts of rows 20 to 26 and answers 26 and 28 cite s426-430 as the reason | a988051, 1d01eb2 |
| RIV-C3: answer 9's "whether before a creator's first post or payout: not documented" had no grep | minor | claim with no read | A grep on the terms for a check before a first post or payout: not found (s436); answer 9 cites it | a988051, 1d01eb2 |
| RIV-C4: K11 missed `benchmarks/metrics.md:32` and :38, which other files cite | minor | missing citation | K11 adds :32 (`specs/P001-A.L/spec.md:10`; `evidence/P001-A.L/review.md:12`, :24) and :38 (`evidence/paused-2026-12-08/maps-synthesis/15-rows.json:26`, :29); both still point at the same rows | 1d01eb2 |
| RIV-C5: row 8's Classplus cell cited s249, a line where the grep matched, and dropped answer 20's [inferred] | minor | wrong citation | "the limits not documented (:248-250: the grep's only hit states no limit [inferred])" | 1d01eb2 |
| RIV-C6: row 26's YouTube cell and answer 24 read s321's "Verification threshold" as an identity check, which the line does not say | minor | missing label | Both now say "read as an identity check [inferred]" | 1d01eb2 |
| RIV-C7: row 19's Classplus cell held two words (measured and documents), while R1 asks for one | minor | wording | One word, the rest its reason: R1 "measured: join time only ...; the delay needs a host account and is not documented (read 19)"; `benchmarks/metrics.md` "not measured: join time only; ..."; R4 says so. The proposals' counts (16 measured, 1 documents, 2 never) hold | 1d01eb2 |
| RIV-E1: facts rested on the transcript's comment lines (s175, s196, s202, s255, s271, s353), which cannot be re-run | minor | not re-runnable | Greps replace the facts of s175 (two `com.classplus` packages, s440-441; Classplus of Noida not the developer, s444), s196 (`classplus.co` unreachable: 000, proxy CONNECT 502, s446) and s353 (s426-430); the comments point to them. The page-date claim of s202, s255, s271 and s353 is labelled in the spec as resting on comments, not re-runnable | a988051, 1d01eb2 |
| RIV-E2: answer 13 and Q2 say "no such listing read here", yet Play's search lists apps built on Classplus (co.iron.bufjr and others, published under the educators' names), and the transcript does not record Play's region | minor | missing read | No change (the head's ruling): Q2's fallback names the educator app, with its package, when its first device run is planned; no cell depends on a package now, so that read and its region belong to that plan | none |
| RIV-E3: the proposals say OnlyFans' fee is "20% of each fan payment" (and in Hinglish "har payment ka 20%"), but s98 says 20% for Creator Interactions; row 22's cell dropped the same words | minor | overstated fact | The proposals say "20% for Creator Interactions" in the section and the Hinglish (the HANDOFF line names no fee); row 22's OnlyFans cell says "20% of each payment for Creator Interactions"; the HANDOFF line also names the contract page and Classplus's documented rows 8, 24 and 27 to 30 | 1d01eb2; the proposals (scratch, pasted at T010) |
| RIV-E4: row 18's OnlyFans and Classplus cells said "not comparable: as for YouTube and Instagram", whose cells give no reason | minor | missing reason | "not comparable: its load and chaos tests need the rival's servers, which no run may touch (no rival's API)" in `benchmarks/metrics.md`; R1 the same for OnlyFans, "as OnlyFans" for Classplus | 1d01eb2 |

The head's ruling: one fix pass for the major and the minors that share its reads and text (C2 a known limit, E2 no change);
a fix check by one new Opus reviewer follows on the fix diff (T009).

## T009 fix check (one new Opus 5.5 reviewer on the fix diff 627a413..e4ee900; D-213)

0 blockers, 0 majors, 5 minors, none deliberate-only. RIV-C1 is fixed: s410, s415 and s420 are YouTube Help pages, the block fact
is the channel-level hide, and row 25 and answer 24 quote them word for word. sources.txt re-run twice: both byte-identical to the
file (149 facts, 89 found, 60 not found, 19 refused); only :1, :175, :196 and :353 changed in place, :404-446 appended.

| finding | grade | type | answer | commit |
|---|---|---|---|---|
| RIV-F1: K11 leaves out metrics.md :13 to :15 (15-rows.json:9, :10), :38's third citer (15-rows.json:47) and devices.md:19 (register :798) | minor | incomplete list | K11 names all four; none of the lines moved | this commit |
| RIV-F2: answer 13 states "not Classplus of Noida" from a not-found line (:444) | minor | unlabelled inference | labelled [inferred]: the listing names neither Noida nor Bunch Microtechnologies | this commit |
| RIV-F3: answer 13 puts one listing under two `com.classplus` packages | minor | misread | Play's search lists two packages (:440-441); the listing of com.classplus.teacher_app is "ClassPlus Giáo viên" (:182, :184-188) | this commit |
| RIV-F4: E3's answer says the HANDOFF line gives the 20% fee | minor | wrong pointer | the answer now says the section and the Hinglish; the HANDOFF line names no fee | this commit |
| RIV-F5: row 18's "which no run may touch" states a rule that covers T002's reads only (plan.md:32) | minor | overstated rule | "would need the rival's servers (no rival's API)", in R1 and metrics.md:38, in place | this commit |

The head's ruling: all five fixed in one commit by the head; no third reader (no new blocker or major, D-213).
