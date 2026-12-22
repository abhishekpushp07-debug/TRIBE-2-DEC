# Plan 07b · YouTube compared on 180 lines

Each line has what YouTube does, our pass mark and the pocket that builds it. Pocket 924 measures all of them.
The YouTube column comes from its help pages read on 22 December 2026 and from general use; it holds no private YouTube numbers.
A line is green only with a number, a date and a proof link in `plan/drama-180.csv`.

## Start and smoothness

| No | Parameter | YouTube today | Our pass mark | Pocket |
|---|---|---|---|---|
| 1 | First picture after a tap | very fast on good networks | p95 under 1 s on good 4G, p95 under 3 s on weak 4G | 804 |
| 2 | Swipe to the next video | next Short is ready | p75 under 300 ms | 805 |
| 3 | Stalls while playing | rare | stall time under 0.5% of watch time | 317 |
| 4 | Play success | near 100% | 99.5% of taps play, failures counted | 316 |
| 5 | Seek inside a video | instant with preview | p95 under 500 ms | 808 |
| 6 | Quality changes by network | automatic | no stall at 400 kbit/s | 313 |
| 7 | Smooth picture on a cheap phone | good | under 1% late frames | 824 |
| 8 | App opens cold | fast | under 2 s on a cheap phone | 824 |
| 9 | Next episode by itself | autoplay | starts under 300 ms after the last frame | 809 |
| 10 | Return to the same second | yes | within 2 s of where the viewer stopped | 504 |

## Picture and sound

| No | Parameter | YouTube today | Our pass mark | Pocket |
|---|---|---|---|---|
| 11 | Qualities offered | 144p to 8K | 360p to 1080p vertical; more is not a goal on a phone | 210 |
| 12 | Vertical first | Shorts only | every drama, whole app | 210 |
| 13 | Rotation and shape are right | yes | 0 wrong in the 40-file set | 208 |
| 14 | Even loudness | normalised | within 1 LU of the target | 211 |
| 15 | Newer, smaller codecs | VP9 and AV1 | H.264 first; second codec when it saves money, measured | 210 |
| 16 | Sharp covers | yes | right size per screen, under 60 KB on the feed | 215 |
| 17 | Many sound tracks | yes, dubbing | switch within 100 ms | 219 |
| 18 | Seek preview pictures | yes | under 100 KB per episode | 216 |
| 19 | Speed without a squeaky voice | 0.25x to 2x | 0.5x to 2x | 806 |
| 20 | Sound continues in small window | yes | no gap | 818 |

## Player controls

| No | Parameter | YouTube today | Our pass mark | Pocket |
|---|---|---|---|---|
| 21 | Play, pause, scrub | yes | all by thumb | 804 |
| 22 | Double tap to like or skip | yes | 0 clashes with swipe | 808 |
| 23 | Long press for speed | yes | works | 808 |
| 24 | Choose quality | yes | kept per network type | 806 |
| 25 | Captions on, off, size | yes | kept across dramas | 807 |
| 26 | Small window | yes | works on Android 8 and up | 818 |
| 27 | Lock screen and headphone buttons | yes | play, pause, next | 818 |
| 28 | Cast to TV | yes | position kept | 823 |
| 29 | Sleep timer | yes | ends at episode end | 806 |
| 30 | Clean screen mode | yes | one tap hides everything | 804 |

## Feed and home

| No | Parameter | YouTube today | Our pass mark | Pocket |
|---|---|---|---|---|
| 31 | Personal home feed | very strong | beats trending in an offline replay test | 405 |
| 32 | Swipe feed | Shorts | 0 repeats in 100 swipes | 406 |
| 33 | New creators get seen | test audience | 15% of places for new dramas | 404 |
| 34 | Not interested | yes | never shown again | 407 |
| 35 | Continue watching row | yes | right order and position | 408 |
| 36 | Following feed | yes | newest first, complete | 810 |
| 37 | Topic chips | yes | language and genre | 411 |
| 38 | Related videos | yes | 10 good cards | 410 |
| 39 | First feed for a new person | asks topics | matches three choices | 422 |
| 40 | Feed still works when ranking is down | yes | trending in under 100 ms | 424 |

## Search

| No | Parameter | YouTube today | Our pass mark | Pocket |
|---|---|---|---|---|
| 41 | Search by title | yes | p95 under 50 ms | 413 |
| 42 | Hindi and Roman Hindi | yes | passes the 100-word set | 414 |
| 43 | Spelling slips | yes | top 3 for one wrong letter | 415 |
| 44 | Suggestions | yes | under 30 ms | 416 |
| 45 | Filters | yes | language, genre, length, complete | 417 |
| 46 | Voice search | yes | phone's own voice typing | 812 |
| 47 | Search history control | yes | clear and pause hold | 418 |
| 48 | Channel in results | yes | exact handle first | 413 |
| 49 | Trending searches | yes | 0 blocked words | 419 |
| 50 | Empty result helps | yes | says why and offers three dramas | 417 |

## Series tools

| No | Parameter | YouTube today | Our pass mark | Pocket |
|---|---|---|---|---|
| 51 | Drama as a real object | Shorts series since Sept 2026, partner creators | seasons, order and one number per episode | 111 |
| 52 | First five free, always | no such rule | held by the database | 112 |
| 53 | Next episode is always right | playlist order | season edge and held episode covered | 409 |
| 54 | Follow one drama | channel only | yes | 511 |
| 55 | New-episode alert per drama | channel bell | yes | 519 |
| 56 | Release calendar | premieres only | shown on the drama page | 606 |
| 57 | Complete or running mark | no | yes | 118 |
| 58 | Trailer | channel trailer | per drama | 607 |
| 59 | Locked episode with a clear wall | members only videos | the wall shows count and never plays a byte | 809 |
| 60 | Whole-drama download | premium, per video | per drama, ends with the pass | 819 |

## Community

| No | Parameter | YouTube today | Our pass mark | Pocket |
|---|---|---|---|---|
| 61 | Likes | yes | settle under double taps | 510 |
| 62 | Comments and replies | yes | page cached, newest within 10 s | 514 |
| 63 | Comment sorting and pin | yes | top, newest, pin | 515 |
| 64 | Creator heart and tools | yes | hide, block, close | 517 |
| 65 | Held comments | yes | filter before show | 516 |
| 66 | Mentions | yes | one entry per event | 518 |
| 67 | Creator posts and polls | yes | one vote per person | 523 |
| 68 | Premiere with countdown | yes | same second within 2 s | 524 |
| 69 | Share with a good preview | yes | cover, title, first free episode | 120 |
| 70 | Public counts are honest | yes | equals the recount | 509 |

## Library

| No | Parameter | YouTube today | Our pass mark | Pocket |
|---|---|---|---|---|
| 71 | Watch history | yes | list, remove, clear, pause | 505 |
| 72 | Watch later | yes | My list | 512 |
| 73 | Playlists | yes | public, unlisted, private | 513 |
| 74 | Offline downloads | premium | free episodes too | 819 |
| 75 | Same place on two phones | yes | newest device wins | 504 |
| 76 | Guest history kept at sign-in | partly | nothing lost or doubled | 506 |
| 77 | Finished mark | yes | per episode and drama | 504 |
| 78 | Removed video is explained | yes | gone card | 512 |
| 79 | Notifications list | yes | inbox with read marks | 518 |
| 80 | Quiet hours | digest | 10 pm to 8 am by default | 520 |

## Upload

| No | Parameter | YouTube today | Our pass mark | Pocket |
|---|---|---|---|---|
| 81 | Resume after network loss | yes | from the last part | 203 |
| 82 | Upload from a phone in the background | yes | survives app close | 820 |
| 83 | Many files at once | 15 at a time | 100 with automatic numbers | 602 |
| 84 | Large files | 256 GB | 4 GB per episode is enough here | 202 |
| 85 | Processing status | yes | step and percent | 206 |
| 86 | Checks before publishing | yes | one plain reason each | 604 |
| 87 | Custom cover | yes | three picks and own, up to three tested | 215 |
| 88 | Captions upload | yes | SRT and WebVTT | 217 |
| 89 | Automatic captions | yes | only if Hindi passes the mark | 218 |
| 90 | Replace the video, keep the link | no | yes | 220 |

## Studio

| No | Parameter | YouTube today | Our pass mark | Pocket |
|---|---|---|---|---|
| 91 | One dashboard | Studio | every drama and its blocker | 601 |
| 92 | Bulk edit | yes | 100 in one save | 603 |
| 93 | Schedule | yes | right minute, once | 605 |
| 94 | Release plan for a series | no | 40 episodes in one action | 606 |
| 95 | Drafts and private | yes | yes | 109 |
| 96 | Unlisted link | yes | can be cancelled | 608 |
| 97 | Team roles | yes | owner, editor, viewer | 623 |
| 98 | End screens | yes | next drama pointer | 609 |
| 99 | Cover testing | long videos only, not Shorts | finds a planted 10% gain | 616 |
| 100 | Studio on the phone | yes | status, numbers, replies | 821 |

## Numbers for creators

| No | Parameter | YouTube today | Our pass mark | Pocket |
|---|---|---|---|---|
| 101 | Views | yes | one stated rule | 507 |
| 102 | Watch time | yes | rebuild gives the same rows | 610 |
| 103 | Where viewers leave | yes | second by second | 611 |
| 104 | Live numbers | yes | within 5 minutes | 615 |
| 105 | Traffic sources | yes | adds to 100% | 613 |
| 106 | Audience groups | yes | small groups hidden | 614 |
| 107 | Episode to episode walk | no | exact at the wall | 612 |
| 108 | Interest in locked episodes | no | counted from day one | 612 |
| 109 | Compare videos | yes | same definition | 617 |
| 110 | Export | yes | file equals screen | 618 |

## Selling

| No | Parameter | YouTube today | Our pass mark | Pocket |
|---|---|---|---|---|
| 111 | Creator can charge for a series | monthly membership only | plan now, money later | 619 |
| 112 | Free codes | no | one code, one drama | 620 |
| 113 | Seller steps | partner programme | clear list, no follower minimum planned | 621 |
| 114 | Earnings view | yes | preview from real interest, marked as a preview | 622 |
| 115 | Access after paying is exact | yes | grant per drama or episode | 117 |
| 116 | End of access | yes | within one pass life | 305 |
| 117 | Refund-safe records | yes | one source per grant | 117 |
| 118 | Clear lock before the wall | members mark | seen on the grid from episode 6 | 118 |
| 119 | Copy protection | DRM for films | signed pass, session mark, sharing limit; DRM is decided with payments | 320 |
| 120 | Money records ready | yes | grants and audit hold what payments will need | 722 |

## Safety

| No | Parameter | YouTube today | Our pass mark | Pocket |
|---|---|---|---|---|
| 121 | Unsafe video never goes public | automatic checks | 0 misses on the planted set, held when unsure | 221 |
| 122 | Accuracy is known | private | miss and false-hold rates written down | 222 |
| 123 | Covers and titles checked | yes | same gate | 223 |
| 124 | People review the unsure | yes | bound to the exact file | 224 |
| 125 | Age limits | yes | UA16 needs the step | 716 |
| 126 | Child safety lane | yes | top of the list | 715 |
| 127 | Spam and bots | yes | test bot stopped, shared mobile address safe | 723 |
| 128 | Fake accounts | yes | route without an account | 714 |
| 129 | AI-made label | yes | over the whole episode, cannot be switched off | 713 |
| 130 | Fast takedown | yes | unreachable in 60 s | 704 |

## Rights and law

| No | Parameter | YouTube today | Our pass mark | Pocket |
|---|---|---|---|---|
| 131 | Copyright claim | yes | dates to both sides | 709 |
| 132 | Counter-claim | yes | yes | 709 |
| 133 | Match of stolen copies | Content ID | re-encoded copy is caught | 711 |
| 134 | Music declaration | yes | release waits for it | 712 |
| 135 | Reports with receipt | yes | even when signed out | 701 |
| 136 | Appeal to a different person | yes | first reviewer refused | 707 |
| 137 | Strikes | three strikes | shown to the creator with an end date | 708 |
| 138 | Grievance officer for India | yes | page and monthly report | 724 |
| 139 | Content rating | age limit only | U, UA7, UA13, UA16 on every drama | 110 |
| 140 | Legal clock for removals | yes | 2 h, 3 h, 24 h, 36 h and 7 day clocks, checked by a lawyer | 705 |

## Privacy and account

| No | Parameter | YouTube today | Our pass mark | Pocket |
|---|---|---|---|---|
| 141 | Sign-in | Google account | phone number and PIN | 121 |
| 142 | Forgot access | yes | one-time code | 122 |
| 143 | Phones list | yes | end one, end all | 123 |
| 144 | Watch without an account | yes | free episodes, yes | 302 |
| 145 | Delete account | yes | in app and on the web | 719 |
| 146 | Get my data | Takeout | one file | 720 |
| 147 | History pause | yes | holds | 505 |
| 148 | Consent record | yes | missing means no | 718 |
| 149 | Nobody sees who watched | yes | creators see totals only | 614 |
| 150 | Staff access is limited and logged | yes | role, expiry, log | 721 |

## Reach

| No | Parameter | YouTube today | Our pass mark | Pocket |
|---|---|---|---|---|
| 151 | Hindi and English app | 80 languages | two first, more by file | 822 |
| 152 | Drama languages | all | 14 Indian languages to start | 110 |
| 153 | Screen reader | yes | every screen | 822 |
| 154 | Large text | yes | 200% without a cut word | 822 |
| 155 | Low data use | yes | under 4 MB a minute at 360p | 314 |
| 156 | Old phones | yes | Android 8 and up | 824 |
| 157 | Small app | large | under 25 MB | 824 |
| 158 | Tablet and fold | yes | not stretched | 823 |
| 159 | Web watching | yes | shared links play the free episodes | 322 |
| 160 | iPhone app | yes | after Android; the web link covers it first | 921 |

## Scale

| No | Parameter | YouTube today | Our pass mark | Pocket |
|---|---|---|---|---|
| 161 | One million watching at once | far more | the measured model passes | 904 |
| 162 | Free plays need no server call | private | 0 calls | 302 |
| 163 | Hit release at one second | yes | under 50 origin calls per 100,000 opens | 309 |
| 164 | Watch records under load | yes | 30,000 batches a second kept | 501 |
| 165 | Counters under load | yes | 20,000 likes a second | 508 |
| 166 | Alert to a million followers | yes | one row, paced sending | 519 |
| 167 | Feed reads | yes | 5,000 a second at the origin | 425 |
| 168 | A server restarts | not seen | 0 failed plays | 907 |
| 169 | Database fails | not seen | plays continue | 906 |
| 170 | Video supplier fails | own network | second supplier by runbook | 908 |

## Running it

| No | Parameter | YouTube today | Our pass mark | Pocket |
|---|---|---|---|---|
| 171 | Alerts | yes | each one fired on purpose | 912 |
| 172 | One dashboard | yes | play success, stalls, queue, spend | 913 |
| 173 | Backup restored for real | yes | removals replayed first | 915 |
| 174 | Roll back | yes | under 5 minutes | 918 |
| 175 | Old app versions work | yes | last two pass | 918 |
| 176 | Key change without a break | yes | 0 failed plays | 916 |
| 177 | Attack test | yes | high findings closed | 920 |
| 178 | Cost is known | private | rupees per hour at three sizes | 911 |
| 179 | Cost limit holds | private | 540p at the daily limit | 324 |
| 180 | Help for creators | yes | Hindi and English | 624 |
