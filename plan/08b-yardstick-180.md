# The yardstick: 180 parameters, 100 points each

Generated from `plan/depth/parameters.csv`; do not edit. 100 is YouTube's own level for vertical drama; the owner's mark is 90. "Alone" is the most our own build and real phones
can prove before an owner's account, a paid contract or real viewers are needed. The checks behind each line are in `plan/depth/checks.csv`.


## Start and smoothness

| No | Parameter | YouTube today | Pockets | Alone | What 90 hangs on |
|---|---|---|---|---|---|
| 1 | First picture after a tap | YouTube: very fast on good networks, no number published; Meta keeps neighbouring Reels ready in memory with the Media3 preload manager | 34 | 80 | Hangs on a real cheap phone at p95 1 s with cold sockets; interleaved segments and an open connection were missing. Last 20 points need the paid run at 100,000 and real starts |
| 2 | Swipe to the next video | YouTube: the next Short is ready before the swipe; TikTok's guide loads the first 5 s of the next 2 and the previous 1 | 24 | 100 | Holds at 90 if the cheap phone can keep a second decoder ready; on phones with one decoder the 300 ms mark is at risk. Feed waste is now counted |
| 3 | Stalls while playing | YouTube: stalls are rare; it publishes no rate | 23 | 80 | 80 until 1,250 real hours exist; hit share was shown on one edge place only, now on 12 |
| 4 | Play success | YouTube: close to every tap plays; it publishes no rate | 44 | 80 | 80 until 50,000 real taps exist; IPv6-only networks, private DNS and login Wi-Fi were untested |
| 5 | Seek inside a video | YouTube: drag the bar with preview pictures; double tap skips 10 s; no speed number published | 15 | 100 | Holds on good 4G; a far seek reads its 6 s segment from the start, so p95 500 ms needs the 270 size and interleaved files |
| 6 | Quality changes by network | YouTube: Auto changes the quality to suit the conditions; data saver starts faster at a lower picture | 30 | 100 | Holds after the fix of the first segment: a new phone starts at 360, which cannot run on 400 kbit/s. The mean rate now counts TVs and 2x |
| 7 | Smooth picture on a cheap phone | YouTube: plays well on cheap phones, no number; Android counts a screen frame over 16 ms as slow and over 700 ms as frozen | 18 | 100 | Hangs on real 2 to 3 GB phones: 60 of 100 points have no meaning on an emulator |
| 8 | App opens cold | YouTube: opens fast, no number published; Google Play marks a cold start of 5 s or more as bad | 26 | 100 | Holds if the history question of ruling 25 waits until after the first episode; 55 points need the cheap phone |
| 9 | Next episode by itself | YouTube: autoplay for videos; automatic scroll to the next Short exists but is off by default on phones; autoplay stops after 30 minutes without a touch on mobile data and 4 hours on Wi-Fi | 20 | 100 | Holds; 300 ms between episodes needs the second player warm, as in 002 |
| 10 | Return to the same second | YouTube: continue watching where the viewer stopped, and across devices for Premium members | 22 | 100 | Holds |

## Picture and sound

| No | Parameter | YouTube today | Pockets | Alone | What 90 hangs on |
|---|---|---|---|---|---|
| 11 | Qualities offered | YouTube: 144p to 8K; upload advice is 5 Mbit/s for 720p and 8 Mbit/s for 1080p | 23 | 100 | Holds; the VMAF tool is not on this machine and must be added for tests |
| 12 | Vertical first | YouTube: vertical is a Shorts format of up to 3 minutes inside a wide-video app; Shorts series with episodes came in September 2026 | 14 | 100 | Was false as written: 9:16 cannot fill 20:9 with 8% cut a side. Holds with the strip below |
| 13 | Rotation and shape are right | YouTube: the player fits itself to the size of the video | 11 | 100 | Holds; one yes for the same bars in 100 episodes was missing |
| 14 | Even loudness | YouTube: turns loud videos down to about -14 LUFS as measured by others and does not lift quiet ones; Google publishes no number | 11 | 100 | Holds after the -35 LUFS case was taken out, which broke our own 15 dB limit |
| 15 | Newer, smaller codecs | YouTube: serves H.264, VP9 and AV1; it does not say which phones get which | 10 | 100 | In danger: H.264 only at launch gives about 30 of 100. AV1 live gives 90 at most, because its 15% less traffic (015.6) is unlikely with few hardware decoders; full marks need HEVC and a lawyer's yes |
| 16 | Sharp covers | YouTube: thumbnail 3840 x 2160, for Shorts 2160 x 3840, up to 50 MB, at least 640 pixels | 15 | 100 | Holds with the new widths; 25 KB at SSIM 0.95 for a 360 wide cover is the tight number, not measured yet |
| 17 | Many sound tracks | YouTube: many audio tracks on one video or Short, picks the viewer's language by watch history, switch in the player; Hindi originals are dubbed by machine only into Bengali and English | 18 | 90 | Holds at 90 with creators' dubs; YouTube dubs by machine for free and we do not |
| 18 | Seek preview pictures | YouTube: a small picture follows the finger on the bar | 10 | 100 | Holds; picture size of the strip was not written down |
| 19 | Speed without a squeaky voice | YouTube: a speed menu from 0.25x to 2x, and hold for 2x; automatic speed only for Premium members with English videos | 12 | 100 | Holds |
| 20 | Sound continues in small window | YouTube: sound goes on in the small window for all users for everything except music; sound with the screen off is for paying members | 10 | 100 | Holds; hangs on battery savers of three phone makers |

## Player controls

| No | Parameter | YouTube today | Pockets | Alone | What 90 hangs on |
|---|---|---|---|---|---|
| 21 | Play, pause, scrub | YouTube: tap for controls on videos; since June 2026 a tap on a Short pauses it and offers quick mute | 10 | 100 | Was split between 100 ms and double tap; holds with the play sign shown only while paused. Quick mute was missing |
| 22 | Double tap to like or skip | YouTube: on videos a double tap left or right skips 10 s; on Shorts a double tap likes, now with a heart | 13 | 100 | Holds; a Shorts viewer who double taps at the side jumps 10 s instead of liking, by our own choice |
| 23 | Long press for speed | YouTube: hold anywhere on a video for 2x and lift to stop; Shorts got double speed in June 2026 | 5 | 100 | Holds |
| 24 | Choose quality | YouTube: Auto, Higher picture quality, Data saver and Advanced, set apart for mobile data and Wi-Fi | 18 | 100 | On paper only for good networks: data saver is on by default on mobile data, so a new viewer sees 360. One line and one tap now tell him |
| 25 | Captions on, off, size | YouTube: one tap on or off, size and style follow the phone's caption settings, a show-when-muted switch, and automatic translation | 16 | 100 | Holds; machine captions are 300 ms exact, not 100, and the check now says so |
| 26 | Small window | YouTube: opens when the app is left during play, free for all users for non-music videos and Shorts, can be turned off in settings | 10 | 100 | Holds |
| 27 | Lock screen and headphone buttons | YouTube: lock screen and background play are for Premium members; others lose the video when the screen locks | 6 | 100 | Holds |
| 28 | Cast to TV | YouTube: cast button in the player on the same Wi-Fi, phone becomes the remote, queue without stopping, voice search | 15 | 65 | 65 without others: a real TV, a Google Cast account and ten homes decide. No code pocket can lift it to 90 |
| 29 | Sleep timer | YouTube: a timer in the player settings pauses the video after the chosen time, with a silent note and a way to reset it | 5 | 100 | Holds; keeping the screen on in play had no pocket |
| 30 | Clean screen mode | YouTube: since June 2026 Shorts have a clear screen mode that hides buttons and text for a while | 5 | 100 | Holds; a tap in clean screen now has one meaning |

## Feed and home

| No | Parameter | YouTube today | Pockets | Alone | What 90 hangs on |
|---|---|---|---|---|---|
| 31 | Personal home feed | Home is built mainly from watch history, plus search history, follows, likes, dislikes, not interested and surveys; with history off or empty it shows no recommendations; no speed or quality number published | 43 | 80 | 80 without people; hangs on the yes to history (VD-422.231) and on open logs instead of planted tastes; the last 20 need 1,000 real viewers |
| 32 | Swipe feed | Shorts feed is personal, built for variety because people flip through hundreds of videos; repeat rate and swipe speed not published | 33 | 100 | hangs on the size of the launch catalogue and on the 500 ms swipe on a real cheap phone; VD-805.04 accepts 800 ms for the same swipe |
| 33 | New creators get seen | A new Short is first shown to a seed audience and then grows or fades; the size of that audience is not published | 16 | 90 | holds for big languages; the last 10 need 100 real dramas, and small languages cannot give 500 shows in 48 hours |
| 34 | Not interested | Not interested and don't recommend channel on each card; taking it back means finding it in Google My Activity | 20 | 100 | holds |
| 35 | Continue watching row | Known: resumes a part-watched video and shows a red progress line; exact rules and speed not published | 24 | 100 | holds once a swipe past makes no card (VD-408.14); until locked episodes can be opened the row will fill with locked cards |
| 36 | Following feed | Subscriptions feed shows recent uploads with a dot for new content; a Most relevant block on top drew complaints in February 2026; about 2,000 channels at most, 75 new follows a day | 15 | 100 | holds |
| 37 | Topic chips | Topics on Home and beside the video narrow the feed by subject; the help page offers them on a computer, the phone app shows chips too (known); rules for order not published | 13 | 100 | holds on test data; with 20 Hindi dramas at launch most genre chips stay hidden by the rule of 10 |
| 38 | Related videos | Up next is based mainly on the video being watched; quality number not published | 14 | 90 | 90 without people; exactly at the line, so no other check may fail |
| 39 | First feed for a new person | A person with no watch history gets no home recommendations and is told to search or start watching | 16 | 90 | hangs on 200 real new viewers and on the history question staying inside 5 taps |
| 40 | Feed still works when ranking is down | Known: the feed keeps working through most faults; how it falls back and how fast is not published | 25 | 100 | holds |

## Search

| No | Parameter | YouTube today | Pockets | Alone | What 90 hangs on |
|---|---|---|---|---|---|
| 41 | Search by title | Ranks by relevance (title, tags, description, content), engagement (watch time for that search) and quality; own history may change the order; speed not published | 25 | 100 | holds after actors, story words and Roman typing for 8 more scripts; load is 2,550 calls a second, not 1,700 |
| 42 | Hindi and Roman Hindi | Known: finds Hindi titles from Roman typing in common cases; no method or number published | 14 | 90 | 90 without people; hangs on the word set being picked by somebody who did not write the key rule |
| 43 | Spelling slips | Known: corrects spelling and offers search instead for the typed word; no number published | 10 | 100 | holds for Hindi and English; the speed of the small word table is not measured yet |
| 44 | Suggestions | Known: suggestions from popular and own searches while typing; after own history is cleared those stop showing; speed not published | 15 | 100 | holds |
| 45 | Filters | Since January 2026: type (with Shorts), duration (under 3, 3 to 20, over 20 minutes), upload date from today, features, and Prioritize by relevance or popularity; last hour and rating sort removed | 11 | 100 | holds |
| 46 | Voice search | Known: a microphone in search takes spoken words in the chosen language; hit rate not published | 7 | 85 | 85 without people, so 90 is impossible before 20 real speakers were counted |
| 47 | Search history control | Remove one, delete by time range, pause; deleting with the DELETE button also deletes watch history of the same period; deleted searches stop acting on recommendations | 14 | 100 | holds; a lawyer must confirm the one-year log line |
| 48 | Channel in results | Channels appear as a result type and as a filter; relevance and channel quality decide the place; exact handle rule not published | 17 | 100 | holds |
| 49 | Trending searches | The Trending page and Trending Now list were closed in July 2025 for falling visits; only charts per category remain | 10 | 100 | holds, but at 800 people a day the list stays empty: 100 different people a day per word is rarely met |
| 50 | Empty result helps | Known: says no results found and suggests other words; not published | 11 | 100 | holds |

## Series tools

| No | Parameter | YouTube today | Pockets | Alone | What 90 hangs on |
|---|---|---|---|---|---|
| 51 | Drama as a real object | Since 23 September 2026 Partner Program creators can group Shorts into seasons and episodes with custom thumbnails and in-order play, on phone, web and TV; limits not published | 46 | 100 | holds |
| 52 | First five free, always | No such rule on YouTube; drama apps give about 9 free episodes, 5 to 15 by show | 37 | 100 | holds |
| 53 | Next episode is always right | Shorts series play in order; a playlist follows its list; what happens at a missing or private episode is not published | 30 | 100 | holds; the 500 ms change needs a real phone |
| 54 | Follow one drama | Only a channel can be subscribed; no page read shows a follow for one series | 16 | 100 | holds |
| 55 | New-episode alert per drama | A bell per channel with all, personalised or none; none per series found; delivery time not published | 33 | 75 | 75 without the owner: Firebase project and 10 phones decide it; then the urgent mark and the pace of a release evening |
| 56 | Release calendar | Only premieres show a date and countdown, one video at a time, and Shorts are not supported | 15 | 100 | holds |
| 57 | Complete or running mark | None found on YouTube; drama apps mark finished shows on the cover | 14 | 100 | holds |
| 58 | Trailer | A channel can have a trailer for people who do not follow it; a series trailer was not found | 16 | 100 | holds after the UA16 trailer is closed |
| 59 | Locked episode with a clear wall | Members-only videos ask for a channel membership; since autumn 2026 a viewer can join inside a Shorts series and go on watching | 40 | 90 | 90 without the owner's edge account; a wall that nothing can open for money is still a dead end for the viewer |
| 60 | Whole-drama download | Downloads need Premium; they play up to 29 days without a connection, in some countries 48 hours; a whole-series button was not found | 25 | 100 | holds with 7 days; YouTube gives up to 29 days without a contact, our ruling chooses the takedown over the longer life |

## Community

| No | Parameter | YouTube today | Pockets | Alone | What 90 hangs on |
|---|---|---|---|---|---|
| 61 | Likes | YouTube: like and dislike on videos and on comments, counts checked and corrected later, signed-in viewers only | 18 | 100 | holds; likes of a planted ring are left out of the count and of its recount alike, and the load run names the open-loop driver |
| 62 | Comments and replies | YouTube: public comments with threaded replies, edit, delete, On, Pause or Off for each video, a slow-down of up to 24 hours for repeat offenders | 25 | 100 | hangs on 062.6: under 1 percent at the API is untrue for a long tail of episodes with a 10 s page; now 5 percent and 200 queries |
| 63 | Comment sorting and pin | YouTube: Top or Newest on the watch page; a creator can pin one comment, a new pin replaces the old one | 11 | 100 | holds once the watch record gains a comments-opened field (063.4 counted viewers from a field nobody sent) |
| 64 | Creator heart and tools | YouTube: creator heart, pin, hide a user from the channel, approved users, blocked words, comments On, Pause or Off for each video | 15 | 100 | holds; the open-comments filter and a new-comment line were missing for a creator with 100 episodes |
| 65 | Held comments | YouTube: hold for review None, Basic, Strict or Hold all; blocked words and links; held comments are kept up to 60 days | 18 | 85 | 85 without two Indian readers who mark 2,000 comments; code alone cannot reach 90 |
| 66 | Mentions | YouTube: @handle in comments, posts and titles; the person gets an inbox entry, not for every mention; mentions can be switched off in privacy settings | 13 | 100 | holds with the blocked person's comments hidden on the blocker's phone |
| 67 | Creator posts and polls | YouTube: posts with text, up to 10 images, polls of up to 4 choices, quizzes, video and playlist posts, scheduling, a daily limit | 13 | 100 | holds; quizzes stay left out |
| 68 | Premiere with countdown | YouTube: watch page before the start, countdown, live chat with replay, reminders about 30 minutes before and at the start, rewind but no skip ahead; Shorts are not supported | 18 | 100 | most in danger: the start second of a million phones and their comment stream pass the edge's usual 250,000 requests a second unless loading is spread; real proof needs the edge contract |
| 69 | Share with a good preview | YouTube: share sheet with link, start time and apps; preview shows thumbnail and title | 28 | 85 | 85 without the owner's domain and app signing key; gone links now 410 |
| 70 | Public counts are honest | YouTube: a view counts the moment a video starts; counts may slow, freeze or be corrected while plays are checked; from November 2026 public views also include estimated people watching together on TV | 24 | 100 | holds with ruling 4's view in the check; public number and recount use one robot rule |

## Library

| No | Parameter | YouTube today | Pockets | Alone | What 90 hangs on |
|---|---|---|---|---|---|
| 71 | Watch history | YouTube: list, search, remove one, clear all, pause, delete by itself after a chosen time, also for signed-out viewers; history feeds the recommendations | 23 | 100 | holds; 071.6 hangs on the last-episode-per-drama read over 10,000 rows in 20 ms |
| 72 | Watch later | YouTube: a private Watch later list that can be sorted and cleaned of watched videos | 19 | 100 | holds |
| 73 | Playlists | YouTube: public, unlisted or private playlists, order by dragging, friends may add, a daily cap on new public ones; a list of only Shorts cannot be reordered | 14 | 100 | holds with the Save sheet; before it no pocket let a viewer add what he watches to a list |
| 74 | Offline downloads | YouTube Premium only: up to 29 days offline, 48 hours in some countries, chosen quality, downloads go on after a lost connection, removed videos go at the next sync | 35 | 100 | hangs on real phones (55 points): sealed files, 6 hour limit and restarts on makers that kill apps |
| 75 | Same place on two phones | YouTube: the place in a video follows the account over its devices; no delay is stated | 15 | 100 | holds; hangs on the pause record leaving the phone within 5 s |
| 76 | Guest history kept at sign-in | YouTube: a signed-out history exists on the device and can be paused or cleared; the page says nothing about joining it to the account | 14 | 100 | holds |
| 77 | Finished mark | YouTube: a red progress line on watched videos, no mark for a finished series | 11 | 100 | holds |
| 78 | Removed video is explained | YouTube: a grey card with a short reason such as removed by the uploader or private; unavailable items can be hidden in lists | 26 | 100 | holds after ruling 20: three reasons, 410 for once public, no title; a drama held for review has no honest reason among the three |
| 79 | Notifications list | YouTube: a bell with an inbox of new videos, comments, replies and a Mentions tab; bell levels All, Personalised and None for each channel | 25 | 100 | holds with the replies view and the creator's comment line |
| 80 | Quiet hours | YouTube: off by default; the viewer can turn on one daily digest at a chosen time, and a separate setting silences sound for chosen hours | 16 | 85 | 85 without the owner's Firebase project; default hours corrected to 23:00 |

## Upload

| No | Parameter | YouTube today | Pockets | Alone | What 90 hangs on |
|---|---|---|---|---|---|
| 81 | Resume after network loss | YouTube: an upload goes on from the last byte the server has; the session ends after a time that is not stated and then the file starts from zero | 30 | 100 | holds |
| 82 | Upload from a phone in the background | YouTube: upload from the app, Wi-Fi only or mobile data as a setting; an upload closed before its details are finished stays as a draft | 21 | 100 | hangs on three real phones (60 points) of makers that stop background work |
| 83 | Many files at once | YouTube: up to 15 files at a time, with a daily limit for each channel | 22 | 100 | holds |
| 84 | Large files | YouTube: up to 256 GB or 12 hours for verified accounts, 15 minutes for others | 36 | 100 | hangs on 5 real 4 GB runs on a phone and in a browser |
| 85 | Processing status | YouTube: low quality is ready first, 1080p and 4K follow and may take several hours; the exact stage is shown in the studio | 30 | 100 | hangs on 5 qualities in 5 minutes on 4 cores, a number stretched from a three-quality clip; measure first |
| 86 | Checks before publishing | YouTube: copyright, ad and likeness checks run in the background; a video may be published while they still run | 33 | 100 | hangs on the judge staying under 2 minutes with ruling 33's extra frames on one core |
| 87 | Custom cover | YouTube: own thumbnail up to 50 MB, vertical 2160 by 3840 for Shorts; tests of up to 3 titles and thumbnails, but not for Shorts | 22 | 100 | holds; a cover test needs 200,000 showings a cover, so most dramas will read Not enough yet |
| 88 | Captions upload | YouTube: more than ten file kinds, among them SRT and WebVTT in plain UTF-8, many languages, an editor in the studio | 15 | 100 | holds with 14 languages |
| 89 | Automatic captions | YouTube: made by machine for many languages, Hindi among them, also for Shorts; the creator is told to check them; no accuracy is published | 13 | 75 | 75 without Hindi speakers who write down 20 clips; if the free models miss 20 percent word error nothing ships and it stays under 90 |
| 90 | Replace the video, keep the link | YouTube: not possible; a new upload gets a new address, only trimming and changing details are offered | 27 | 100 | holds; origin numbers count only with the real number of edge places |

## Studio

| No | Parameter | YouTube today | Pockets | Alone | What 90 hangs on |
|---|---|---|---|---|---|
| 91 | One dashboard | YouTube Studio opens on a dashboard with a snapshot of analytics, content and comments; checks and restrictions sit on each video | 25 | 100 | Holds after the newest-episode card and Studio search were added; without them it was a blocker list, not a dashboard. |
| 92 | Bulk edit | YouTube Studio on a computer changes one field (title, description, tags, visibility, language, comments and more) on all ticked videos; no limit or undo is published | 19 | 100 | Holds: the edit inside one drama is strong; edits over ticked dramas were missing and are added. |
| 93 | Schedule | YouTube sets a private video public at a chosen date, time and time zone; during a strike the video stays private and must be scheduled again; precision is not published | 23 | 100 | Hangs on 115.04 and 309.12, proven only at the edge double so far; four copies of the same proofs dropped, the notify choice added. |
| 94 | Release plan for a series | No release plan was found: each video is scheduled alone; Shorts series groups seasons and episodes in order | 17 | 100 | Holds; no YouTube counterpart, and 606.17 needs the open-loop driver of VD-902. |
| 95 | Drafts and private | YouTube keeps drafts, and private videos are seen only by the owner and people invited by email; private videos take no comments | 32 | 100 | Hangs on the row policies of 623.02 and the edge refusing drafts; text now follows the 410 ruling. |
| 96 | Unlisted link | YouTube: anyone with the link can see and share an unlisted video; the help page names no way to cancel a link | 18 | 100 | Hangs on 608.01: unlisted dramas leaked through alerts, following feed and history until 608.431. |
| 97 | Team roles | YouTube has seven channel roles: owner, manager, editor, limited editor, subtitle editor, viewer and limited viewer | 26 | 100 | Holds with 623.01 and 623.02; hand-over of a channel was impossible and is added. No manager role between owner and editor. |
| 98 | End screens | YouTube shows up to 4 elements in the last 5 to 20 seconds of a video of at least 25 seconds; "best for viewer" can choose; other shapes than 16:9 may have fewer | 13 | 100 | Holds; the taps count only if the phone sends the end card fields from the first version (501.10). |
| 99 | Cover testing | YouTube tests up to 3 titles and thumbnails on long videos, winner by watch-time share, within two weeks, on a computer only; Shorts are not eligible | 15 | 90 | Exactly 90 with no reserve: 10 points need 20,000 real showings per cover; any other miss lands under 90. Titles are not tested, YouTube does. |
| 100 | Studio on the phone | The YouTube Studio app has dashboard, content editing, analytics, comments with replies and Earn; cover testing and course tools need a computer | 32 | 100 | Hangs on 70 device points (100.1, 100.2, 100.3, 100.6) that no emulator can prove: three real phones are needed. |

## Numbers for creators

| No | Parameter | YouTube today | Pockets | Alone | What 90 hangs on |
|---|---|---|---|---|---|
| 101 | Views | YouTube counts a view the moment a video starts, in all formats; low-quality plays are thrown out, counts may freeze while checked, and from November 2026 public counts include estimated co-views on TV | 28 | 100 | Hangs on the bot rule 507.07 against 507.08: a shared mobile address looks like a farm. 10 starts and 7 offline days now agree everywhere. |
| 102 | Watch time | YouTube shows watch time and average view duration in the Engagement tab; the delay of these numbers is not published on that page | 22 | 100 | Holds after 806.18 and 610.02 were made one rule; past days can be rebuilt for 3 days only, and the check now says so. |
| 103 | Where viewers leave | YouTube shows the share still watching, intro at 30 seconds, top moments, spikes and dips; key moments need a 60-second video and 100 views; data takes 1 to 2 days | 12 | 100 | Holds; the 1 hour curve needs the grouped update of 611.10 inside the worker share of 904.07. |
| 104 | Live numbers | YouTube Studio's realtime report covers the last 48 hours and the last 60 minutes with top videos and follower count; its delay is not published | 11 | 100 | Holds after top episodes and follower count were added; 5 minutes include the 30 s send of the phone. |
| 105 | Traffic sources | YouTube splits views into browse, search, suggested, Shorts feed, playlists, channel pages, end screens, notifications, external sites and direct or unknown | 18 | 100 | Hangs on one word list in phone, table and page (803.13 had another one); seen and tapped was missing and is added. |
| 106 | Audience groups | YouTube shows new, casual and regular viewers, age, gender, places, caption languages and when viewers are online; it hides groups under a limit it does not publish | 9 | 100 | Holds by our own yardstick; a creator will still miss age and gender, which the head left out on purpose. |
| 107 | Episode to episode walk | YouTube has no episode funnel; its Shorts series gives order and seasons but no published report | 12 | 100 | Holds; it needs one row per person and drama from the first day, it cannot be rebuilt later. |
| 108 | Interest in locked episodes | YouTube shows no count of people who wanted a members-only video; short drama apps publish none either | 12 | 100 | Holds if 501.10 and 612.01 ship before the first public drama; lost first days never come back. |
| 109 | Compare videos | YouTube advanced mode compares videos or groups of up to 500 items over a chosen period, with a first 24 hours report | 10 | 100 | Holds after likes, comments, shares and followers per episode were added. |
| 110 | Export | YouTube exports the current view to a file, at most 500 rows; more needs its Reporting API | 9 | 100 | Holds; the 10 device points need a real phone. |

## Selling

| No | Parameter | YouTube today | Pockets | Alone | What 90 hangs on |
|---|---|---|---|---|---|
| 111 | Creator can charge for a series | YouTube points creators to monthly channel memberships (up to 6 levels) for members-only episodes; no price per series; joining inside the episode was announced on 27 October 2026 | 12 | 85 | Cannot reach 90 now: 85 at most until a real payment (15 points, owner). Blocks had no matching access, added. |
| 112 | Free codes | YouTube has no codes; its nearest thing is gifted memberships: up to $9.99, one month, no refund, given to viewers who opted in | 17 | 100 | Holds; 15 device points need a real phone, and 500 codes shown once had no way out of the screen, added. |
| 113 | Seller steps | YouTube Partner Program asks for 1,000 subscribers plus 4,000 watch hours or 10 million Shorts views in 90 days, no strikes and 2-step verification | 10 | 85 | Cannot reach 90 now: 85 at most until company, payment supplier and tax adviser exist. |
| 114 | Earnings view | YouTube's Revenue tab shows estimated revenue from ads, memberships, Premium and Super Chat | 9 | 85 | Cannot reach 90 now: 85 at most until one real month of sales; the preview itself holds. |
| 115 | Access after paying is exact | YouTube: anyone finds a members-only video, only members at the right level can watch it | 29 | 85 | Cannot reach 90 now: 85 at most; the rule is well proven, real payments (15 points) are missing. |
| 116 | End of access | YouTube: after cancelling, a member keeps the perks until the end of the billing cycle | 36 | 100 | Hangs on the block list at the real edge (809.22) and one real phone for the clock test; 620.10 and 123.04 contradicted the pass life. |
| 117 | Refund-safe records | YouTube gives no money back for a part-used month and names unauthorised charges and broken perks as the refund cases; what happens to access after a refund is not published | 13 | 90 | Exactly 90 with no reserve: the last 10 points are real refunds; one miss lands under 90. |
| 118 | Clear lock before the wall | YouTube shows title and cover of a members-only video to everyone, but only members can play it | 21 | 100 | Holds; four pockets prove the same grid, one test may close them. |
| 119 | Copy protection | YouTube uses DRM for films; protection of members-only episodes is not published | 38 | 85 | Cannot reach 90 now: 85 at most without DRM (owner), and only 65 if the supplier's lines come late, because 119.2 then fails. |
| 120 | Money records ready | YouTube shows partners estimated revenue by type; its inner money records are not published | 12 | 100 | Holds; the chain needs its last link outside the database (722.11), else the database owner can rewrite it. |

## Safety

| No | Parameter | YouTube today | Pockets | Alone | What 90 hangs on |
|---|---|---|---|---|---|
| 121 | Unsafe video never goes public | YouTube: scans at publish time, sends likely breaks to people, blocks known bad files by fingerprint; the uploader may publish while checks still run | 42 | 90 | hangs on 122: without a measured judge and the new person step (222.534) the 50 held files are true only for test patches; blood, spoken and painted words were missing; 10 points need real views |
| 122 | Accuracy is known | YouTube: publishes a violative view rate (about 0.08 to 0.12 percent in 2023 and 2024) but not the miss rate of its judge | 21 | 75 | in danger: 75 without people; 25 points need 2,000 labelled frames, and the free model may miss the mark; then 222.534 keeps a person on every episode |
| 123 | Covers and titles checked | YouTube: thumbnails, titles and descriptions fall under the same rules; a bad thumbnail is removed and can be appealed | 31 | 100 | holds for Hindi and English; the other 12 languages hang on signed word lists (223.543) |
| 124 | People review the unsure | YouTube: trained teams in many languages review around the clock, with specialists for child safety and hate, and quality checks on reviewers | 23 | 90 | in danger: exactly 90 without shifts, so one failed check loses it; a held item in Tamil waits until somebody reads Tamil |
| 125 | Age limits | YouTube: age-restricted videos cannot be seen signed out or under 18, most other sites cannot play them, the creator can appeal | 38 | 100 | holds; the step is the viewer's own word, a law that asks for proof changes everything |
| 126 | Child safety lane | YouTube: own rules for minors, specialist reviewers, fingerprint match of known abuse video, reports to the US centre NCMEC | 26 | 90 | in danger: exactly 90 without the owner; 126.3 hangs on an age model nobody has measured (715.533) |
| 127 | Spam and bots | YouTube: bans bought views, bots, sub-for-sub and repeated comments; removes spam by machine; strikes or ends channels | 55 | 100 | hangs on 723.02 and 723.11 together: one count over all processes that still keeps the bot off the database |
| 128 | Fake accounts | YouTube: bans copying a person, brand or channel; anyone can report; a person whose face or voice is copied has a separate privacy form | 26 | 100 | holds now that a mob cannot hide a hit; impersonation reports still hide first, 3 a phone and 10 an address |
| 129 | AI-made label | YouTube: creators must say when realistic content is AI-made; the label may show in the player or the description; labels from C2PA data, own tools or manual review cannot be changed | 15 | 100 | holds since a pocket writes the tag; before it 15 points stood on a tag nobody wrote |
| 130 | Fast takedown | YouTube: takes down after review; it publishes no time to removal and removed videos stop playing for all | 65 | 80 | in danger: 80 until the owner's edge account gives 20 of 20 from 5 cities; a wholly loaded episode now stops through the watch record |

## Rights and law

| No | Parameter | YouTube today | Pockets | Alone | What 90 hangs on |
|---|---|---|---|---|---|
| 131 | Copyright claim | YouTube: web form for anyone, Copyright Match Tool for owners (archive, write to the channel, ask for removal, 50 at a time), Content ID for large owners | 14 | 100 | holds if a lawyer confirms 36 hours and 21 days |
| 132 | Counter-claim | YouTube: uploader sends a counter notification; the claimant has 10 US business days to show legal action, or the video returns | 7 | 100 | holds under the same lawyer's word on the automatic return |
| 133 | Match of stolen copies | YouTube: Content ID scans every upload against owners' sound and picture files; owner blocks, earns from it or tracks; about 2.5 billion claims in 2025 | 19 | 100 | hangs on 95 of 100 altered copies with our own prints, unmeasured; dramas from other apps are caught only with reference files |
| 134 | Music declaration | YouTube: copyright check on upload, disputes, a free audio library; no music question of its own at release | 13 | 100 | holds; an unknown commercial song passes on the creator's word |
| 135 | Reports with receipt | YouTube: report video, Short, comment, post, channel; reports are anonymous; status sits in Report history on a computer; Shorts reports ask to sign in | 17 | 100 | holds |
| 136 | Appeal to a different person | YouTube: one appeal per strike, within 6 months; removed items within 1 year; it does not say who reviews the appeal | 27 | 95 | holds; needs two real reviewers every day |
| 137 | Strikes | YouTube: first a warning, then 1 week without uploads, 2 weeks for the second strike in 90 days, channel may end at the third; each lasts 90 days; training can clear a warning | 28 | 100 | holds with the direct end for a grave breach |
| 138 | Grievance officer for India | YouTube: page with the Resident Grievance Officer for India, a separate legal form, and a monthly report (27,762 complaints in its first month, April 2021) | 14 | 80 | in danger: 80 until a named officer who lives in India answers |
| 139 | Content rating | YouTube: only an 18+ limit and a made for kids mark; no U, UA7, UA13, UA16 ratings on creator uploads | 16 | 100 | holds |
| 140 | Legal clock for removals | YouTube: handles court and government orders by country through legal forms and publishes counts, but no time per case | 22 | 90 | exactly 90 without the lawyer's signature; night duty is the real risk |

## Privacy and account

| No | Parameter | YouTube today | Pockets | Alone | What 90 hangs on |
|---|---|---|---|---|---|
| 141 | Sign-in | YouTube: Google account with password, passkey or phone prompt; one account serves all Google apps; Android phones are often signed in already | 34 | 100 | hangs on Argon2id at 500 a second: the number of machines is worked out from a 1 in 50 run |
| 142 | Forgot access | YouTube: Google recovery questions, code to phone or mail, no limit on tries, changed recovery details can take 7 days to count | 16 | 80 | in danger: 80 until a registered SMS supplier passes on four networks |
| 143 | Phones list | YouTube: Google Account shows devices of the last few weeks with last contact time and place; sign out one device; same-name sessions are listed apart | 22 | 100 | holds; one block list line stops a running pass in 60 s |
| 144 | Watch without an account | YouTube: public videos play signed out; not age-restricted ones; history can be paused or cleared on that browser | 30 | 100 | holds as long as the question of ruling 25 stays off the player |
| 145 | Delete account | YouTube: delete the Google account or only the channel; a deleted account can be won back for a limited time that is not stated | 33 | 100 | holds; the list of legal holds needs the lawyer |
| 146 | Get my data | YouTube: Google Takeout; zip or tgz with HTML, CSV and JSON; from minutes to days, mostly the same day; link lives 7 days, 5 downloads; repeat export every 2 months | 13 | 100 | holds |
| 147 | History pause | YouTube: turn history off, remove one, clear by time range, auto-delete; videos watched while off are not saved and do not steer suggestions | 15 | 100 | holds; auto-delete may meet the one year rule of May 2027 |
| 148 | Consent record | YouTube: consent and activity choices sit in the Google Account with dates of change; India's notice duty starts in May 2027 | 21 | 85 | in danger: 85 until 22 languages are signed by a lawyer and native readers |
| 149 | Nobody sees who watched | YouTube: creators see totals, never names; age, place and gender are hidden when too few people watched; the limit is not published | 41 | 100 | holds |
| 150 | Staff access is limited and logged | YouTube: Google says staff access is limited by role and logged; details for YouTube are not published | 36 | 100 | holds only with two different admins; an owner alone cannot give a role |

## Reach

| No | Parameter | YouTube today | Pockets | Alone | What 90 hangs on |
|---|---|---|---|---|---|
| 151 | Hindi and English app | YouTube: the display language is picked from a list of 82, apart from the location setting | 28 | 90 | holds on its checks; 90 against YouTube's 82 languages hangs on whether Hindi and English menus are enough for Tamil, Telugu or Bengali viewers (ruling 16) |
| 152 | Drama languages | YouTube: any language can be uploaded; automatic dubbing from Hindi reaches only English and Bengali | 32 | 95 | holds in code; the shelf is only real with 20 Hindi and 25 other dramas under contract |
| 153 | Screen reader | YouTube: the Android app works with TalkBack and has its own Accessibility player setting; web player controls carry spoken labels | 38 | 90 | the last 10 points and the honest word come from three blind viewers and a real phone |
| 154 | Large text | YouTube: follows the phone's font size through Android's accessibility settings; no largest size is published | 24 | 100 | holds; the zoom check needs one real phone |
| 155 | Low data use | YouTube: a data saver holds mobile video at 480p or less; official guidance gives 0.7 Mbit/s for 360p and 1.1 for 480p | 30 | 100 | holds; 360 has little room: 3.86 MB a minute against 4.0, so covers and preload decide |
| 156 | Old phones | YouTube: help page asks for Android 6.0 or later on phones; July 2026 press reports disagree on a higher floor of Android 7 or 10 | 16 | 100 | hangs on one real 2 GB phone: 45 points are device checks and none can be proved on this machine |
| 157 | Small app | YouTube: size differs by phone and version; no number on the pages read | 17 | 100 | holds; push and cast libraries are the risk to 25 MB |
| 158 | Tablet and fold | YouTube: runs on Android phones and tablets with its own layouts; no layout rules published | 15 | 100 | holds; 10 points need a real tablet and a fold |
| 159 | Web watching | YouTube: full site in any newest Chrome, Firefox or Safari, from 500 kbit/s upwards | 29 | 100 | was a single page with a dead end at episode 6; holds with holder sign-in (322.631) and a front page (322.632); its note 'a full website is left out' needs the head's eye |
| 160 | iPhone app | YouTube: full native iPhone app; also works in Safari | 27 | 55 | most in danger: no pocket built the native app that 45 points measure; now 921.631 to 921.640 do, but ten pockets for an app are coarse, and the store's yes is the owner's |

## Scale

| No | Parameter | YouTube today | Pockets | Alone | What 90 hangs on |
|---|---|---|---|---|---|
| 161 | One million watching at once | YouTube: about 8 million people watched one live stream at the same time (Chandrayaan-3, August 2023), counted by YouTube India | 100 | 80 | 80 without the owner: 900 Gbit/s needs a supplier letter; machine counts were flattered by 20 records a call and a mix without search |
| 162 | Free plays need no server call | YouTube: how a play is answered is not told; 70 to 90% of cacheable Google traffic is served from caches inside the internet provider | 53 | 95 | holds for U to UA13; UA16 outage was unproved (302.631), and the edge share hangs on the second layer (310.631) |
| 163 | Hit release at one second | YouTube: a new video is public at the set time; views, likes and other numbers may appear some hours later | 34 | 90 | 10 s was proved for one drama, not for the 8 pm wave; 605.631 closes it; 10 points need the paid run |
| 164 | Watch records under load | YouTube: views are counted when play starts, checked for real people, and full numbers can take several days | 50 | 90 | holds once calls are as small as real ones; a day at one million is 1 billion rows, about 180 GB |
| 165 | Counters under load | YouTube: counts may be slowed, frozen or changed while plays are checked; the update pace follows how popular the video is | 24 | 100 | holds; 165.5 now follows the view rule |
| 166 | Alert to a million followers | YouTube: not every upload gives an alert; signals decide when to send, and the bell has all, personalised or none | 17 | 90 | holds; quiet hours and cap corrected; 10 points need the Firebase project and 10 phones |
| 167 | Feed reads | YouTube: grew by sharding its MySQL and built Vitess in 2010 to route the calls; read rates are not published | 44 | 90 | 99% at the edge hangs on a second layer or on accepting several thousand reads at the API; the origin is planned for 5,000 |
| 168 | A server restarts | YouTube: not told; users normally do not see single machine restarts | 43 | 100 | holds |
| 169 | Database fails | YouTube: not told; Google's own rule is that recovery works only when it is practised | 50 | 90 | 90 in code; the last 10 hang on a managed cluster with a real spare |
| 170 | Video supplier fails | YouTube: own network with several levels of spare; still had a playback failure of about 60 minutes on 15 October 2025 | 40 | 80 | 80 without two paid supplier accounts and a real switch in India |

## Running it

| No | Parameter | YouTube today | Pockets | Alone | What 90 hangs on |
|---|---|---|---|---|---|
| 171 | Alerts | YouTube: alert rules not told; Google's practice is to wake a person only for something urgent, seen by users and fixable | 40 | 90 | 90 in code; two named people who answer at 3 am decide the rest |
| 172 | One dashboard | YouTube: internal; Google names four signals to watch: time, traffic, errors and how full | 33 | 100 | holds; split by Indian state, not city, by ruling 5 |
| 173 | Backup restored for real | YouTube: not told; Google says recovery must be proved by regular practice, and soft delete is commonly 15 to 60 days | 24 | 90 | holds at launch size; time to restore the million-viewer size is only worked out, not proved |
| 174 | Roll back | YouTube: not told; Google's practice is a small canary share first and a ready way back | 36 | 90 | holds; the Play Console stop is the owner's |
| 175 | Old app versions work | YouTube: a version that is too old shows a message to update; if the phone cannot, the mobile website is offered | 28 | 100 | holds |
| 176 | Key change without a break | YouTube: not told; our edge supplier asks for new key added first, old key removed only after its last address has ended | 31 | 100 | holds |
| 177 | Attack test | YouTube: Google pays outside researchers for faults found in its products through its reward programme | 90 | 90 | 90 in code; the outside tester is the owner's money |
| 178 | Cost is known | YouTube: does not publish its cost for each hour watched | 44 | 85 | 85 without real bills and two written offers |
| 179 | Cost limit holds | YouTube: not told | 25 | 100 | holds as written, but it is no hard limit: 360 for all still costs about 55 to 60% of the full bill for as long as people watch |
| 180 | Help for creators | YouTube: Creator Support by chat and email in 20 languages; Hindi on weekdays 9:00 to 18:00 India time, English every day, and a help chatbot at all hours | 20 | 80 | 80 without a named support team and ten real creators |
