# Rulings of the head on the open points of the yardstick (22 Dec 2026). They bind every pocket.

1. **Ladder:** five qualities, 270, 360, 540, 720 and 1080 lines wide side (vertical 9:16). The lowest is at most 320 kbit/s with sound (64 kbit/s AAC); 360 at most 450 kbit/s video. Sound stays inside the video
   segments. Only a dubbed episode gets separate sound files, so the edge sees one request per segment for the rest.
2. **Codec:** H.264 only at launch. A second codec is a measured trial with the bill as the judge; HEVC waits for a lawyer's word on patents.
3. **UA16:** the shared drama answer holds no playable address for a UA16 drama. One age step per device gives a pass (one API call); after it a free play makes no call. U, UA7 and UA13 keep 0 calls.
4. **Views:** three numbers side by side everywhere: starts (every play), views (3 s, once per viewer, episode and day; more than 10 starts a day per viewer and episode are not counted) and engaged views (half the episode or 30 s).
   Public pages show views. Counts lag up to 60 s and are corrected by a recount, never by hand.
5. **Watch events** carry from the start: wall seen, wall tapped, "tell me when it opens", share link id, cover variant, end card shown and tapped, traffic source, and the Indian state (never the address).
6. **Cutting one viewer off in 60 s:** a small block list of passes that the edge function reads; the short pass life is the second line.
7. **Autoplay** is on inside a drama, off at its end; it stops after 30 minutes without a touch on mobile data and 4 hours on Wi-Fi.
8. **Background sound and the small window** are free for all, with the screen off too.
9. **Following feed** is newest first only; episodes released together share one card. Feed and trending never rank on freshness alone (40% of microdrama views come after 30 days).
10. **Strikes:** a warning, then 1 week, then 2 weeks without uploads, and the third strike within 90 days can end the channel; deleting the video does not lift a strike.
11. **Copyright clocks** follow India: removal within 36 hours, and the item may come back after 21 days without a court order (a lawyer confirms).
12. **Stolen copies** are matched by picture and by sound.
13. **AI mark:** read the file's own marks (C2PA) before conversion; a label set by us or by the file cannot be taken off by the creator.
14. **Offline copies** live 7 days without a contact with the server, so a takedown reaches the phone.
15. **Quiet hours** are 23:00 to 08:00 by default, because 20:00 to midnight is the viewing peak; the viewer changes them.
16. **Languages:** the 14 codes of migration 0017 (13 Indian and English); Hindi and English for every screen and message.
17. **Load at one million viewers** (used by every load check): 11,100 episode starts, 167,000 segments, 33,300 watch records, 20,000 page reads at the edge, 1,000 home opens, 1,700 searches, 8,500 suggestion keys, 2,000 pass calls,
    2,000 likes, 500 comments, 500 list changes and 200 guest-to-account joins a second, 500 uploads at once.
18. **Never a new service**: no Redis, no search engine, no queue product, no separate analytics store, unless a pocket measures that PostgreSQL and the edge fail the number.
19. A check marked `owner` or `people` still gets its pocket: everything up to the owner's switch is built and tested with a stand-in, and one last pocket names what the owner or the people must do.

## Second set, after the pockets were written
20. **Old links:** a drama that was once public answers 410 with one of three plain reasons (taken back by the creator, against our rules, legal), and never its title, cover or creator. Never released and unknown ids give the same 404.
    The viewer's own lists show the same gone card.
21. **Forgot PIN:** number and code on any phone. For 24 hours after it: no account deletion, no number change, no seller change. After 90 days without use one more proof is asked (a recycled number). Codes live 5 minutes.
22. **An ended phone** is refused everywhere within 5 seconds: each process keeps a small list of ended sessions, read every 3 seconds. The 10 minute token stays.
23. **Sessions** live 180 days from the last use. **PIN hash** is Argon2id (19 MiB, 2 passes) with a server secret, from Node's own crypto.
24. **Birth date** is asked, checked on the server and not kept: only the yes or no. Another date for the same number waits 24 hours.
25. **History for suggestions** starts at no until the viewer answers one plain question at the first start; until then languages, genres and what the phone itself remembers choose the feed.
26. **Quiet hours** 23:00 to 08:00 in the phone's own zone. **Pushes:** at most 3 a day per person.
27. **Sound** is 64 kbit/s at 270 and 360, 96 from 540 up.
28. **Second store:** a sealed copy of the packages, used only when the first store or supplier fails. There is still one store that is written by the creator's upload.
29. **Free five offline** for guests too, 7 days.
30. **Studio** has a web form as static files from the edge, because a computer is where 100 files are uploaded; the phone Studio is VD-821.
31. **Staff** have their own login with password and authenticator code; a role needs two admins and ends within 90 days.
32. **Delete my account:** hidden at once, 14 days to undo, erased by day 30.
33. **Nudity check** looks at 2 frames a second, every scene change and the last frame. The thresholds are set by the measured set of VD-222.
34. **Late release:** up to 10 minutes late goes out by itself; later it is held and the creator is told; a plan goes on at its next slot.
35. **No dislike.** "Not interested" takes its place. **A commenter** picks a public name once: a small channel row without dramas.
36. **An answer at the edge** is never older than 60 seconds without a purge; when our server is dead the edge may serve it for 24 hours. A process drops a held page within 5 seconds.
37. **Public API pages and video use the same edge supplier**, so page reads never travel through a second network.
38. **Suspended links and blocked passes** share the one block list at the edge.

## Third set, after the six critics
39. **First quality on mobile data** is Auto with a ceiling of 540; Data saver (360) is offered in one tap at the first start and in the player. Wi-Fi has no ceiling.
40. **Creator alerts** about a held or failed release stand outside the 3 a day; they respect quiet hours unless the release is less than 2 hours away.
41. **Sending pace** of a release alert is as fast as the push supplier allows (measured, thousands a second), biggest dramas first; one million people within 10 minutes.
42. **Offline plays** sent later count for 7 days, once each, on the day they happened.
43. **Held or hidden after release** answers 410 with a fourth, plain reason: "not available right now". It never says that something is being checked. A single episode follows the same rule as its drama.
44. **Premiere:** the first 12 seconds of a free first episode may lie at the edge 5 minutes early, and phones spread their first request over those minutes.
45. **Watch events** also carry "comments opened".
46. **iPhone app** comes after Android. Its ten pockets are the last ones and coarse on purpose; parameter 160 stays at 55 until the owner has an Apple account.
47. **Roles** are owner, editor, viewer and subtitles. No manager role at launch.
48. **Free play is never switched off by cost.** The daily limit lowers the ceiling to 540, then 360; the owner sees the bill per hour. A hard stop is the owner's word.
49. **Languages open one at a time:** a drama language opens for release when its word list and at least one reader exist. Hindi and English open first.
50. **Until payments open,** the Studio proposes "all episodes free" for a new drama, because a wall nobody can open is a dead end. The creator can still plan the lock.
51. **HEVC** stays out until a lawyer has answered; parameter 015 then rests on AV1 where phones decode it.
52. **Load proofs** of every phase use the open-loop driver of VD-902 and the measured share of VD-903.
53. **A new child-safety report** hides a file even when a person cleared it before, if a second reviewer has not looked within 2 minutes. A child comes before a creator's release.

## Fourth set, from the build
54. **A channel that was public and is suspended** answers 410 with the reason "rules" and no name, as its dramas do; closed by its creator: 410 with "creator". A handle nobody ever had public is the 404 of everything unknown.
55. **The first five stay up while later ones are up.** A creator cannot hide or take back one of episodes 1 to 5 while an episode above 5 of that drama is public: hide the later ones first, or the whole drama. The answer is FREE_EPISODES_FIRST. A removal by the platform or by law is not bound by this and never moves the wall.
56. **PIN work gets machines of its own.** One PIN costs about 32 ms of processor time. On shared machines, 50 sign-ins at once made page reads 1.2 to over 6 times slower at p95 (busy test machine), so the 10 percent of VD-121.10 does not hold there. The same program runs as a second service that takes `/api/v1/auth`; page reads then share no processor with it. VD-121.10 is measured that way, on a calm machine, before it counts as done.
57. **One open help case for one number.** Many phones that ask for help about the same number join one open case; each gets its own receipt and the same answer. VD-702.01 builds it for all kinds of cases, sign-in help included.
58. **One status for one kind of refusal.** A wrong field is 400 VALIDATION_FAILED with the field's name; a state that does not fit is 409. The five plan lines that named another number follow this.
59. **A guesser is told from a crowd by the phone.** Only wrong PINs from a phone that is not bound to that number count against an address. It is closed for such phones for an hour when they missed on 200 different numbers and missed more often than they hit; a phone bound to its number is never refused by it.
60. **The test sender never runs on a public host,** in the API or in the worker, and no setting makes an exception. The login for the store's reviewers works beside the real sender.
61. **A removed target is answered first.** Finishing a file, or asking for its next addresses, says that the drama or episode is gone or the channel is stopped before it says which parts are missing.
62. **Who is not signed in gets 401 on a private route,** whatever the address asks for, with the same bytes each time. The unknown-address answer (404) is for the signed-in person who has no right there.
63. **Statuses in safety follow ruling 58:** a wrong or missing field is 400 with its name, an act on an older revision, edition or text is 412, a reference that leads nowhere is 404.
64. **A held comment is told to its writer** once and stands on his screen with the word Waiting; no answer names the rule or the word. This wins over the silent hold that the first lane was asked for. A person whom a creator has hidden is not told.
65. **What a drama brought out while it was held** is one alert for each follower after it is back, never one for each episode.
66. **A made-up page key is 400** on every list; the app then begins again with the first page. A silent first page would show the same cards twice.
67. **A failed job is tried again three times** (after 30 seconds, 2 minutes and 8 minutes), then it stands as Needs you with its reason.
68. **The rules' reminder comes every 85 days,** because three months can be 89 days short. An appeal that is still open rings on day 5, not a day before its end.
69. **An alert that no sender carries yet is one named log line;** the alarms of VD-912 read these names, and the list of names stands beside them.
70. **A shared list is raw material:** it keeps the channel rule (two of ten); the phone and the web page keep the genre rule when they choose from it.
71. **`plan/depth/android.md` binds the phone's seats.** Two players behind one owner; SurfaceView; first segment 2 seconds, then 6; no library beyond Media3, Compose and Firebase messaging. Data saver starts off with a ceiling of 540 on mobile
    data (ruling 39), and the plan lines 314.03 and 806.19 now say so.
72. **A clause measured on a machine** counts from a load under 4 with the load in the row. On a busy machine it stays open; nobody waits for a calm hour inside a seat.
73. **A crowd behind one address is never refused a free episode.** Indian mobile networks put many thousands of phones behind one address, and a release fills them at once. So a viewer ticket has no limit for each address besides the flood limit of the
    whole API; what one address can do to the public numbers is limited instead (VD-311.07 now says so). The numbers keep a wide margin above real crowds, and an alarm rings before it.
74. **A source the server does not know is stored as "other"** and counts: an app that is newer than the server loses no view. Only a record with an impossible value is set aside (VD-501.06 now names an unknown kind in its place).
75. **A departed drama answers 410 with its reason** wherever a person or a phone asks for it, for a pass and a ticket too (VD-303.02). 404 is for what was never public.
76. **A mobile number is stored twice, never in plain:** as a keyed hash to find the account, and sealed (encrypted with a key outside the database), because the PIN rule on a person's own digits, the message to the old number and the help
    case need the whole number. The hidden last four digits alone would not do (VD-121.08 now says so). A list with too many numbers is a wrong field, so it is 400 and not 422 (VD-203.03, as ruling 58).
