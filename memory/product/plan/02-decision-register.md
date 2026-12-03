# 02 · Owner decision register

Some things only the owner can decide. The books list them (PB p.4–5, 9, 22–23; AR p.5–8; AB p.47–48). Each decision below shows the books' default, the recommendation, and the **latest Tribe phase it is needed by**. If a decision is missing, only the phases that depend on it stop. Independent pockets keep going (PB p.19).

Status key: **Open** · **Recommended** (waiting for the owner) · **Decided** (date and owner recorded) · **Superseded**.

| ID | Decision | Books' default | Options | Recommendation | Needed by | Status |
|---|---|---|---|---|---|---|
| D-01 | **Main database** | Managed PostgreSQL (AR p.29–37), but "keep existing stack pieces that work" (PB p.4) | **A.** Emergent-managed MongoDB (the platform default), with each PostgreSQL rule mapped to a Mongo rule (`03-emergent-fit.md` §3) · **B.** Managed PostgreSQL in an owner account (for example Supabase, Neon or AWS RDS in Mumbai) | Run the Tribe 3 probe first. Choose **B** if Emergent preview and deploy can reach it reliably within budget. Otherwise **A** with the mapping table | Tribe 3 result → before Tribe 10 | Open |
| D-02 | **Sign-in method** | Bind a provider identity to one account. OAuth/OIDC + PKCE (AR p.51) | **A.** Emergent-managed Google sign-in · **B.** Custom email login (JWT) · **C.** Both | Owner choice. College email verification is a **separate** step in every option (AR p.13) | Tribe 8 | Open |
| D-03 | **Minimum age at launch** | Child = under 18 in India and needs verifiable parental consent (AR p.99) | **A.** 18+ only for the pilot · **B.** 16–17 allowed with parental consent and no dating | **A.** Keeps the pilot simpler and avoids a parental-consent system for now | Tribe 8 | Open |
| D-04 | **First market and campuses** | India. Three test profiles: a large urban college, a Bihar-type regional campus, a small college with inconsistent email (AR p.10) | Owner names 1–3 real campuses | Start with 1 campus, add the 2nd only after Campus Pilot exit | Tribe 23 (synthetic first, real at Tribe 99) | Open |
| D-05 | **College proof routes** | Domain email OTP + minimal evidence review. Institution invitation only if approved (AR p.13) | Email OTP only · Email OTP + reviewed alternate proof · Add institution invitations later | Email OTP + reviewed alternate proof (supports students without campus email) | Tribe 23 | Recommended |
| D-06 | **Twelve Tribes: names, icons, colours and how colleges are assigned** | Stable IDs 01–12. Assign by participation, language, geography and organizer readiness. Never by caste, religion, gender, income or rank (AR p.13–14) | Owner provides names and assignment rule, or uses neutral working names "Tribe 01–12" | Neutral working names until the owner approves branding | Tribe 25 | Open |
| D-07 | **Who may publish what** (audience taxonomy, photos vs approved files, rights, appeals) | AR p.8, 14, 18 | — | Use the books' audience lattice as written | Tribe 17 | Recommended |
| D-08 | **Confessions launch scope** | Campus-only, text-only, pre-moderated, 18+ cohort, daily cap. Tribe-wide later (AR p.105–106) | Launch in pilot · Build behind a closed flag only | Build behind a closed flag. Open only when moderators are staffed | Tribe 51 (build) / Tribe 99 (open) | Recommended |
| D-09 | **Dating lane** | Man sends one interest signal with no text. Only the woman sends the first message. Verified adults, closed pilot after trust operations and store review (AR p.103–104) | Build behind a closed flag · Defer the build | Build behind a closed flag at Tribe 68–70. Launch is a separate approval | Tribe 68 | Recommended |
| D-10 | **Age-assurance provider** for dating | Over-threshold signal preferred. No Aadhaar by default (AR p.101–102) | Owner chooses a provider and market | Decide before any real user enters dating | Tribe 68 (synthetic) / Tribe 96 | Open |
| D-11 | **Moderators, grievance officer and on-call** | At least one fluent moderator per high-risk surface. India clocks of 2 h, 3 h and 24 h. Named POCSO lead (AR p.98–100, 111) | Owner staffing plan | Required before any real campus opens | Tribe 19 (tools) / Tribe 97 (people) | Open |
| D-12 | **Video provider and budget** | Managed provider with ABR. Example: Cloudflare at $1 per 1,000 delivered minutes (AR p.93) | Cloudflare Stream · Mux · other | Choose at Tribe 56. Uses the owner's own account and a hard budget cap | Tribe 56 | Open |
| D-13 | **Live provider and budget** | Managed live service with a small stage plus broadcast. LiveKit quotas are cited (PB p.21) | LiveKit Cloud · other | Choose at Tribe 58. Uses the owner's own account and a hard cap | Tribe 58 | Open |
| D-14 | **Google Drive** | `drive.file` scope only, Picker, separate OAuth project (AR p.108–111) | Owner's Google Cloud project · Defer Drive | Owner's Google Cloud project, test accounts only | Tribe 63 | Open |
| D-15 | **Email and push** | Inbox is canonical. Push content is neutral (AR p.41, 69) | Emergent-managed email (Resend) + Emergent-managed push | Use Emergent-managed services. No keys needed | Tribe 23 (email) / Tribe 44 (push) | Recommended |
| D-16 | **AI help for moderation** (optional) | Language-aware pre-moderation and automated scans (DR SF14) | None · Emergent universal key for classification triage. A human always decides high-risk cases | Optional. Off unless the owner asks | Tribe 19 | Open |
| D-17 | **Where staging and production run, and the spend ceiling** | Preview ≠ staging ≠ production. Load tests and DR drills need an approved environment (AR p.54; AB p.4–5) | Emergent deploy only · Emergent + owner cloud for staging and scale | Emergent deploy for the pilot. An owner-controlled staging environment before Tribe 91–92 rehearsals | Tribe 6 / Tribe 91 | Open |
| D-18 | **AItools project layout** | A separately linked surface with no shared login or data (PB p.4, 14) | Separate Emergent project (web) · Same repo | **Separate Emergent web project.** Tribe only links to it | AItools Phase A | Recommended |
| D-19 | **AItools processing modes and licences** | Browser-first. Native workers need owner staging. RAR creation and DWG need written licences (AB p.16, 36–40) | — | Pilots in the browser first. Native and licensed tools wait for approval | AItools Phase C | Open |
| D-20 | **Name and visual identity** | Product name is the founder's decision. Original visuals only (AR p.5) | "Tribe" + an original design system | Keep "Tribe". Design tokens defined at Tribe 4 | Tribe 4 | Recommended |
| D-21 | **Languages** | Bilingual framing of core actions. Hindi/Hinglish user text (AR p.21) | English only · English + Hindi labels | English + Hindi labels for core actions | Tribe 4 | Recommended |
| D-22 | **Data residency** | Record regions separately. An endpoint ≠ residency (DR M20) | India region where available | Prefer an India region for the database and storage | Tribe 3 | Open |
| D-23 | **Campus opportunities (listings)** | Pockets CS-127–132 exist in the books | Build behind a flag · Drop | Build behind a flag at Tribe 65 | Tribe 65 | Recommended |
| D-24 | **Analytics consent** | Optional analytics with consent and deletion (CS-215) | — | Consent-first, minimal events | Tribe 45 | Recommended |
| D-25 | **Monetization** | Only after trust. Never targeting on verification, dating or confessions (AR p.23) | — | Out of scope for Tribe 1–100 | — | Recommended |

## How a decision is recorded

When the owner decides, add a line like this under the table and change the status to **Decided**:

`D-xx · Decided <YYYY-MM-DD> by <owner> · Choice: <option> · Evidence considered: <links> · Affects: Tribe <n…>`

A decision that changes later gets a new line marked **Superseded by D-xx (date)**. Old lines are never deleted (PB p.22–23).

## Approvals for specific actions (not the same as decisions)

Some actions always need their own written approval through the founder approval sheet (`04-pocket-method.md` §6), even after a decision is made:
- publishing
- app-store submission
- turning on a paid provider
- running a load test
- touching real student data
- changing dating, identity or moderation policy
- irreversible data moves

Reading a note, a passing preview or a calendar date is **never** approval (PB p.22).
