# Research: social media practices for college students worldwide (Dec 2026)

Method: 6 web searches across US, Korea, Europe, China, India + store policies + Gen Z wellbeing studies. Sources at the end.
Labels: **fact** (sourced) / **inference** (our read for Tribe, needs the user's confirmation).

## 1. What wins (facts)
| Pattern | Who does it | Why it works |
|---|---|---|
| **Campus-gated trust:** verify with a college email or student ID before joining | Everytime (KR, ~398 campuses; student ID or acceptance letter), Fizz/Sidechat/Yik Yak (US, .edu), Indian campus apps (college email/ID) | Students trust a space that only their peers can enter |
| **Utility + social in one app** | Everytime: timetable builder, lecture reviews, GPA, used-book market, anonymous school boards, department chats. YourTJ (Tongji): course reviews, schedule, campus wiki, forums | Daily utility brings daily opens; social rides on it |
| **Hyperlocal, real-time campus news** | Jodel (EU, geofenced, karma), Yik Yak, Fizz | Often the first place campus news breaks |
| **Small rooms over big feeds** | Gen Z prefers group chats, Discord servers, close-friend circles, interest rooms (study, hobbies) | Safer, deeper, less performance pressure |
| **Clubs and events** | Indian apps: communities/"hives", fest and workshop RSVP, waitlists, QR tickets | Campus life is organized around clubs and fests |
| **Authenticity** | BeReal model; studies show stress from likes/follower counts and heavy filters | Less vanity pressure, more real connection |
| **User control** | Students want opt-in time limits and fine-grained notification control | Avoids the "always on" feeling; wellbeing is tied to control |
| **Privacy tiers** | Profile visibility public / campus / private; redact phone and exact location | Students share more when they control the audience |
| **Multi-language** | YourTJ (zh, en, ja, de) | Exchange and international students |

## 2. What failed (facts)
- **Yik Yak (2017 shutdown):** anonymity led to bullying. Forced handles and geofencing then removed the appeal and the app died.
- **Fizz:** student moderators with inconsistent enforcement, cyberbullying reports, campus pushback. The UNC system moved to block
  anonymous apps (2024). Campus bans are easy to bypass and legally shaky, so safety has to be designed into the product.
- **Lesson:** anonymity without accountability breaks communities. Everytime's model (verified identity behind anonymous posts,
  accountable to the platform) is the surviving pattern.

## 3. Non-negotiables to ship in the stores (facts)
**Apple 1.2 (UGC)**
- Filter objectionable content before posting.
- Report one tap from the content, with timely action (reviewers expect about 24h).
- Block abusive users; publish contact info.
- Explicitly covers non-consensual intimate imagery, including AI-generated.

**Google Play UGC**
- Users accept terms and community guidelines before posting; those terms define objectionable content.
- In-app report and block (block is mandatory for 1:1 messaging).
- Incidental sexual content hidden by default (2 actions to reveal).
- Social apps self-certify child safety and name a child-safety contact.

**Both:** report and block are separate actions; moderation is ongoing; content ratings and age gating are accurate.

## 4. Law, flagged for the user (not legal advice)
**India DPDP Act 2023**
- Consent must be withdrawable as easily as it was given.
- **Under 18 = child, so verifiable parental consent is needed.** First-year students can be 17.
- A grievance officer is required; data rights (access, correction, erasure) become enforceable on 13 May 2027.
- Be transparent about what is collected.

**Elsewhere:** if Tribe opens to EU students, GDPR applies.

**Practice:** keep moderation and verification logs for lawful requests.

## 5. What this suggests for Tribe (inference, to confirm with the user)
- **Trust first:** college-email OTP verification at signup; one college = one community, with cross-college spaces as an option.
- **Core loop:** campus feed + clubs/communities + events (RSVP) + DMs + notifications. Utilities (timetable, course reviews,
  marketplace) are strong later pockets for daily opens.
- **Safety baseline before any public launch:** terms acceptance, keyword filter, one-tap report, block, mute, a moderation queue
  with a 24h target, rate limits, published contact.
- **Anonymity:** a big decision. If wanted, use Everytime's model (anonymous to peers, verified to the platform), never true anonymity.
- **Wellbeing by design:** granular notification controls, quiet hours, an optional hide-like-counts setting, no streaks or dark patterns.
- **Privacy:** visibility tiers; no email or phone on profiles; EXIF stripped from photos.
- **Age:** decide 18+ only, or handle under-18 consent (DPDP).

## Sources
thequad.news (campus anonymous apps), bookingminds.app (Yik Yak/Fizz/Sidechat), donggukmedia.com + koreajoongangdaily.com +
asiae.co.kr (Everytime), techcrunch.com 2024-03-07 (UNC bans), fire.org + josieahlquist.com + Stanford ethics case study (Fizz),
developer.apple.com/app-store/review/guidelines, support.google.com/googleplay/android-developer/answer/9876937,
campusbuzz.in, loopn.in, dpdpr.in, europeanstack.com (Jodel), github.com/YourTongji/YourTJ-Hub, digitalwellnesslab.org
(Gallup Digital Life report), link.springer.com 10.1007/s10676-026-09889-y, arxiv.org/abs/2502.06696.
