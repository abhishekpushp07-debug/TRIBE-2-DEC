# Plan 07 · Vertical drama first: the design, and the 225 parents of the depth plan

Owner's order of 22 December 2026: build the vertical drama app first ("vertical YouTube"), lean, backend first, sized for
1,000,000 people watching at once, with every YouTube feature and more, so that creators can sell their dramas. The first
five episodes of every drama are free, always. Payments come later. Finished work is reused.

This plan replaces the build order of plan 05 until the drama app is live. Classes, live rooms, clubs and networking wait.
The 225 pockets below are the parents; the ledger is `plan/depth/pockets.csv` (2,525 pockets,
`plan/08-depth-plan.md`), and `plan/depth/rulings.md` wins where it differs from this page.

## The design in ten lines

1. **Free plays never touch our servers.** The drama page is one shared answer kept at the edge. It holds the address and the
   shared signature of episodes 1 to 5. A play of a free episode makes no API call and no database query.
2. **Locked plays make one call per drama.** The API checks the grant and returns a signed pass for that drama alone. The edge
   checks the signature on every playlist, segment, caption and preview.
3. **Video is ours.** The worker converts with ffmpeg to 270, 360, 540, 720 and 1080 vertical H.264, 6 s segments, a keyframe
   every 2 s, and writes sealed packages to the object store. Mux is out for dramas: it lists about $34,000 an hour at one
   million viewers.
4. **First edge supplier: CloudFront**, on a flat-rate plan at launch. **Second: Bunny.** Both sit behind one small adapter.
5. **One database.** Watch records arrive in batches of up to 5,000 rows, one commit per batch. Measured on a fully loaded
   4-core machine: 49,600 rows a second at 18 µs of database time each. One million viewers need about 33,000.
6. **Counts, trending and creator numbers come from a rollup**, never from a hot row.
7. **Five free is a database rule.** `free_episodes` cannot go below 5, and an episode keeps its number after release.
8. **Nothing goes public without a pass on that exact file**: format, nudity, cover and title. Doubt or a dead judge means hold.
9. **A takedown reaches the last segment in 60 seconds.** India's clocks are 2 hours, 3 hours, 24 hours, 36 hours and 7 days.
10. **One API, one worker program, one database, one object store, one edge.** No other service without a measured need.

## The numbers behind one million viewers

| Load | Figure | Where it goes |
|---|---|---|
| Episode starts (90 s episodes) | 11,100 a second | edge only |
| Video segments (6 s) | 167,000 a second | edge only |
| Video traffic at 0.9 Mbit/s | 900 Gbit/s, 405 TB an hour | edge only |
| Watch records, one per 30 s | 33,300 a second | API in batches, then the database |
| Page and feed reads | about 20,000 a second | edge; under 1% reaches the API |

The edge bill at one million is the real limit: about $29,000 an hour at CloudFront's list price for India, and far less only
with a contract. The product must be priced against that before a crowd of that size is invited. At launch size (800 people a
day) the same design costs about $15 a month for delivery.

## How the pockets are built

- One lane builds five to eight neighbouring pockets as one unit, tests first. Up to three lanes run at once.
- Each unit gets one independent review by risk, one fix round and one closure check. Row security, access, money-like
  grants and uploads are high risk; screens and shelves are not.
- A pocket is done when its proof runs in the suite or its number is written in the ledger with the commit.
- Order: phases 1 and 2 together, then 3 and 5, then 4, 6 and 7, then 8, then 9. The load proof of phase 9 starts as soon as
  phase 5 has its intake.

## ChatGPT's 11 branches

Four independent reviews read and ran them on 22 December 2026; D-242 is the ruling. The joined tree is pocket 101.

| Branch | Result | What changes before it is used |
|---|---|---|
| p002-health | taken | an upload could never finish on a real store; one shared address limit for all viewers behind a proxy; health called a busy database dead |
| p003-epoch, p003-pg18 | taken | time-outs and a worker login on fresh installs; one test template per worktree |
| p004-commands | taken | live routes moved to the new receipts; receipts only for rare creator actions |
| p006-android | taken | public pages must not wait for the phone's key store; saved login must survive a restart; internet permission and player libraries |
| p006-glass | taken | Night Calm is the one direction; the player is written new for full-screen vertical episodes |
| p007-a02 | design taken | one page of what is replaced, then built as pockets 121 to 123 |
| p001-lint-1b | rules taken | the whole-tree hook goes; a staged secret scan and lint of changed files replace it |
| p001-platform, p001-handoff | taken | none |
| p001-s4-check | not taken | a finished version of the same move exists |

## Phase 1 · Base and catalogue

A creator can sign in, make a channel and a drama, and the first five episodes are free by a database rule.

| Pocket | What is built | Proof that closes it | Reuses |
|---|---|---|---|
| 101 | Join ChatGPT's 11 branches into one green base | every layer's tests, lint, gate and secret scan pass on the joined tree | all 11 branches |
| 102 | Record the decisions: drama first, five free, payments later, edge first | the register check passes and no older decision contradicts them | register D-186, D-188, D-190 |
| 103 | A light gate for feature code: tests first, secret scan and row security stay, paperwork goes | a one-file feature commit passes the gate in under 60 s | gate, redlog and crucial tools |
| 104 | Public read pattern: shared-cache headers, ETag and 304, no session lookup | 1,000 public reads make 0 session queries; a 304 has no body | http.ts, P006 cache header reader |
| 105 | One refill per key: an in-process snapshot cache that serves stale on error | 500 callers on a cold key cause 1 database query; a stopped database still serves | policy limiter pattern |
| 106 | Channel: create, edit, suspend | a second account can neither see drafts nor edit; one channel per account | commands, row policies |
| 107 | Handle registry: claim, rename, old handle keeps pointing home | two racing claims have one winner; a retired handle is never given away | books A04, S15 |
| 108 | Public channel page | the answer is byte-identical for guest and member and holds only allowed fields | books A06, S17 |
| 109 | Drama draft: create, edit with If-Match, list, delete | a stale edit gets 412; a stranger gets 404 | books E01, R19 |
| 110 | Language, genre, age rating, descriptors and AI-made declaration | release is refused by the database until all are set | books G07, S28 |
| 111 | Episode slots: one number over the whole drama, season as a label | numbers are unique under 20 parallel inserts | books E02, R20 |
| 112 | Five free, always | direct SQL as the app role cannot set fewer than 5 or lock episodes 1 to 5 | owner's rule |
| 113 | Numbers freeze at first release; drafts can be reordered | a reorder that would move a released episode is refused | book rule R20 |
| 114 | Bulk create and rename up to 100 episodes in one call | 100 slots in one transaction; same key replays | command runner |
| 115 | Release state machine: draft, scheduled, published, hidden, removed | every unlisted move is refused in a full state table test | lifecycle pages |
| 116 | No locked episode goes out before the first five are out | episode 6 is refused with 4 released, allowed with 5 | book R09 |
| 117 | Grants and one access answer | free, owner, promo, expired, revoked and other-account cases all return the right word | books T15, R24 |
| 118 | Public drama page | one query, under 20 ms at 100 episodes; locked episodes carry no media address | books E06, R17 |
| 119 | Paged episode list for long dramas | 500 episodes page without a gap or repeat while a creator edits | keyset paging |
| 120 | Short share link and page preview data | a withdrawn drama gives the same 404 as an unknown one | books S12, R01 |
| 121 | Phone number and PIN sign-in | wrong PIN limits hold across two API processes; no number in any log | P007-A02 spec, D-196 |
| 122 | Forgot PIN and one-time code with a test sender | a code works once, for one phone, for five minutes | sign-in design |
| 123 | Session list and end one session | the ended phone is refused on its next call | sessions, books S25, G14 |
| 124 | Kotlin and TypeScript clients generated from the contract | the generated Kotlin compiles and reads every answer of this phase | P002 Kotlin generator |
| 125 | Phase 1 proof | two-account attack suite over every endpoint; 0 leaks | test harness |

## Phase 2 · Video factory

A creator's file becomes a checked, safe, vertical stream in four qualities.

| Pocket | What is built | Proof that closes it | Reuses |
|---|---|---|---|
| 201 | Object store adapter that works with any S3-type store | the same tests pass on the local store and a real protocol server | P002 storage.ts, D-225 |
| 202 | Start an upload with a quota and a type and size limit | two starts with one key make one upload | P002 start.ts |
| 203 | Signed part links and resume | an upload killed at part 7 of 20 resumes from part 7 | P002 parts.ts, part-access.ts |
| 204 | Finish with checksum proof | a changed byte is refused; a lost answer does not double-finish | P002 finish.ts |
| 205 | Abandoned upload sweep and quota return | a dead upload is removed after its deadline and its quota returns once | P002 maintenance loop |
| 206 | Media jobs with lease, fence and progress | a worker killed mid-job loses its lease; its late result is refused | outbox engine, books V08 |
| 207 | Separate pools for quick jobs and conversion | a 100-file backlog does not delay a hide by more than 5 s | worker |
| 208 | Inspect: length, size, rotation, sound, codecs | 20 good and 20 bad files each get the right one reason | books V17, V18 |
| 209 | Run the converter in a cage: time, memory, file and network limits | hostile files cannot read a local file, call out or run past the limit | book B07 |
| 210 | Convert to 360, 540, 720 and 1080 on the short edge, never upscaled | rotation once, a keyframe every 2 s, 6 s segments, checked by ffprobe | spike of 22 Dec |
| 211 | Even loudness across episodes | 10 mixed files land within 1 LU of the target | YouTube normalises |
| 212 | Pack as sealed segments under a new address with one digest | a changed segment fails the check | books V19, R07 |
| 213 | Verify the package, then switch the pointer | a half-written package never goes live; the old one stays | book B08 |
| 214 | Quick start: the first picture needs few bytes | playlist, header and first picture at 360 are under 100 KB | start-time target |
| 215 | Covers: three automatic picks and the creator's own | right sizes, metadata stripped, a blank frame is never picked | books B11, V22 |
| 216 | Seek previews | a 90 s episode has a preview strip under 100 KB | YouTube seek preview |
| 217 | Captions: upload SRT or WebVTT, many languages | broken timing is refused with the line number | books V21, B10 |
| 218 | Automatic Hindi and English captions, trial first | word error measured on a 20-clip set; ships only if it beats the pass mark | YouTube auto captions |
| 219 | Dubbed sound tracks on the same picture | switching sound keeps the position within 100 ms | book R10 |
| 220 | Replace a released episode's video | same link, new package, old one kept for 7 days | books V25, B14 |
| 221 | Nudity judge behind an adapter, on our own machine (Marqo model, Apache-2.0) | one frame a second plus scene changes; any doubt or a dead judge holds the episode | owner's rule |
| 222 | Judge accuracy test on a labelled set | at least 2,000 Indian drama frames labelled; miss and false-hold rates written down before use | new |
| 223 | Covers, trailers, avatars and titles pass the same judge | an unsafe cover holds the release even when the video is clean | books G01, V22 |
| 224 | Unsure goes to a person: review list and decision | no release while unsure; the decision binds to that exact file | books G04, E08 |
| 225 | Phase 2 proof | 100 mixed files pass through with cost per minute and minutes per hour written down | ffmpeg spike |

## Phase 3 · Delivery and playback

One million phones play from the edge; the API and database are not in the path of a free play.

| Pocket | What is built | Proof that closes it | Reuses |
|---|---|---|---|
| 301 | Delivery adapter: public and locked addresses | swapping the supplier changes one file | P002 publication.ts |
| 302 | Free episodes play straight from the drama answer, with one shared signature for everyone | a play makes 0 API calls and 0 database queries | edge design |
| 303 | Locked episodes: one signed pass per drama, first supplier CloudFront | a pass for drama A is refused for drama B at the edge | books V20, T15 |
| 304 | Edge rule that checks the pass on every file, cache hit or not | playlist, segment, caption and preview all refuse without a pass | book V06 |
| 305 | Pass renewal and end of access | a revoked grant stops within one pass life | book E05 |
| 306 | Cache rules per answer type, written in one table | each public route sends its row's header; a test compares them | D-194 |
| 307 | Purge on release, edit and hide | a hidden episode is unreachable within 60 s, playlist and segments | P002 removal.ts |
| 308 | Store shield and request joining | 1,000 edge misses on one segment cause 1 store read | supplier rule |
| 309 | Release rush: one hit episode for everyone at one second | 100,000 simulated opens in 10 s cause under 50 origin calls | load driver |
| 310 | Spread expiry so keys do not die together | refills stay flat across a 10 minute run | cache helper |
| 311 | Viewer ticket for guests and members, checked without the database | 100,000 checks a second on one core or the number is written down | HMAC, books S12 |
| 312 | Next episodes in one answer | the phone gets the next 5 playable or locked cards in one call | book E07 |
| 313 | Quality rules for weak networks | play continues at 400 kbit/s without a stall in a shaped test | network lab |
| 314 | Data saver and quality caps | 360p cap uses under 4 MB a minute | books V02, A12 |
| 315 | Preload rule: next episode only, never a locked one | no locked byte is fetched ahead | book V02 |
| 316 | Start-time measurement from phones | the p95 first frame is computed from beacons, failures included | book V12 |
| 317 | Stall and error measurement | a synthetic stall appears in the numbers within 5 minutes | book V12 |
| 318 | Second delivery supplier kept ready (Bunny first) | traffic moves by one setting; a play in progress survives | adapter |
| 319 | Hotlink and pass-sharing limits | one pass used from 50 addresses is stopped | new |
| 320 | Visible session mark on locked episodes | the mark names no person and reads back in a test | piracy gap |
| 321 | Download pass for offline episodes | the pass ends offline after 7 days | YouTube offline |
| 322 | Web player address | the same package plays in a desktop browser and a cast device test page | YouTube on TV |
| 323 | Delivery cost meter | gigabytes and rupees per 1,000 minutes shown each day | cost ledger |
| 324 | Spend guard | delivery drops to 540p at the set daily limit and says so | owner's limit |
| 325 | Phase 3 proof | a day of locked, revoked, hidden and rushed plays with 0 unauthorised bytes | all above |

## Phase 4 · Feed, search and discovery

A viewer always has a next good drama, found by feed, search or browse.

| Pocket | What is built | Proof that closes it | Reuses |
|---|---|---|---|
| 401 | Feed snapshot: fresh dramas by language | 10,000 readers cost the database 1 query per refill | snapshot cache |
| 402 | Feed card: cover, title, first episode address, caption mark | a card holds everything the first play needs | p006 public summaries |
| 403 | Trending by hook, next-episode rate, reach of episode 5 and watch time | a burst of fake opens does not reach the top 50 | counters |
| 404 | New creators get a fair first showing | 15% of places go to dramas with under 500 shows | YouTube Shorts test audience |
| 405 | For you: a candidate list ordered on the server from the viewer's own taste | order beats trending on an offline replay test | watch data |
| 406 | No repeats: seen and finished dramas drop back | 100 swipes show 0 repeats | watch state |
| 407 | Not interested and hide this channel | the drama never comes back to that viewer | YouTube control |
| 408 | Continue watching row | one card per drama, newest first, right position | books E03, R21 |
| 409 | Next episode and end-of-drama answer | the season edge, a held episode and the last episode each give the right card | books R08, R30 |
| 410 | Related dramas | 10 cards, same language first, never the same drama | new |
| 411 | Genre and language shelves | each shelf fills or hides itself | YouTube topics |
| 412 | Editor's shelf and house picks | staff order shows within a minute; the entry has an end date | book E09's one good idea |
| 413 | Search titles, channels and synopses | p95 under 50 ms on 1,000,000 dramas | book S19, pg_trgm |
| 414 | Hindi, English and Roman Hindi find the same drama | a 100-word test set reaches the pass mark | book A08 |
| 415 | Spelling slips and partial words | one wrong letter still finds the title in the top 3 | pg_trgm |
| 416 | Suggestions while typing | under 30 ms, cached, no private term shown | YouTube suggest |
| 417 | Search filters: language, genre, length, complete | filters combine; empty states say why | YouTube filters |
| 418 | Recent searches, clear and pause | cleared history does not come back | YouTube history |
| 419 | Trending searches with a safety filter | a blocked word never shows | YouTube trends |
| 420 | Ranking inputs table and one formula in one file | the same input always gives the same order | D-188 simplicity |
| 421 | Feed quality test set | a change that lowers the score fails the check | new |
| 422 | Cold start: first three choices of language and genre | the first feed matches the choices | YouTube onboarding |
| 423 | Kids and age gate in feed and search | a UA16 drama never reaches a viewer below 16 | law list |
| 424 | Feed falls back when the clever part is down | killing the ranker still gives the trending feed in under 100 ms | overload plan |
| 425 | Phase 4 proof | 1,000,000-drama database, 5,000 reads a second at the origin, p95 written down | load driver |

## Phase 5 · Watching and community

Resume, history, likes, comments, follows and new-episode alerts work at full load.

| Pocket | What is built | Proof that closes it | Reuses |
|---|---|---|---|
| 501 | Beacon intake in batches | 30,000 beacons a second acknowledged only after the disk write | spike: 126,000 rows a second |
| 502 | Beacons survive bad networks | the phone resends; no beacon counts twice | command keys idea |
| 503 | Day partitions and clean-up | dropping a day takes under 1 s and blocks nobody | PostgreSQL partitions |
| 504 | Resume position: the newest device wins | a stale phone cannot move the position back | book E03 |
| 505 | Watch history: list, remove one, clear, pause | cleared stays cleared after late beacons | book R21 |
| 506 | Guest history joins the account at sign-in | nothing lost, nothing doubled | new |
| 507 | View rule: what counts as one view | reloads, bots and the creator's own plays do not add | YouTube view rule |
| 508 | Counters without a hot row | 20,000 likes a second on one drama, no lock wait over 50 ms | worker rollups |
| 509 | Public counts, slightly late, always honest | the shown count equals the recount within the stated delay | rollups |
| 510 | Like and unlike | double taps settle to one state | natural key upsert |
| 511 | Follow a drama or a channel | counts and lists agree after 1,000 random moves | natural key upsert |
| 512 | My list | add, order, remove; removed dramas show as gone | books A09, S20 |
| 513 | Playlists by viewers | public, unlisted and private each obey their rule | YouTube playlists |
| 514 | Comments: post, reply, delete | cached public page; a deleted comment leaves no text | new |
| 515 | Comment order, likes and pin | top, newest and creator pin each hold | YouTube comments |
| 516 | Comment filter before it shows | links, slurs and repeats are held; held text shows only to its writer | book G09 |
| 517 | Comment tools for creators: hide, block, close | a blocked viewer still watches free episodes | book G09 |
| 518 | Mentions and replies inbox | one entry per event, none from blocked people | book A10 |
| 519 | New-episode alert without one row per follower | 1,000,000 followers cost 1 row | book S21 |
| 520 | Push sender behind an adapter, paced | quiet hours, one per drama per day, dead tokens removed | book A10 |
| 521 | Notification choices per drama: all, some, none | a choice holds on the next send | YouTube bell |
| 522 | Share count and share card | a share from a guest counts once | new |
| 523 | Quick polls and creator posts | one vote per viewer; results hidden until voting | YouTube community |
| 524 | Premiere: watch the first showing together, with a countdown | start is one shared second within 2 s | YouTube premiere |
| 525 | Phase 5 proof | 1,000,000 viewers' write mix on one database for 10 minutes, no loss | load driver |

## Phase 6 · Creator studio and selling

A creator runs a 100-episode drama alone, sees honest numbers, and is ready to sell.

| Pocket | What is built | Proof that closes it | Reuses |
|---|---|---|---|
| 601 | Studio home: every drama and what blocks it | one list, one reason each | book B15 |
| 602 | Bulk upload with automatic episode numbers | 100 files named ep1 to ep100 land in order | p006 drafts queue |
| 603 | Bulk edit: titles, season, language | 100 edits in one save, all or none | command runner |
| 604 | Release check: one clear blocking reason | each missing thing gives its own plain sentence | book V24 |
| 605 | Scheduled release | two workers, one release; a missed time is held and told | book B13 |
| 606 | Release plan: two episodes a day at 8 pm | 40 episodes scheduled in one action | book R13 |
| 607 | Trailer with its own address | the trailer shows no frame of a locked episode file | books R12, S09 |
| 608 | Unlisted and preview links | a preview link ends and can be cancelled | YouTube unlisted |
| 609 | End cards and next-drama pointers | the creator's pick shows at the last second | YouTube end screen |
| 610 | Daily numbers: views, watch time, finish rate | a rebuilt day gives identical rows | books E11, V12 |
| 611 | Where viewers leave, second by second | a test drop at 40 s shows at 40 s | YouTube retention |
| 612 | Episode-to-episode walk | the count of episode 5 watchers who opened the lock is exact | new |
| 613 | Where viewers came from: feed, search, share, channel | sources add to 100% | YouTube traffic |
| 614 | Audience: language, new or returning, time of day | groups under 10 people are hidden | privacy rule |
| 615 | Live numbers for the last 48 hours | shown within 5 minutes | YouTube realtime |
| 616 | Cover test: up to three covers, winner by watch time | a planted 10% gain is found; an equal pair is called equal | YouTube test and compare |
| 617 | Compare my dramas | same definition, same day range | studio |
| 618 | Download my numbers | the file matches the screen | studio |
| 619 | Sell plan: which episodes lock, intended price, no money moved | the plan can never touch episodes 1 to 5 | owner's rule |
| 620 | Free codes for fans and press | a code opens one drama for one account until its date | grants |
| 621 | Seller readiness list | name, bank and tax steps shown as closed until payments start | book A05 |
| 622 | Earnings preview from real unlock interest | the formula and its limits are shown | new |
| 623 | Team roles: owner, editor, viewer | an editor cannot delete, sell or remove the owner | YouTube channel permissions |
| 624 | Creator help: how to shoot vertical, sound, covers | Hindi and English, inside the studio | new |
| 625 | Phase 6 proof | one new creator puts a 60-episode drama live alone in under 30 minutes | usability run |

## Phase 7 · Safety, rights and law

Nothing unsafe goes out, stolen work comes down fast, and India's rules are met.

| Pocket | What is built | Proof that closes it | Reuses |
|---|---|---|---|
| 701 | Report anything, signed in or not, with a receipt | the receipt exists only after the save | books G02, S24 |
| 702 | One case list with owner, clock and version | two reviewers, one decision | books G03, S32 |
| 703 | Restrictions as separate rows | lifting one never lifts another | book S23 |
| 704 | Takedown in 60 seconds, end to end, file kept sealed for 180 days | decision to unreachable segment, measured | purge pocket |
| 705 | Legal clocks as a dated table: 2 h, 3 h, 24 h, 36 h, 7 days | a case near its time wakes a person | India IT Rules list |
| 706 | Creator notice in plain words | every hold and removal sends one | book G05 |
| 707 | One appeal, a different person | the first reviewer is refused | books G05, S26 |
| 708 | Strikes and upload limits | limits rise with a clean record and fall with strikes | YouTube strikes |
| 709 | Copyright claim and counter-claim | a claim binds to one drama or episode; both sides get dates | books G06, S27 |
| 710 | A removed file cannot come back | the same file and a re-encoded copy are both caught | perceptual hash |
| 711 | Match new uploads against live dramas | a stolen test episode is held before release | YouTube Content ID, small version |
| 712 | Music and rights declaration | release waits for it | books B12, V23 |
| 713 | AI-made label on the card and over the whole episode | the label cannot be switched off after release | India rule, book G07 |
| 714 | Impersonation route | a real person can complain without an account | book G07 |
| 715 | Child safety lane | top of the list, sealed, works signed out | books G08, S29 |
| 716 | Accounts are 18+; a guest takes one age step for UA16 | a UA16 play needs the step once per device | books S14 |
| 717 | Rules page, terms version, acceptance and the three-month notice | publishing needs the current version accepted | book G01 |
| 718 | Consent: missing means no | withdrawn consent stops the next send | books G10, S30 |
| 719 | Delete my account | gone from every answer at once and from stores within the stated days | book G12, Play rule |
| 720 | Get my data | one file, only my rows | law list |
| 721 | Staff sign-in, roles and expiry | a staff member cannot approve their own role or content | books G15, S32 |
| 722 | Audit rules: what is written and what never is | no phone, token or text in the log | audit log |
| 723 | Bots and spam: signup, view, comment limits | the test bot is stopped; a crowd behind one mobile address is not | new |
| 724 | Grievance officer page and monthly report | numbers come from the case table | IT Rules |
| 725 | Phase 7 proof | an attack day: stolen, unsafe, fake, underage and bot tests, 0 misses on the planted set | all above |

## Phase 8 · Android app

The native app feels faster than YouTube Shorts on a cheap phone.

| Pocket | What is built | Proof that closes it | Reuses |
|---|---|---|---|
| 801 | One Android tree from ChatGPT's two branches | release build has no demo code; both test suites pass | p006-android, p006-glass |
| 802 | Design choice and tokens | 10 screens in one style, large text safe | Galaxy Glass |
| 803 | Network layer with the generated client | retry, timeout and offline each show the right state | HealthClient pattern |
| 804 | Vertical player | first frame p95 under 1 s on good 4G, measured on a real phone | Media3 |
| 805 | Swipe to the next with the next one ready | swipe to first frame under 300 ms at p75 | preload rule |
| 806 | Quality, data saver and speed | 0.5x to 2x keeps the voice natural | YouTube controls |
| 807 | Captions and sound language | the choice is kept for the next drama | captions pockets |
| 808 | Double tap, long press and seek preview | gestures never fight with swipe | YouTube gestures |
| 809 | Next episode by itself, and the lock screen at the wall | the wall shows what is locked and never plays a byte | book R09 |
| 810 | Home: for you, following, continue | opens from cache in under 500 ms, then refreshes | p006 cache |
| 811 | Drama page and episode grid | 100 episodes scroll without a dropped frame | p006 screens |
| 812 | Search screen with voice typing | results as you type; Hindi keyboard works | search pockets |
| 813 | My list, history and downloads screen | works offline | p006 cache |
| 814 | Sign-in screens | number, PIN, forgot PIN; one-time code fills itself | p006 session owner |
| 815 | Comments sheet over the player | the video keeps playing | YouTube Shorts |
| 816 | Follow, bell and push | a tap opens the right episode | push pocket |
| 817 | Share and open links | a link opens the app or the web page | share pocket |
| 818 | Small window, headphones, calls and lock screen | a call pauses, the end resumes | Android media rules |
| 819 | Downloads for offline | encrypted, ends with the pass | offline pocket |
| 820 | Creator upload from the phone | survives app close and network change | p006 upload queue |
| 821 | Creator studio on the phone | status, numbers and replies in the hand | studio pockets |
| 822 | Hindi and English, TalkBack, large text | every screen passes the accessibility check at 200% | p006 locales |
| 823 | Tablet, fold and cast | no stretched video; cast keeps position | YouTube cast |
| 824 | Speed on a cheap phone | cold start under 2 s, no stutter over 1% of frames, app under 25 MB | baseline profile |
| 825 | Phase 8 proof | a full viewer and creator journey recorded on a real phone | all above |

## Phase 9 · Million-viewer proof and launch

The load, failure, cost and security proofs pass, and the owner can press launch.

| Pocket | What is built | Proof that closes it | Reuses |
|---|---|---|---|
| 901 | Written viewer model for one million | starts, swipes, beacons and pages per second, each with its source | plan numbers |
| 902 | Load driver that can stand in for one million phones | the driver proves its own limit first | k6 or own Node driver |
| 903 | API at its share of one million | the machine count comes from a measured run, not a guess | load driver |
| 904 | Database at its share of one million | 10 minute run, p95 and p99, disk and lock numbers | ingest spike |
| 905 | Hit episode at 8 pm | the rush test on the real edge | rush pocket |
| 906 | Database fails over during the run | plays never stop; beacons catch up | managed PostgreSQL |
| 907 | A full API restart during the run | 0 failed plays, late answers are retried | drain |
| 908 | Edge supplier down | traffic moves to the second one by the runbook | second supplier |
| 909 | Shed order: what switches off first | suggestions, counts, comments, then sign-in; free play last | overload plan |
| 910 | Read copies and pool sizes | the numbers come from 904 | managed PostgreSQL |
| 911 | Cost sheet for 1,000, 100,000 and 1,000,000 viewers | rupees per hour at list price and at a quoted price, with source and date | cost meter |
| 912 | Alerts that wake a person | each alert is fired once on purpose | worker heartbeats |
| 913 | One dashboard | play success, start time, stalls, queue age, spend | beacons |
| 914 | Runbooks: ten likely bad days | a second person follows one without help | ops docs |
| 915 | Backup and a real restore | restored copy serves only after removals are replayed | P003 restore check |
| 916 | Keys: where they live, how they change | a key change with 0 failed plays | app.yaml secrets |
| 917 | Staging that is a small copy of live | one command builds it | .do/app.yaml |
| 918 | Release, roll back and old app versions | the last two app versions pass against the new API | contract check |
| 919 | Dependency and secret check in the pipeline | a planted secret stops the build | secret scan |
| 920 | Attack test of the whole system | all high findings closed | ship-safety-check |
| 921 | Web page for shared links and Play's delete page | opens in under 1 s on 3G | share pocket |
| 922 | Store listing, rating form and data form ready to file | the owner only has to press send | Play rules |
| 923 | Closed test with 20 creators and 200 viewers | 20 days of numbers, top 10 faults fixed | real phones |
| 924 | YouTube scorecard: all 180 lines measured | each line has a number, a date and a proof link | 180 list |
| 925 | Launch check | every red line is closed or named to the owner | all above |
