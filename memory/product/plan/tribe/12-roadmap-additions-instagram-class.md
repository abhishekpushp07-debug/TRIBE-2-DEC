# Tribe roadmap additions: an Instagram- and YouTube-class surface for college India (owner, 2026-12-06; D-96)

**Owner's words (2026-12-06):**
- "I must have a messaging service, stories, basically all the features of Instagram, posts, and videos … rethought for my college social networking and an Indian rivalry."
- "Your UI must be very lucid … incorporate them at the right phase so that when you reach the first APK, a good version, then I will see, and I must be happy."
- "More powerful than Instagram and YouTube, but focused on college students … Do not stop your work … build them at the perfect time."

**Reading of "Indian rivalry" (interpreted, both senses):**
1. Tribe is an **Indian rival** to Instagram and YouTube: Indian-first in Hindi, English and Hinglish; low data; smooth on a ₹10–15k Android phone; Indian law and clocks.
2. **Inter-college rivalry:** campus-vs-campus challenges, fests and Tribe pride, built as a feature.

## Where it lands (no reordering, no disruption)
The 1–70 order stays, and the owner's rule that the last 30 Tribes are audits only stays. New work is **inserted as lettered Tribes**, so no existing number, card or decision moves. Each lettered Tribe follows the pocket method (`plan/04-pocket-method.md`), with its own phase docs written right before kickoff.

| Insert | After | Name | Why here |
|---|---|---|---|
| **27A** | Tribe 27 (Campus Pilot exit) | **Design System v2: "lucid UI" and motion foundation** | Content screens start at Tribe 28. Building them once in the final design language avoids restyling every screen later. Identity, privacy, safety and campus are done by Tribe 27. |
| **38A** | Tribe 38 (Clubs and events II) | **Inter-college rivalry: campus vs campus** | Needs the Twelve Tribes (25–26), Pages (35–36) and events (37–38). |
| **57A** | Tribe 57 (Video on demand II) | **Stories (24 h)** | Needs photos (54–55), video (56–57) and the audience policy (17). |
| **57B** | 57A | **Reels: a vertical short-video feed and creation** | Needs the VOD pipeline (56–57) and feed ranking (30–31). |
| **57C** | 57B | **Long-form video, channels and playlists (the YouTube class)** | Needs VOD, Pages and search (41–42). |
| **57D** | 57C | **Chat III: media, voice notes, sharing and story replies** | Needs chat (49–50), media (54–57) and stories (57A). |
| **62A** | Tribe 62 (Media and Play exit) | **First APK (M-APK1): the owner's first look** | Every Instagram- and YouTube-class surface exists and runs in the v2 design. |

Instagram-class features already in the roadmap stay as they are:
- posts (28–29), feed (30–31), comments and votes (33–34), follow graph (47–48), chat (49–50), photos (54–55), short video (56–57) and live (58–59);
- the inserts complete the set.

## 27A · Design System v2 ("lucid UI")
- **Input:**
  - the owner's examples in `research/ui-inspiration-2026-12.md` (liquid glass, the 36 micro-interactions, the sky palette, dark dashboards), used through its UI-phase intake checklist;
  - the `tribe-design`, `ui-libraries`, `free-assets` and `design-review` skills.
- **Pockets:**
  1. **Baseline:** a design-review score for every current screen, plus fps, tap feedback and cold start on a low-end Android profile.
  2. **Directions:** about 10 on real Tribe screens (Home, a Tribe, an Event, a Profile, Chat), in light, dark, English and Hindi. Score them on design-review, accessibility and contrast, speed and student fit. E3 picks one under full delegation (D-41) and records why.
  3. **Tokens:** re-tokenise once in `mobile/src/theme`. Add a motion system: micro-interactions, haptics and reduced motion. Indic typography for Devanagari. Generate the web from the same tokens. No styling screen by screen.
  4. **Re-skin:** move every existing screen onto v2 with no behaviour change. Every journey test and screenshot is re-run.
- **Standing gate from 27A on:** every new screen passes design-review (threshold set in 27A), is 60 fps on scroll, gives tap feedback under 100 ms on the low-end profile, and works in light, dark, English and Hindi with a11y.
- **D-35 and D-41 amended:** the dedicated UI phase moves from "after the core features" to 27A, before content UI. Polishing for M-APK1 happens at 62A.

## 38A · Inter-college rivalry
- **Rivalries and challenges:** opt-in, organiser-run campus-vs-campus and Tribe-vs-Tribe challenges (fest events, quizzes, sports, creative). Scoring is server-authoritative, and verified campus membership counts.
- **Leaderboards and pride:** season leaderboards and campus pride pages. Banter stays in moderated spaces only.
- **Safety:** no-stakes, with anti-brigading limits and rivalry-specific report categories. Pile-ons are handled through the Tribe 19–21 safety rails.

## 57A · Stories
- **What they are:** photo and video stories that expire after 24 h. The audience goes through the one policy (Campus, Tribe, Close friends as a new Recipients list, or Public when eligible).
- **Viewing:** a viewer list for the owner only, mute stories, and highlights on the profile.
- **Safety:** one-tap report, takedown through moderation actions, and expiry that crypto-shreds. Stories never reach anyone the owner blocked or muted.

## 57B · Reels
- **Feed:** a vertical swipe feed with ranking (from 30–31), no autoplay audio by default (57), low-data renditions and captions.
- **Creation:** trim, cover and captions. Original audio only, so there is no copyrighted music library unless licensed later.
- **Remix:** remix and duet only with the creator's opt-in.

## 57C · Long-form video (YouTube class)
- **Long video:** long uploads from Pages and members (lectures, fest recordings, club talks) on the VOD pipeline.
- **Watching:** channels on Pages, playlists, chapters, resume and Hindi/English captions.
- **Search:** results ranked by campus relevance.

## 57D · Chat III
- **Messages:** photos, video and voice notes in DMs and groups, through the T16-class storage path.
- **Sharing:** share a post, reel or story to chat, and reply to a story.
- **Reactions:** reactions on messages.
- **Message requests:** for non-connections, with block one tap from any message.

## 62A · First APK (M-APK1)
- **The build:** an Android APK from the Expo app, pointing at the preview backend unless the owner has asked for production (D-38).
- **Device checks:** run on a real low-end Android:
  - every pending human check (native photo permission, account delete, Google sign-in, OTP to inbox);
  - the fps, tap and cold-start budgets;
  - crash-free sessions;
  - English and Hindi.
- **Owner-happiness bar:**
  - all the Instagram- and YouTube-class surfaces above, in the v2 design;
  - lucid: every screen passes the 27A gate;
  - a guided first-look path for the owner.
- **Then:** the owner reviews it. Feedback becomes its own pockets before Tribe 63.

## Progress denominator (honest)
- **Build Tribes:** 70 plus 7 inserts, so **77**. Adding the 30 audit Tribes gives **107**.
- Percentages are phase counts, not weighted by effort.
