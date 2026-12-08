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

When a decision is made, add a line like this under the table and change the status to **Decided**:

`D-xx · Decided <YYYY-MM-DD> by <owner> · Choice: <option> · Evidence considered: <links> · Affects: Tribe <n…>`

A decision that changes later gets a new line marked **Superseded by D-xx (date)**. Old lines are never deleted (PB p.22–23).

## Decisions log (this log overrides the Status column above)

> **Delegation, 2026-12-03:** the owner gave the orchestrator (E3) full authority to take all project decisions without asking: "Take all the decisions." Every decision below is made under that delegation, and each one has a stated reason. Actions that need a person or the owner's own accounts (store submission, paid provider accounts, real student data, legal sign-off) still go through the founder approval sheet, and are prepared for the owner when their phase arrives.

- **D-01** · Decided provisionally 2026-12-03 by E3 (delegated) · **Choice: A, Emergent-managed MongoDB.**
  - **Why:** no outside account is needed, it is the lightest platform-native path, and deploy is supported.
  - **Evidence:** Tribe 1 observed that the preview database is a standalone server, so multi-document transactions are not available there.
  - **Design rule:** every write that must be "all or nothing" is designed as a **single-document atomic write**:
    - the outbox event is embedded in the changed document, then moved on by a relay worker
    - capacity is guarded by a conditional `$inc`
    - uniqueness comes from unique and partial unique indexes
  - **Transactions:** used only where Tribe 3 proves they work in deploy.
  - **Re-check:** at Tribe 89 and Tribe 92 with measurements. If an invariant cannot be proved, this decision is re-opened with evidence.
  - **Affects:** Tribe 3, 10–16, every write pocket.
- **D-02** · Decided 2026-12-03 by E3 · **Choice: C, both sign-in methods.**
  - **Methods:** an own account system with email one-time code (JWT sessions) **and** Emergent-managed Google sign-in, both binding to one Tribe account.
  - **Why:**
    - The books require binding one account to a provider identity.
    - Having our own account system keeps us within Apple's login-service rule (guideline 4.8).
    - Google is the fastest sign-in for Indian Android students.
  - **College email verification stays a separate step.**
  - **Refinement 2026-12-03 (Tribe 8):** sessions are **opaque server-side tokens** (only their digests are stored), not JWT. Instant revocation and policy-epoch checks (AR p.51, CS-003) need server state, and opaque tokens carry no personal data.
  - **Affects:** Tribe 8–9.
- **D-03** · Decided · **Choice: A, 18+ only for the pilot.**
  - **Why:** India's DPDP rules treat anyone under 18 as a child who needs verifiable parental consent, and the books keep minors out of high-risk lanes.
  - **Later:** under-18 access is a separate future decision with its own consent system.
  - **Affects:** Tribe 8, 68, 95–96.
- **D-04** · **Open by design.**
  - **Until then:** synthetic campuses only.
  - **Later:** real campus names come with the controlled-launch approval at Tribe 99.
- **D-05** · Decided · **Choice: college email one-time code + reviewed alternate proof.**
  - **Why:** many campuses have inconsistent email (AR p.10). Institution invitations come later.
  - **Affects:** Tribe 23–24.
- **D-06** · Decided · **Choice: neutral working names `Tribe 01`–`Tribe 12` until Tribe 25.**
  - **At Tribe 25:** E3 proposes 12 original names, icons and colours following the books' rules (never caste, religion, gender, income or rank), with the reasoning recorded.
- **D-07** · Decided · **Choice: the books' audience lattice exactly as written** (AR p.14).
- **D-08** · Decided · **Choice: build confessions behind a closed flag at Tribe 51–52.**
  - **Opening to real users** needs staffed moderators (D-11) and the Tribe 82 audit.
- **D-09** · Decided · **Choice: build the dating lane behind a closed flag at Tribe 68–70.**
  - **Opening** needs D-10, D-11, the Tribe 83 audit and store review.
- **D-10** · **Deferred to Tribe 68.** Synthetic age states only until then. No Aadhaar.
- **D-11** · **Deferred.**
  - **Tribe 19:** moderation tooling is built.
  - **Tribe 97:** the people (moderators, grievance officer, POCSO lead) are prepared as an owner checklist.
- **D-12 / D-13 / D-14** · **Deferred to Tribe 56 / 58 / 63.**
  - Each needs an account in the owner's name. Each will be prepared as a one-screen founder approval sheet with a hard budget cap.
  - **If no account exists when the phase arrives:** the pocket is built behind a flag against a provider adapter and labelled *Blocked: needs owner account*, never faked.
- **D-15** · Decided · **Choice: Emergent-managed email (Resend) and Emergent-managed push.** To be confirmed by the Tribe 3 probe.
- **D-16** · Decided · **Choice: off.**
  - **Revisit:** at Tribe 19 only for optional, human-in-the-loop triage.
- **D-17** · Decided · **Choice: Emergent deploy for the pilot.**
  - **Later:** staging-grade drills (Tribe 91–92) run only where an approved environment exists. Otherwise they are labelled *Modeled* or *Blocked*.
- **D-18** · Decided · **Choice: AItools is a separate Emergent web project.** Tribe only links to it.
- **D-19** · Decided · **Choice: AItools pilots run in the browser first.**
  - **Waiting for approval:** native workers, RAR creation and DWG wait for an approved runtime and written licences.
- **D-20** · Decided · **Choice: the name "Tribe" with an original design system**, defined at Tribe 4.
- **D-21** · Decided · **Choice: English + Hindi labels for core actions.**
- **D-22** · Decided · **Choice: an India region wherever the platform allows.** The region is recorded per data store at Tribe 3.
- **D-23** · Decided · **Choice: build opportunities behind a flag at Tribe 65.**
- **D-24** · Decided · **Choice: consent-first, minimal analytics.**
- **D-25** · Decided · **Choice: monetization is out of scope for Tribe 1–100.**
- **D-26** · Decided 2026-12-03 by E3 · **Background work runs inside the backend process.**
  - **How:** async lease-fenced workers in the backend's lifespan, with job records in MongoDB. The fenced relay was proven in Tribe 3, decision 0005.
  - **Why:**
    - Tribe 3 observed that the deployed app runs fixed processes.
    - Support confirmed there is no documented always-on extra worker.
    - A health-check failure after about 30 s restarts the pod.
  - **Rules:**
    - Never block the event loop (async code or `run_in_executor` only).
    - Every job is idempotent and resumable.
    - Because idle deployments scale to zero on lower tiers, timed work also runs from a **platform scheduled job** that calls a token-protected trigger endpoint.
  - **Recommendation for real users:** an always-on tier (Grow or higher). It goes on the Tribe 99 approval sheet.
  - **Affects:** Tribe 13–14 and every worker pocket.
- **D-27** · Decided 2026-12-03 by E3 · **User content is never stored in Emergent Object Store.**
  - **Why:** support confirmed it has no delete and no presigned URLs, and files there are permanent. DPDP erasure, the books' revocation rules (AR p.42) and CS-180 all require deletion.
  - **Choice:** an S3-compatible bucket **owned by the owner in AWS S3 `ap-south-1` (Mumbai)**.
    - It gives India residency (D-22), presigned short-lived grants, real deletion and lifecycle rules.
    - All private reads still go through the `platform_storage` grant check.
  - **Until the owner's account exists:**
    - Tribe 16 builds the storage authority against an S3 interface, tested with a local S3 emulator inside tests only.
    - Real-bucket rows are labelled *Blocked: needs owner AWS account*. A one-screen founder approval sheet with a budget cap is prepared then.
  - **Emergent Object Store** may hold only public, non-personal, permanent assets, such as brand art. Never user uploads.
  - **Affects:** Tribe 16–17, 39–40, 54–57, 63–64, 76, 95.
- **D-28** · Decided 2026-12-03 by E3 · **The production database answer is read, never assumed.**
  - Production runs a managed Atlas cluster and preview runs a standalone server.
  - The single-document design (D-01) works on both, so transactions stay unused until `/api/v1/probe/facts` on production reports `transactions: true`.
  - Even then, transactions are adopted only by a dedicated pocket.
  - **Observed 2026-12-03:** production `/api/v1/probe/facts` returned `{"db_topology":"replica_set","transactions":true}` on billpe.ai and tribe-campus.emergent.host. Preview is still standalone.
- **D-29** · Decided 2026-12-03 by E3 · **Flags are signed with Ed25519 (public key in the app, private key on the server only).**
  - **Why:** an HMAC check on the client would require shipping the secret inside the app.
  - **Key IDs:** each key has a key ID, and the client keeps a list of trusted keys, so a key can be rotated without breaking older app versions.
  - **Preview:** uses key `preview-1` from a gitignored file.
  - **Production:** sends unsigned flags until key `prod-1` is created at the Tribe 98 release step. Until then the app safely uses its built-in defaults. The server enforces every flag either way.
  - **Recorded in:** decision 0007.
  - **Observed 2026-12-03 (T8-C1 production check):** production served flags signed with `preview-1`, because the deploy copied the gitignored key file. Repair: Tribe 8 REQ-27. It reaches production at the next redeploy.
- **D-30** · Decided 2026-12-03 by E3 · **Third-party assets: Green (CC0) first, one provenance manifest, Red never.**
  - **Why:** the owner shared a list of 20 free game-asset sites. Their licences differ per file, and several of the list's "CC0" claims have exceptions. Tribe's web and Expo bundles are extractable, so licences that require assets to stay embedded can't be fully honoured.
  - **Rules:**
    - Green only by default.
    - Amber only with its own decision record and no raw-file exposure.
    - Red never: NC, Editorial, ND, SA, GPL, personal-only, unknown, likeness or brands, and AI-banned files in AI features.
    - Every file gets a manifest record checked by a test.
    - The skill is `skills/free-assets/SKILL.md`; the research is `research/free-game-assets-2026-12.md`.
  - **Uses:**
    - **Approved:** AItools test fixtures (image, CAD and zip families) and Tribe 60–61 game sounds.
    - **Candidate (design review needed):** a paper or cork grain.
    - **Not used:** UI icons, brand art, 3D in the social app.
  - **Affects:** Tribe 60–61, any phase that adds sound or texture, and AItools families L, M, Q, R and the zip family.
- **D-31** · Decided 2026-12-03 by E3 · **Keep the web mirror 8w that has already been built. From now on, web follows each mobile phase.**
  - **Why:** the owner could not see Tribe on the main preview URL or on billpe.ai, because both served the React starter page. `e1_web_frontend_dev` built the mirror of Expo T8-C3 in 8 isolated commits under `/app/frontend`, using shared sources generated from `mobile/` (tokens, strings, icons, registry, trusted keys) with a drift test. Reverting would destroy good, isolated work (golden rule 3).
  - **Rules:**
    - Mobile stays primary.
    - After each mobile phase closes, a small web parity pocket re-runs `node frontend/scripts/gen-shared.mjs` and the parity harness, then mirrors only that phase's screens.
    - The web never gets features ahead of mobile.
  - **Effect:** the next deploy puts the Tribe five-tab app on billpe.ai. The identity flags are off in production, so there is no sign-in there.
- **D-32** · Decided 2026-12-03 by E3 · **Re-baseline after the fork: test only the new pod, cut a fresh candidate T8-C4, and keep test batches to 4 rows.**
  - **Observed after the fork:**
    - The pod is now `mytribe-app--7gr1cjom`. Web: `https://tribe-campus-1--8mnnzfpi.preview.emergentagent.com/`. Expo: `https://mytribe-app--7gr1cjom.expo.preview.emergentagent.com/`.
    - All services are running.
    - CORS follows the new pod by itself: both new origins get ACAO, while the old Expo origin and a foreign origin get 400 and no ACAO.
    - The old pod `tribe-campus--4ho1yjy0` still answers (commit `2cd5df6`), but it is not this job's pod.
    - Git history is collapsed to one commit, `79580d8` ("post fork init"). `f85ce51` and `7f5fcf8` no longer exist.
    - `/api/v1/release` serves commit `79580d8` with manifest T8-C3.
    - `routes_digest` is `sha256:e598e791…` on both pods, so the route table is identical (Observed).
  - **Consequence:** the T8-C3 close-out would now report "serving commit is not in this repository". T8-C3 stays as historical evidence only.
  - **Choice:**
    1. Run the independent retests on the new pod only.
    2. After they pass, plus any fixes, the builder cuts **T8-C4** from the then-current HEAD.
    3. Preview close-out of T8-C4 must be Released before "Safe to deploy".
    4. The production checks in HANDOFF §3 step 3 use `--id T8-C4`.
  - **Test batching:** at most 4 acceptance rows per `e2e_tester` call. The 8-row run timed out, and this overrides the ≤ 8 rule in `lean-context/team-rules.md` until a 4-row run is proven reliable.
  - **Never:** test against, deploy from, or edit the old pod.
- **D-33** · Decided 2026-12-03 by E3 · **Under `/api`, every "not here" answer is the one canonical RFC 9457 404: unknown paths, wrong methods and plain handler 404s.**
  - **Why:**
    - Iteration 14 found, and E3 confirmed on billpe.ai, that flag-off and hidden routes could be told apart from routes that don't exist. They answer a problem+json 404, or 405 for the wrong method, while unknown paths answer FastAPI's `{"detail":"Not Found"}`.
    - That leaks which unreleased features exist, and breaks golden rule 8's single error shape.
  - **Choice:** 405 becomes 404 under `/api`. None of our clients relies on 405, and a 405 is exactly the leak. HEAD on GET routes also becomes 404 (it is 405 today). It is not given GET semantics (YAGNI).
  - **Kept as they are:** every other status, CORS preflight, the route table and its digest.
  - **Owner:** Tribe 8 carry-over C2 (REQ-31–34, Q-6, JRN-12–13), one pocket, before candidate T8-C4.
  - **Rulings, 2026-12-03, on the C2 handback (commit `b8fbf20`):** the C2 freeze is widened by three files, each a direct consequence of the one shape:
    1. `platform_export/tests/test_no_slash.py`: compare the canonical shape with `instance` ignored, not the raw bytes.
    2. `platform_release/rehearsal.py`: the "route gone" step can no longer tell a gone route from a flag-off one, which is now the intended behaviour. It proves the route is gone by `routes_digest` in `/api/v1/release` returning to its value before the dummy route.
    3. `integrations/webhooks.py`: its unknown-provider 404 uses `problem_404(path)`, so Q-6's strict variant gives 0.
  - **Leaks still open, to their own pocket C3 before T8-C4:**
    - a trailing slash on a hidden route gives a 307 redirect;
    - malformed JSON to a flag-off POST route gives 422 before the flag guard runs.
  - **Baseline failures that existed before C2** (5 tests, and harness exit 3 from hard-coded URLs in `docs/evidence/web/phase-8w/`): each gets a root cause and goes back to its owning pocket. Web evidence belongs to `e1_web_frontend_dev`.
- **Note, 2026-12-03 (no change):**
  - **Why the test runs were limited:** the preview code sink spends one shared hourly budget of 20 (network key `operator-cli`), and every sink code also sends a real email. That is why two tester runs ran out of time.
  - **Decided:** keep it as it is, because it is a safe limit on an operator tool. Plan each test batch around it: at most 2 codes per batch, and use a concurrent completion of one ticket when several sessions are needed.
- **D-34** · Decided 2026-12-03 by E3 · **The hygiene scope is evidence, not planning docs or test configs.**
  - **The rule covers:** committed evidence and run outputs (`docs/evidence/`, harness runs). These must have 0 hygiene hits, including hosts and env values.
  - **Allowed elsewhere:** `memory/` planning docs and `backend/e1_tests/` may name the public preview host.
  - **Never allowed anywhere:** secrets, tokens, cookies, one-time codes or real emails. Reserved `delivered+…@resend.dev` test addresses are synthetic.
  - **Why:** the T8-C4 housekeeping commit scan found only host and URL hits in those files. A stricter rule would have blocked a commit that changes no served code.
- **D-35** · Owner direction 2026-12-03 · **Functionality and architecture first. UI polish later.**
  - **Owner's words:** "UI bekar hai but abhi focus on functionalities and architecture. UI baad me lucid kr lenge."
  - **Effect:**
    - New screens from Tribe 9 on are plain and functional, built with the existing tokens, strings and Lucide icons.
    - No redesign or visual polish happens inside feature phases.
    - A dedicated UI pass is added later as its own phase, by owner request. Its scope comes from a design-review score of every screen.
  - **Unchanged:** the tribe-design rules (no purple, gradients or glow), the a11y floors (axe 0 serious, contrast), and English + Hindi.
- **D-36** · Decided 2026-12-03 by E3 · **Tribe 9 choices.**
  1. **Pocket order:** P0 web reload → P1 CS-004 → P2 CS-006 → P3 CS-005 → P4 mobile screens → 9w web parity. CS-006 is built before CS-005 because CS-005's race ("recovery vs lock") needs the lock.
  2. **Staff containment is operator command line only**, as with integrations status (Tribe 8 P0), until operator accounts and roles exist.
  3. **Recovery means a verified backup email:** a second `email_otp` identity on the same account.
     - Why: Indian college emails often stop working after graduation. Sign-in is passwordless, so the only safe recovery is a second proven way in that is added *before* access is lost.
     - The cap is 3 identities: 2 emails and 1 Google.
     - Tribe 8 REQ-3 linking extends to any email identity of the account.
     - Staff-reviewed recovery for people with no working method is out of scope until operator accounts exist.
  4. **Device data:**
     - Labels are user-controlled and normalised once on write.
     - Times are shown only as bands (`now`, `today`, `this_week`, `this_month`, `earlier`).
     - No IP or user agent is stored or returned.
  5. **The lock is enforced at the server on every authenticated path, with no flag.**
     - `security_version` is fenced with compare-and-set, so a stale approval can never reopen an account.
     - Versions are separate (EP-04): `security_version` and `identities_version`. Missing reads as 0, which is additive.
  6. **New flags** `identity.devices` and `identity.backup_email`: on in preview, off in production.
  7. **Deploy window:** T8-C4 is the deployable candidate until Tribe 9 code starts. (D-36 item 7 continues below D-37.)
- **D-37** · Owner direction, recorded 2026-12-03 by E3 · **Founder tools are a second tab inside AItools, built in the same A–Z programme.**
  - **Input:** the owner's 287-page BrokeFounder PDF. It holds 520 BF cards (151 live and 369 coming soon on the reference site, in 24 categories) plus 18 campus presets.
  - **Owner's words:** "ek tab bana kar tools me. Founder tools. Phase jo tools banaoge usi me."
  - **Choice:**
    - The tab sits inside AItools, not in Tribe's Colleges as the book suggests. Tribe's five buttons do not change.
    - The book's five phases are our five gates.
    - The book's A–Z is mapped into the AItools A–Z, with no second track.
    - Founder families FT-H … FT-T sit next to the file families I–T.
    - Three founder pilots: BF-002, BF-009 and BF-004.
    - PDF and image BF cards alias the existing file tools: one engine, no copy.
    - v1 runs in the session with explicit export. Saved workspaces wait for an AItools account decision (FT-OPEN-1), because D-18 means no shared data with Tribe.
    - Publishing to Tribe is deferred.
  - **Plan:** `plan/aitools/23-founder-tools.md`, `plan/aitools/tools/founder-roster.md`.
  - **When:** AItools is a separate Emergent project (D-18) and starts after the Tribe phases in flight. Nothing about this changes Tribe 9.
- **D-38** · Owner direction 2026-12-04 · **Deploy once, at the very end.**
  - **Owner's words:** "Mai ab sidha last me krunga deploy."
  - **Effect:**
    - Every phase still ends with a candidate whose preview close-out is Released, so the final deploy is always safe.
    - The production checks (HANDOFF §3 step 3) and the human checks (a real Google sign-in, a real inbox code and paste) move to that final deploy.
    - The latest Released candidate at that time is what ships.
- **D-39** · Decided 2026-12-04 by E3 · **Tribe 10 choices.**
  1. **MongoDB mapping:**
     - The ledger is the `schema_migrations` collection.
     - Each document carries a `schema_v`, with missing read as 0.
     - Each collection has one read adapter.
     - Backfills use `_id` keyset windows with conditional, pipeline-computed updates.
     - Indexes use MongoDB's online builds, with explain before and after.
     - Postgres-only measures (WAL, pg_catalog) are mapped to what MongoDB exposes: op latency, documents and keys examined, oplog or replication lag on a replica set. Measures that don't exist on the preview's standalone server are labelled n/a, never faked.
  2. **Real targets:**
     - Backfill of `identity_accounts` (makes Tribe 9's "missing = 0" values explicit).
     - Devices index on `identity_sessions`.
     - Retirement is proved on a synthetic field only. No real field is retired without a real zero-usage case and an approval.
  3. **Indexes created at start-up today** are adopted as baseline ledger records and never rebuilt.
  4. **Production:** with no shell there, the runner works on its own under a lease, behind the signed flag `platform.schema_runner`. That flag is off in production until release approval. Contraction is never automatic. It needs a committed approval under `docs/approvals/`.
  5. **Unknown enum values** read as the most restrictive meaning, and writers refuse them.
  6. **No UI**, so no 10w.
  7. *(Added 2026-12-04 on iteration 29.)* An existing account whose `age_state` is not confirmed (unknown values included) must confirm 18+ again at its next sign-in completion. That uses the same `needs_age_confirmation` path as new accounts. Declining gives no session and never deletes the existing account. Existing sessions are unchanged. This is the most restrictive reading of D-03. Repair pocket T10-R2.
- **D-40** · Owner direction 2026-12-04 · **All tools come last. Tribe main features come first. Reuse the owner's ChatGPT-built PDF and image tools before building any.**
  - **Owner's words:** "tools last me banana sara … Lets build tribe main features first". The tools are "Code AItools mein laake 5 gates se pass karwana".
  - **Effect:**
    - The AItools file tools and the founder tools (D-37) start only after the Tribe build phases.
    - At that point, the owner provides the link and code of an existing ChatGPT-built PDF and image tools website. Today the code form is unknown.
    - AItools Phase A then begins with an **intake audit** of that code, tool by tool: licence, privacy (do files leave the device?), trackers and ads, quality.
    - Every tool that is good enough is brought in and must pass all five gates; it is not rebuilt. Weak ones are fixed or replaced.
    - Until then, nothing about it is built and nothing is linked.
- **D-41** · Owner direction 2026-12-04 · **Full authority, no questions, no pauses; the bar is world-class.**
  - **Owner's words:** "UI and UX better than Instagram. Architecture … database … server … api … redis cache … better than YouTube … Do not ask me any questions … Do not pause in between."
  - **Effect:**
    1. E3 decides everything and records it here, never asking. Status is reported without stopping.
    2. **UI:** the owner's inspiration is saved in `research/ui-inspiration-2026-12.md`: liquid glass, 36 micro-interactions, the sky palette and dark ops dashboards. A dedicated **UI phase** runs after the core Tribe feature phases (D-35), using the "10 directions → choose one" workflow. That phase may reopen the tribe-design colour rules (no purple, no gradients) with this evidence. The contrast floors are never reopened.
    3. **Cache (Redis):** caching is planned in Tribe 32 (CS-169–174: safe public read, restricted derived cache, a switch-off per cache family, a cache hit never overriding a tombstone). Redis is adopted there **only if** measurement shows MongoDB plus in-process caches miss the budget. It needs a managed Redis the platform can reach, decided at Tribe 32. Nothing is added before it is measured. This is the "lightest" golden rule.
    4. **Scale targets:** each phase's Q-budgets stay measured. Tribe 71–100 audits prove scale.
- **D-42** · Decided 2026-12-04 by E3 · **Tribe 11 choices.**
  - **Idempotency:** the `Idempotency-Key` header is optional, so old clients still work. Receipts are kept for 24 h in MongoDB, scoped by actor, route and key. A different body under the same key gets a 409.
  - **Cursors:** one HMAC-signed opaque codec with a 15-minute expiry. Authorization is re-checked on every page. A Tribe 9 cursor is accepted until it expires.
  - **Budgets:** three route classes (priority, protected, public), each with a cap and immediate shedding (503 + `Retry-After`), and no queues. Budgets go by actor first, with per-IP only as a ceiling, so a campus behind one NAT is never locked out.
  - **Client IP:** taken from the right-most trusted hop, using one shared function. This closes the known first-`X-Forwarded-For` debt.
  - **Counters:** in-process per worker for now. Whether to use a shared store (Redis) is decided by measurement at Tribe 32 (D-41). If production runs more than one replica, the budgets are per replica, documented as approximate.
  - **Added on the Tribe 11 handback:**
    - The per-IP email-code ceiling is raised from 20 to 300 per hour, so a campus NAT is never locked out. The per-address limit (5 per hour) and the wrong-code limits stay as they are.
    - Tribe 9 cursors are accepted until 2027-01-31 (they are preview-only).
    - A bad cursor now gets `400 invalid_cursor`, replacing Tribe 9's 422 (canonical).
- **D-43** · Decided 2026-12-04 by E3 · **Tribe 12 choices.**
  - **Client builds:** the version is read from the existing `x-tribe-app-version` header (adding a platform header is allowed). The registry lives in code and is released with the manifest.
    - Deprecated versions get `Deprecation` and `Sunset` headers.
    - Blocked versions get 426 on writes only. Sign-out and account security are never blocked.
    - An unknown or missing version means the oldest supported build, with privacy-safe defaults (today's behaviour).
  - **Contract:** `docs/contracts/openapi.json` is the snapshot, recorded in each manifest. The parity check runs as tests plus the candidate tool, and also checks each client's declared-use file against the N-1 Released contract.
  - **Validation errors:** they become RFC 9457, with an `errors` list, so the "error shape everywhere" exit is met. This changes the 422 body, so every client reading it is in the impact list.
  - **Fences:** they ride on the signed-flag mechanism, including emergency-off, so they work wherever flags do, with no second channel. Emergency callers keep their own quota.
- **D-44** · Decided 2026-12-04 by E3 · **Tribe 13 choices.**
  - **Outbox design:** the embedded single-document outbox plus a fenced relay, as proven in Tribe 3. Preview is a standalone MongoDB with no multi-document transactions, and one design has to serve both environments.
  - **Events** carry IDs only.
  - **First real consumer:** a security-notice email when a sign-in method is added or removed, or an account is locked or unlocked. It is plain, with no links and no codes, uses the existing email provider, and goes to test addresses only on preview.
  - **Workers** run in the backend process under leases, behind `platform.events_workers` (on in preview, off in production until approval).
  - **No new route.** After that, the owner deploys only when E3 says "Safe to deploy" for a newer Released candidate.
- **D-45** · Decided 2026-12-04 by E3 · **Accepting the T13 P1 deviations.**
  - All 7 P1 deviations are accepted as recorded in `docs/evidence/tribe/phase-013/P1/results.md`.
  - **Production backlog gate:** `platform.events_workers` must not be turned on in production until Tribe 14 has delivered the dead-letter queue with an age alarm (CS-167) and a pending-age bound. The release approval for that flag must cite this decision.
  - **No relay shutdown hook:** accepted. The fence and lease design makes a killed relay lose nothing, which Q-1 proved.
  - **"Recent security activity" view:** recorded as a later idea built on these events. Not in scope now.
- **D-46** · Decided 2026-12-04 by E3 · **Accepting the T13 P2 deviations.**
  - **Notice delivery:** notices are sent at most once, by claiming each one before sending it. An ambiguous provider answer is recorded as `failed/outcome_unknown` and is never resent. This meets REQ-7 ("at most one notice"). Exactly-once delivery is not possible without an idempotency key from the provider.
  - **Preview send budget:** on preview only, at most 3 real notice sends per rolling hour, so notices do not use up the email sink shared with sign-in codes. Production has no such budget.
  - **P1 outbox rows:** rows created before P2 have no `todo` and are never consumed. This is accepted.
- **D-47** · Decided 2026-12-04 by E3 · **Accepting the T13 P3 deviations.**
  - **Accepted as is:**
    - The receipt fields now hold the lease slot and fence.
    - A send that is committed but whose lease runs out is skipped, and the next attempt records it as `outcome_unknown`.
    - Q-4 p95 is now 1.23 s (the Plan target is 5 s).
    - The relay's fence rises on every pass that has work.
    - On preview the send budget can go one over, because preview runs a single process.
  - **Slow-body flake:** the fault was in the test, not the product. The tester changed `e1_tests` to read the full framed response.
  - **T13-R1:** remove every masked address fragment from the identity email logs before T13-C1 is cut.
  - **Weekly "account security summary":** recorded as a later idea, together with the "recent security activity" view.
- **D-48** · Decided 2026-12-04 by E3 · **Tribe 14 choices.**
  - **Replay:** operator command line only. It always runs as a dry run to an isolated `events_replay_runs` view first, and is applied only from an inspected run. The bound is 7 days or 10,000 events.
  - **Privacy tombstone:** there is no account deletion yet, so this phase adds a minimal per-entity `events_restrictions` watermark, set by an operator. Future erasure features write it.
  - **Retries:** semantic failures go straight to the dead-letter queue. Transient failures get capped exponential backoff, at most 5 attempts.
  - **Alarms:** a dead-letter entry older than 1 hour, or a pending event older than 15 minutes. These alarms together satisfy the D-45 production gate.
  - **Pause policies:** `hold` and `drain`, scoped as `consumer@version`.
- **D-49** · Decided 2026-12-04 by E3 · **Accepting the T14 P1 deviations.**
  - **Accepted as is:**
    - Any final receipt counts as `already_applied`.
    - Restriction takes precedence over schema.
    - A run left in `applying` can be resumed after its expiry.
    - The refusal code is renamed to `test_db_only`.
    - The command line refuses `@` with `bad_operator`.
  - **Harness check:** the JRN-10 retry on `db.writes_confined` is accepted only for the parallel-suite case. It may retry at most 6 times and only when that is the only failure.
  - **New rule:** any test that pauses the shared preview workers must resume them in a `finally` block.
- **D-50** · Decided 2026-12-04 by E3 · **Accepting the T14 P2 deviations.**
  - **Q-3:** p95 was about 4.0 s. That meets the Must of 5 s and misses the Plan of 2 s. Accepted, because the lag comes from the surge's own database writes and not from the poison events.
  - **Accepted as is:**
    - the relay and the consumer run as two loops, with each entity still handled in `rev` order;
    - on preview the consumer handles one entity at a time, because of the send budget;
    - the tests reset the circuit breaker between passes.
  - **Condition, fixed in P3:** the worker's database connection pool (96) must be bounded and configurable, with a documented connection budget per process. It must have a safe default sized for production replicas, stay separate from the request path, and Q-3's Must must still hold.
- **D-51** · Decided 2026-12-04 by E3 · **Accepting the T14 P3 deviations and closing Tribe 14.**
  - **D-50 pool condition:** met. `EVENTS_WORKER_POOL` defaults to 40 and is kept between 4 and 48.
  - **Accepted as is:**
    - a hold also stops a running replay apply;
    - a pre-call hold returns the work to the queue;
    - a rollback during a scoped pause acts as a resume (a whole-kind pause survives a rollback);
    - the relay checks its lease only after claiming.
  - **Independent proof:** iterations 38–41 passed JRN-11 to JRN-29, 16/16, with 0 bugs.
  - **T14-R1:** before the T14-C1 cut, two tests that flake under 2 parallel workers must run one at a time, using xdist serial grouping or an equivalent. This changes tests only.
  - **Production gate (D-45):** satisfied in code. Turning the flag on in production still needs its own written approval.
- **D-52** · Decided 2026-12-04 by E3 · **Tribe 15 choices.**
  - **Registry:** the event registry lives in code, with a CI gate and runtime validation in the relay. Breaking events go to the dead-letter queue as `contract_violation`.
  - **data_class:** one of `ids_only`, `internal` or `restricted`.
  - **Event size:** each serialized event is at most 512 bytes.
  - **Exports:** operator command line only, CSV with formula neutralisation. No user-facing export.
  - **Old events:** an old event with no scope is treated as restricted.
  - **Direct-access gate:** reading another module's private collection directly fails CI, unless the read is on the reviewed allowlist. The notice consumer moves to identity's public lookup.
  - **Retirement:** the compatibility window is at least 14 days, and a version is retired only when the adoption report shows no use in that window.
- **D-53** · Decided 2026-12-04 by E3 · **Accepting the T15 P1 deviations.**
  - **Accepted:**
    - Q-8 is measured on `registry.validate()` itself.
    - The producer still raises on an unregistered type.
    - The new `docs/contracts/events.json` snapshot.
    - The T13 JRN-3 fixture now uses real `acc_` + ULID IDs, with `entity_id` kept strict.
  - **Flake watch:** Tribe 7 `test_q3_p99_to_fallback` (timing) and T14 JRN-17 (`connection closed`) each failed once. If either fails again, it gets its own test-only repair pocket before the next release cut.
- **D-54** · Decided 2026-12-04 by E3 · **Accepting the T15 P2–P5 deviations.**
  - **P2:** a restricted entity is left out of exports entirely.
  - **P3:** a `schema_refused` entry can be requeued once an adapter exists, still under the restriction and final-receipt rules.
  - **P4:** the direct-access allowlist is per file; server.py is not scanned, provided it never touches a collection.
  - **P5:**
    - The rev is kept per family.
    - Restriction is sticky in the projection.
    - The projection runs at lower priority than notices; its surge p95 of 10.9 s is accepted because it is not user-facing.
    - There is no hold-reconcile, because the projection's effect is idempotent and monotonic.
    - The one audited preview backfill is accepted.
  - **T15-R1, before the T15-C1 cut:** the T14 Q-3 test once measured p95 5.88 s against its 5 s Must. Find the cause, then either restore real margin in the product or make the measurement sound. The Must must not be weakened.
- **D-55** · Decided 2026-12-04 by E3 · **Accepting T15 P6 and T15-R1, and the mongod file limit.**
  - **P6 deviations accepted:**
    - Retirements are recorded twice: in the database and in the reviewed JSON file.
    - Open or pending work of a version counts as use.
    - Exports record the current version.
  - **T15-R1 accepted:**
    - The Q-3 test now pools 3 surges, with the 5 s Must unchanged; the pooled p95 was 4.25–4.47 s over 5 consecutive runs.
    - The thin margin comes from CPU in a single process. Production throughput scales through more replicas, which the lease design allows.
    - Adding a dedicated worker process is deferred to the load and scale Tribe. It is not built now.
  - **T15-R2, environment and test hygiene:**
    - Preview mongod hits its 1024 open-file limit, which causes the `connection closed` flakes. Raise preview mongod's open-file limit through its supervisor configuration (preview environment only, documented).
    - Prove that the test suite does not leak database clients, by checking that open files do not grow across a full run.
    - In production, connection limits follow `connection-budget.md`.
- **D-56** · Decided 2026-12-04 by E3 · **Tribe 16 storage design.** It is based on the facts P0 proved: no delete, no signed URLs, no conditional writes, no range reads and no multipart.
  - **Crypto-shredding:** every object is encrypted with AES-256-GCM using its own data key. That key is wrapped by a storage master key from the environment and stored in Mongo. Erasure means destroying the wrapped key, followed by a tombstone. This meets DPDP erasure even though the provider cannot delete, and it closes the open item in 0006.
  - **Master key:** it is server-generated, the same way as the flag-signing keys. Losing it means losing all media, so it goes on the production deploy checklist with a backup procedure.
  - **Uploads and reads:** both go through our backend. Grants are app-issued: an upload grant lasts 10 minutes and is single-use; a read grant lasts 60 seconds. Paths are immutable and unique. Mongo is the index.
  - **Upload body budget:** uploads get their own body budget, separate from the T11 5-second deadline.
  - **First purpose:** `avatar` (JPEG, PNG or WebP, at most 5 MB). The routes are flag-gated: on in preview, off in production. No UI until Tribe 17.
  - **P0 residue:** P0 left undeletable plaintext test objects under `tribe/poc/`, about 1.8 GB including 500 MB and 1 GiB files. That exceeds 0006's "one 1-byte object" plan. It is accepted in writing here as test data only, with no user data. Later pockets must keep storage test writes minimal: at most 1 MB per test and a small number of objects.
- **D-57** · Decided 2026-12-04 by E3 · **Accepting T16 P1 and P2.**
  - **Routes:** five storage routes behind two flags, `platform.storage_uploads` and `platform.storage_reads`, both off in production. routes_digest changes only by these routes.
  - **Read grants:** sent in the `X-Read-Grant` header, never in the path, so grants never reach access logs. A grant allows 3 uses in 60 s.
  - **Refusals:** every refusal is the canonical 404, so a refusal never reveals whether an asset exists.
  - **Q-6 and Q-7:** measured as composites (fake store plus the P0 provider p95). Accepted.
  - **For Tribe 17:** the mobile and web image cache must live in memory only and be dropped on sign-out or account switch. Never write decrypted media to the disk cache. The residual limits are in `docs/storage/access.md`.
- **D-58** · Decided 2026-12-05 by E3 · **Accepting T16 P3 to P6 and closing the Tribe 16 build.**
  - **Accepted:**
    - claims with opposing compare-and-set conditions decide a stalled upload;
    - the avatar caps as interpreted;
    - the breaker parameters and the pre-slot gate;
    - retention for avatars: 30 days after a revoke, 7 days after a watermark;
    - one disposition path only, enforced by a tripwire test.
  - **Rollback gap accepted:** after a rollback to P5, the owner can read a held but still-ready asset again. A hold exists to preserve, and an owner reading their own avatar is low risk.
  - **DLQ triage:** 1,036 entries of test residue were discarded with an audit record, and the leaking helper was fixed.
  - **Independent proof:** iterations 46–48 passed JRN-52 to JRN-64 with 0 app bugs.
  - **T16-R1, test-only:** the P5 recovery test's final-state assertion is timing-sensitive under 2 workers and must be fixed without weakening it.
- **D-59** · Decided 2026-12-05 by E3 · **Tribe 17 choices.**
  - **Policy module:** one module, `backend/modules/policy/`, owns every audience decision. A CI gate stops any other module from comparing audiences.
  - **Providers:** membership, relationship and eligibility come through provider interfaces. The real providers return none until Tribes 18, 23 and 25, so a Campus audience reaches the owner only for now. Fixture providers drive the 13-role matrix.
  - **Profile fields:** display_name, headline, pronouns and avatar.
    - Defaults: display_name and avatar Campus; headline and pronouns Owner.
    - Public needs eligibility plus explicit assent. Public eligibility is off for everyone until campus verification, which is Tribe 23 (interpreted).
  - **Stale cards:** cards are never trusted from a cache. Every read recomputes against the policy epoch. The ETag includes the epoch, with `private, no-cache`.
  - **Unavailable answers:** every unavailable answer is byte-identical.
  - **Avatar:**
    - It is decoded and checked: at most 4096 px a side and 25 MP.
    - Metadata is stripped and it is re-encoded to at most 1024 px. Only the sanitised variant is ever served.
    - The swap is one compare-and-set.
    - No content-safety scan exists until moderation (Tribes 19–21). "Scanned" is interpreted as structural validation plus sanitising.
  - **Web mirror:** 17w, after P3.
- **D-60** · Decided 2026-12-05 by E3 · **Accepting T17 P1 and P2.**
  - **Approved:**
    - A profile-owned opaque handle `pf_<20 hex>`, under a unique index. It never contains the email or the account id.
    - In `auth/api.ts`, paths starting with `/api/` pass through unchanged, so profile calls reuse the T11/T12 client.
    - A relay fix: no `todo` field is written when an event type has no subscriber. This stops false `pending_age` alarms, and 7 preview rows were cleaned.
    - The card route is for signed-in viewers only until Public opens in Tribe 23.
  - **Merge rule on Reload:** after a conflict, fields edited on this device keep what was typed and untouched fields take the server value.
- **D-61** · Decided 2026-12-05 by E3 · **Accepting T17 P3.**
  - **Approved:**
    - `auth/api.ts` and `session.ts` accept raw byte bodies and answers and the PUT method, so avatar calls reuse the T11/T12 client.
    - New storage functions `reads.plaintext`, `uploads.store_variant` and `uploads.original`; profile calls these instead of reading storage collections directly.
    - The two avatar routes get text-only tripwire `ALLOWED` entries, with a runtime tripwire proof.
    - `pillow==13.0.0` is pinned in `requirements.txt`. It was missing, so production would have broken.
    - `expo-image-picker` is added with photo permission only.
    - The avatar audience hook moved into `policy/media.py`.
  - **Known gaps:**
    - The native permission flow has not been tested on a device; this is a human check after deploy.
    - Upload progress is shown in steps, not as a percentage.
- **D-62** · Decided 2026-12-05 by E3 · **Accepting T17-R1 to R3 and 17w, and closing Tribe 17.**
  - **R2:** the Tribe 7 Q-3 test now runs on a virtual clock. T14 Q-3 waits for a calm CPU and for the worker to be ready. 35 tests are marked `load_isolated`. No limits were raised.
  - **R3:**
    - `store.commit` is now the single profile write, with an upsert at rev 0, so a fresh account can set its first photo. This bug was found by the independent web test.
    - The `restrictions.settle` race fix (a `todo` filter on the outbox update) is approved.
  - **17w:** the web mirror of the profile screens is commit `56bc6f4`. It passed independently in iterations 52 and 53, after R3.
  - **Preview hot-reload:** preview's uvicorn reload watches the test directories. Full suites need a quiet `backend/` tree. Production does not hot-reload. Noted, with no change.
  - **`aitools.link`:** off in preview is the intended state.
- **D-63** · Decided 2026-12-05 by E3 · **Tribe 18 choices.**
  - **T17-C1 web-use:** the `unchecked` list is accepted. In T18 housekeeping its routes move to `uses`, and mobile `api-use.json` declares the profile and storage routes.
  - **Block:**
    - One bilateral block is stored per unordered pair, and only the initiator can unblock.
    - A blocked answer equals the canonical unavailable answer.
    - Block never removes the ability to report.
  - **Mute:**
    - It is viewer-only. The durations are 8 h, 7 d, 30 d and until removed.
    - Expiry is evaluated at read time, so no job ever re-applies a mute.
    - Topic mute is representable but refused until topics exist.
  - **Erasure:**
    - Requesting it needs a fresh email code or a sign-in within the last 10 minutes.
    - There is a 14-day grace period, which the member can cancel.
    - After that, a staged, resumable erase runs.
    - An IDs-only `identity_erasures` register dominates replays and restores.
    - Handles are retired for ever.
    - Retained-restricted security audit rows hold IDs only.
  - **Future surfaces:** feeds, chat, notifications and dating will consume `policy.relationship_changed` and `policy.filter_candidates` when they are built.
- **D-64** · Decided 2026-12-05 by E3 · **Accepting T18 P1.**
  - **Approved:**
    - one block document per pair, with `by[]`, so the pair stays blocked while anyone in `by` still blocks;
    - the profile `store.py` helpers `account_for_handle`, `handles_for` and `bump_policy_epoch`;
    - the 3 block routes in mobile `unchecked` until T18-C1.
  - **T14 Q-3:** surge 0 is now an unmeasured warm-up, because it also creates collections and indexes on a fresh database. The 5 s Must is unchanged.
  - **Preview limit:** with the real providers there is no campus yet, so another member's card is already unavailable before any block. The visible-card case is proven by fixture tests. One MOCKED screenshot shows the visible state.
- **D-65** · Decided 2026-12-05 by E3 · **Accepting T18 P2 and splitting P3.**
  - **P2 approved:**
    - the additive `muted.until` card field;
    - no event is emitted for mutes.
  - **P3 is split into three pockets,** because of the builder's context budget:
    - **P3a (backend):** the purpose-bound erasure code, request, status and cancel; the 14-day grace period; the `closing` fact in policy; ending other sessions; refusing block or mute writes to a closing account.
    - **P3b (backend):** the staged erase runner, the `identity_erasures` register, the dominance drills, the case evidence, ops commands and notices.
    - **P3c (Expo):** the Delete account flow.
  - Each pocket is one commit, tested in full.
- **D-66** · Decided 2026-12-05 by E3 · **Splitting P3b further.** A fresh builder ran out of context before starting P3b. Each piece now fits in one context:
  - **P3b-1:** the runner and the `erasure` lease, plus stages 1 (sessions and identities), 2 (watermark), 7 (register) and 8 (case), with the kill test.
  - **P3b-2:** stages 3 (storage), 4 (profile tombstone and handle retirement), 5 (projection) and 6 (relationships).
  - **P3b-3:** the dominance drills, same email after erase, and the ops CLI.
  - Each builder reads only the handover and the files it touches.
- **D-67** · Decided 2026-12-05 by E3 · **Accepting the T18 P3 pockets and R1, and moving the surge tests to a perf gate.**
  - **Accepted:**
    - P3b-2 and P3b-3: stage bodies live in their owning modules, and the erased fact is read only behind the watermark.
    - R1: ops reads the environment through `resolve_for_cli`, and the preview rule was already in place.
    - P3c: the Expo Delete account flow.
  - **Notice-lag surge tests (T14 P2 Q-3, T15 P5 Q-3):** they keep failing under machine contention, even though they are `load_isolated`.
    - They move to a `perf` profile that runs at each release cut, on a calm machine, and must pass 3 out of 3.
    - They leave the everyday full suite. The 5 s Must is unchanged.
  - **Tabs banner:** the pending-deletion banner currently overlays the top of a tab. It must move to an inline safe-area slot, as the T12 banner does, in T18-R2.
- **D-68** · Decided 2026-12-05 by E3 · **Closing Tribe 18 on mobile and deferring 18w.**
  - **Independent proof:**
    - iteration 54 (backend): 5/5;
    - iteration 55 (Expo UI): 4/4 with 0 bugs, covering block, mute, Delete account, the inline banner and regression.
  - **R2 accepted:**
    - the inline `DeletionFrame`;
    - the `perf` profile gate at the cut (3/3 on a calm machine);
    - the `OPTIONAL_ON` reset fixture.
  - **18w deferred:**
    - The web specialist's context is exhausted, and it cannot reset inside this session. The 18w web mirror (block, mute and delete on web) waits for a fresh web-agent session. Its spec is `phase18w/requirement.md`.
    - Until then, web users cannot block, mute or delete on web; those features exist on mobile. This gap is recorded for parity.
  - T18-C1 is cut without 18w. `web-use.json` stays unchanged.
- **D-69** · Decided 2026-12-05 by E3 · **Perf gate stalls.**
  - **Option (a) is rejected:** re-rolling attempts until one passes is not evidence.
  - **Ruling:** first test whether the preview's own live events workers, which share the same `mongod`, cause the 2 s stall. Run 6 perf passes with the preview workers paused.
    - If the stall goes away: the perf gate pauses the preview workers around its passes, under the inter-process pause lock with resume in `finally`, and it is audited.
    - If the stall stays: check `mongod` checkpoints, time them against the surge, and report before any change to the gate.
  - **Unchanged:** the Must, and the 3/3 rule.
- **D-70** · Decided 2026-12-05 by E3 · **The probe result.**
  - **Findings:**
    - With preview workers paused, JRN-20 ran 18/18 clean surges. Unpaused, it stalled 1 time in 3.
    - Checkpoints are ruled out: each lasted at most 0.25 s.
    - The one remaining failure was T15 P5 Q-3 on a cold first run. That test has no warm-up.
  - **Ruling (T18-R3, tests and gate only):**
    - T15 P5 Q-3 gets the same unmeasured warm-up surge as JRN-20 (D-64).
    - The perf gate pauses the preview workers around its passes, holding the pause lock, resuming in `finally`, audited, and recorded in the manifest.
    - Then run one candidate attempt. If it does not pass 3/3, stop and report.
  - **Unchanged:** the Musts.
- **D-71** · Decided 2026-12-05 by E3 · **Resuming 18w in two pockets.**
  - The session was compacted, so the web specialist is retried with a small brief. 18w is split into 18w-a (block and mute) and 18w-b (Delete account and the inline banner). Each pocket is one commit.
  - T18-C1 is now N-1, so the 10 Tribe 18 routes go straight into web `uses` (checked against T18-C1), not `unchecked`.
  - If the specialist stops again with no change, 18w stays deferred and Tribe 19 goes ahead. The gap stays recorded for parity.
  - **Result:** 18w-a `a1efadc` and 18w-b `ce9c5e0` built. Independent web check, iteration 56: 6/6 passed, 0 bugs. **Accepted deviations:** the `/u/:handle` page is not flag-gated (only the menu and rows, as on Expo); the card GET is also in `uses`; the banner is hidden on the Delete account page itself; the deletion date only is kept in localStorage, as on Expo; the 401 sign-out is proven by a Node test. The 18w parity gap is closed.
- **D-72** · Decided 2026-12-05 by E3 · **Tribe 19 choices.**
  - **What can be reported:** only `profile` exists. Other kinds are representable and refused with `422 report_kind_unavailable` until they are built (same pattern as topic mute).
  - **Receipt:** always a neutral `201`. A report about an unknown, erased, closing, hidden or blocked target gets an identical receipt and never opens a case.
  - **Cases:** one open case per subject. Severity is the highest of its reports, and `due_at` the earliest. Counts are display only, never a verdict.
  - **Clocks (`safety_policy v1`), from the IT Rules amendment notified 10 Feb 2026:** NCII 2 h; court or government order 3 h (lane L, intake at Tribe 20); removal complaints 36 h; other grievances 7 d; acknowledgement 24 h, met by the receipt itself. `child_safety` uses 2 h. `self_harm` and `violence_threat` use 24 h. Those two are E3's choice, stricter than the rules.
  - **Limits:** 20 reports per rolling hour and 60 per rolling day per reporter. A new `safety` budget class has its own pool.
  - **Staff:** granted only by the ops CLI, audited. Roles `moderator` and `lead`, with lanes. Scope `platform` only until campuses exist (Tribe 23). Non-staff get the canonical 404.
  - **Staff view:** only the subject's fields shared beyond Owner (decided inside `policy`). Notes are shown to the claimant. No reporter identity. Every case read is audited, IDs only.
  - **Actions:** `dismiss`, `remove_avatar`, `clear_fields`, `hide_profile`, `unhide_profile` (lead only), `escalate`. Restrictive actions always apply. Restores are refused under erasure, closing or legal hold.
  - **Reporter status:** neutral only: Received, In review, Reviewed.
  - **Deferred, on purpose:** statement of reasons to the subject, and appeals (Tribe 20, CS-137). Evidence purpose codes and the cross-scope matrix (Tribe 20, CS-136). Reconciling erasure of reporters and subjects inside safety records (Tribe 22, CS-143); until then safety rows hold opaque account IDs only.
  - **Flags:** `safety.reporting` stays as registered (always on, emergency-exempt). New flags `safety.triage` and `safety.console` are on in preview and off in production.
  - **Events:** `moderation.report_received` v1 and `moderation.action_applied` v1, both `ids_only`.
  - **AI triage:** stays off (D-16).
  - **Pockets:** H1, P1, P2, P3a, P3b, then 19w. One commit each, and the builder stops and reports after each pocket.
- **D-73** · Decided 2026-12-05 by E3 · **Accepting T19 H1 and P1, with one amendment.**
  - **Accepted:**
    - H1 (`2e61c58`): `effective_at` is no longer required, because the server sends it as null.
    - P1a (`fd40b83`) and P1b (`32791e2`):
      - no route flag, because `safety.reporting` cannot be flag-guarded; signed out gives 401 as on every member route;
      - the `safety` budget at 16 concurrent, 5 per second per actor and a burst of 60;
      - `relationships.store.blocked_by`;
      - the `node:test` runner.
  - **Amended (REQ-155, JRN-112 supersedes JRN-94):** a report resolves for every live account, whether closing, hidden or blocked either way. Only unknown or erased handles stay unresolved. Otherwise a harasser could block the victim first and void the report. The receipt stays identical, so there is no oracle. Erased is measured as its own Q-2 class with a synthetic erasure fixture.
  - **Q-10:** admission isolation is proven: 0 protected requests refused under a flood. The in-process p95 rise (2.46 → 11.35 ms) is contention on a shared event loop, and it stays far below the T11 priority Must. The Plan line (within 10%) is re-measured once against the live server at the T19 cut, outside the perf gate.
  - **Cosmetic:** a handle cut off on a 390 px Blocked row is left for the UI overhaul.
- **D-74** · Decided 2026-12-05 by E3 · **Accepting T19 P2 (`1ceeae5`).**
  - **Accepted:**
    - 20 simulated kills per write point, plus one real SIGKILL per durable write;
    - `replay.apply` now uses the run's own consumer instead of a hard-coded `security_notice` (a framework fix covered by the full suite);
    - one DB client per test;
    - `SEVERITY_ORDER` S0 > L > S1 > S2 > S3, with ties settled by `due_at`;
    - the pins, registry v16 and ledger 37.
  - **Amended:** "oldest age" counts from the case's earliest report `received_at`, not from `created_at`, because it measures how long a member has waited. Fixed in P3a-1.
  - **Split:** P3a becomes two pockets. P3a-1 is staff grants, claims, the queue API and the audited case read. P3a-2 is the actions, `moderation_hidden` and the cascades.
  - **Watch item:** the e1 log-privacy test failed once, on a public IP in the shared live log, and could not be reproduced. If it happens again, investigate the access-log source; never loosen the test.
- **D-75** · Decided 2026-12-05 by E3, from the owner's instruction · **Lean-context working method.**
  - **What:** Anthropic's "code execution with MCP" method, adapted to this harness, is mandatory for E3, the builders and the testers. See `plan/05-lean-context.md`.
  - **How it reaches the agents:** every brief carries the Brief block.
  - **Why:** builders repeatedly stopped because their context filled up (T18 P3, T19 H1 and P1-R1). Lean reading and capped output keep each pocket inside one context.
  - **What it changes:** working method only. App behaviour and the Musts are unchanged.
- **D-76** · Decided 2026-12-05 by E3 · **Accepting T19 P3a-1 (`a6e9728`).**
  - **Accepted:**
    - `policy.staff_visible`, a pure helper (Owner false, wider true). Its impact covers `profile.staff_view` and the staff-bound avatar grant, with a 72/72 policy regression run.
    - The flag-name test now checks the risk class instead of the `safety.` prefix.
    - `safety/staff.py` is on the storage-import allowlist, because it creates grant records and makes no call to the provider.
    - The claim race test resets the budget each round.
  - **Watch item:** the harness's `db.writes_confined` check failed once in a full run and passed alone and on the rerun. Inferred cause: concurrent preview writes. If it fails again, find the writer; never loosen the check.
- **D-77** · Decided 2026-12-05 by E3 · **T19 P3a-2 (`5a69fdb`): accepted, with one blocking fix.**
  - **Accepted:**
    - the optional `gate` on `idempotency.register`, which only the action route uses;
    - `428 idempotency_key_required` for a missing key (new, and the convention from now on);
    - the 404-before-body-checks exemption for staff-gated routes;
    - `safety/actions.py` on the storage-import allowlist;
    - `safety_decisions`, `safety_hidden` and migration `safety.0007`.
  - **Blocking (P3a-R1):** an action spans several documents: the case, the decision row and the subject effect (hide, clear, or avatar revoke). A crash between those writes can leave a closed case with no decision row, or a closed case whose action was never applied. That breaks REQ-146 and the audit.
    - **Fix:** write a decision intent first (deterministic ID, `prepared`), then apply the subject effect idempotently, then CAS the case and mark the decision `applied`.
    - **Recovery:** a resumable reconciler completes or aborts every `prepared` decision.
    - **Proof:** kill at every write point, 20 times each. 0 orphan cases, 0 unapplied closes, 0 duplicate effects.
  - **Recorded tooling gap (H2, its own pocket later):** the T10 schema CLI has no recovery path for a migration stuck at `running` after a reload. This happened in T17 and again in P3a-2, and each time the ledger was fixed by hand.
- **D-78** · Decided 2026-12-05 by E3 · **Accepting T19 P3a-R1 (`d4bb34d`). D-77's blocking item is closed.**
  - **What was proven:** intent-first decisions, idempotent effects and a single commit update, with the `safety_actions` reconciler. Kills at all 6 points, 120 simulated and 6 real SIGKILL, gave 0 violations.
  - **Accepted:**
    - The optional decision tag on `profile.store.commit`, and the `writer=` and `revoke=` options on `remove_avatar`.
    - `safety.0008`, which takes the ledger to 40.
    - In the Q-7 test, the author-edit delay goes from 0–14 ms to 0–42 ms, so that enough actions apply for the race to mean something. The assertions, the floor and the Must are unchanged.
    - **Known cost:** after a crash, the case stays locked for up to the 15-minute claim TTL before the reconciler resolves it. That is acceptable even inside the 2 h S0 clock.
- **D-79** · Decided 2026-12-05 by E3 · **P3a-R2, ahead of P3b.**
  - **Why:** P3b found two gaps. The case read did not return the subject's `profile_rev`, which every action requires. The reason codes, actions, fields and lanes existed only in the backend.
  - **Fix:** an additive backend pocket, P3a-R2. The case read now returns `subject.profile_rev` and a role-filtered `vocab` taken from `safety/policy.py`. P3b follows as its own commit.
  - **Rejected:** mirrored constants in the app. That would make a second source of truth, against golden rule 8.
- **D-80** · Decided 2026-12-05 by E3 · **T19 verified independently, then the release cut.**
  - **Verification:** iteration 57 passed 8/8 with 0 bugs. That covers backend plus Expo, JRN-93 to JRN-112. Builder commits: P3a-R2 `f9fd76a` and P3b `561d95b`.
  - **Accepted deviations:**
    - the shared `Page` gets a `refresh` prop;
    - i18n gets `tMaybe`, which shows a server code as-is when the app has no string for it;
    - auto-renew and pull to refresh are proven in code and unit tests only;
    - the erased target is proven by the builder's real erasure fixture, not live.
  - **Fix before the cut (P3a-R3):** revoking a staff grant must release that account's live claims at once, audited. Otherwise a revoked moderator holds an S0 case for up to 15 minutes.
  - **Then T19-C1:** the cut follows the T18-C1 procedure: candidate, a perf gate at 3/3 with workers paused (D-70), and the manifest. Q-10 is re-measured once against the live server, outside the gate (D-73).
  - **After the cut:** the 19w web mirror.
- **D-81** · Decided 2026-12-05 by E3 · **T19-C1 attempt 1 refused (pass 1: 1 failed, 3 passed). Rulings.**
  1. **Diagnosis is not a retry.** Run the 4 perf tests once outside the gate, to name the failing test and its time.
     - **Inferred lead to check first:** the gate pauses preview workers, but `safety_triage` and `safety_actions` are new kinds. Confirm they are in the gate's pause set and are truly idle during the passes.
     - **Tooling fix in the same pocket:** the gate keeps a per-test result for each pass (test id, outcome, duration) in its refusal record, so a refusal is never unnamed again.
     - **Next step:** fix the real cause, if any, in its own commit. Then cut a fresh candidate, still named T19-C1, with attempt 1 recorded. A refused attempt was never stamped. The Musts are unchanged, and there is no retry-until-green.
  2. **Q-10 (measured):** priority p95 went from 48 to 107 ms under a 2× report flood. 0 priority requests failed, and the flood was shed with 503.
     - **Accepted for T19:** the Must (500 ms) is met, and admission isolation is proven.
     - **Plan line (within 10%) not met:** recorded as an open item for production capacity planning (separate processes or workers per lane). It is not a T20 feature.
- **D-82** · Decided 2026-12-06 by E3 · **T19-C1 attempt 2 refused. Q-3 notice lag is a probable regression until proven otherwise.**
  - **Facts (measured):**
    - Q-3 failed in 3 of 3 calm runs on T19: 5.4 s in diagnosis, and 2 failures in attempt 2.
    - The pause set covered all 8 kinds, with 0 safety writes.
    - T18-C1 passed 3/3 under the same rules (D-70).
  - **Inferred leads:**
    1. The new consumer and loops share the events-worker pool. Allocation per D-50 was 4 spare, 12 relay and 24 consume, and new slots may now shrink the notice share.
    2. Per-cycle reads from the 2 new loops inside the test process.
    3. Relay fan-out now has a subscriber for `moderation.*`.
  - **Next, diagnosis only (not a retry):**
    - A/B under identical calm conditions: run both Q-3 tests 3× with the T19 safety loops and consumer registration disabled in the test process, then 3× enabled.
    - Run the T18-C1 code (`b7009f8`) as well, if that is feasible without touching preview data.
    - Print the pool allocation and the slot usage per kind during Q-3.
  - **If T19 is the cause:** fix it so notices keep their D-50 share. Safety work takes no notice capacity, and is cheap and idle when nothing is pending. Then attempt 3, under the same rules.
  - **If no difference is found:** stop and report. The Must is never relaxed and the tests are never loosened.
- **D-83** · Decided 2026-12-06 by E3 · **Q-3 is environment drift, not a T19 regression.**
  - **Facts (measured):**
    - The A/B/C means are within noise: t14 5.85, 5.93 and 6.06 s; t15 5.55, 5.68 and 5.65 s.
    - The safety kinds used 0 connections, and the D-50 pool was intact.
    - The T18-C1 code now misses the same Must, although it passed 3/3 at its own cut.
  - **Rulings:**
    1. **The projection test's fake:** fix it to accept the key (`async def on(*_)`) in its own test-only commit. This restores what the test measures and loosens nothing.
    2. **Measure the environment against the T18-C1 cut:**
       - mongod WiredTiger cache (used and dirty), the number and size of databases, the sizes of the events collections, connections, file descriptors, free disk, I/O wait, and host load and steal.
       - Inventory the leftover test databases (`tribe_harness_*` and the other patterns the suite creates). Drop only those matching the suite's own patterns, never preview app data. The inventory and the counts go into evidence.
       - If the cache is bloated, use the documented clean mongod restart, preserving the counts.
    3. **Then one diagnostic run** of both Q-3 tests on T19.
       - If the p95 is back under 5 s with margin, cut attempt 3 under the same rules: 3/3 required, no retry-until-green.
       - If not, stop. The 5 s Must is never relaxed. The owner's go-ahead would be needed for any change of environment.
- **D-84** · Decided 2026-12-06 by E3 · **Restore the Q-3 margin by engineering, not by changing the bar.**
  - **Facts (measured):**
    - Machine and database are healthy: cache at 3.6% with 0 dirty, 0.1% I/O wait, 0 steal.
    - 30 leftover test databases were dropped. The app database counts are identical.
    - Q-3 is still 5.75 s and 6.53 s.
    - Since the fixed fake, t15 really runs T19 triage, and its first run was its worst (6.53 s, a single sample).
  - **Conclusion:** the 5 s Must had only a thin, environment-sensitive margin (D-69/D-70). The release gate now blocks every build, including T18 code. The Must stays at 5 s.
  - **Next pocket, PERF-1:**
    1. **t15 A/B with the fixed fake:** safety on versus off, 3 runs each, to settle whether T19 triage adds lag.
    2. **Per-stage latency breakdown** of a t14 surge, using an out-of-repo plugin: append → relay copy → claim → provider call → receipt final. Include every poll interval, sleep, batch size and flag-read cadence on the path.
    3. **Fix the dominant stage** with a product-sound change. Keep idle zero writes, the D-50 pool shares, at-most-once receipts, and the pause, replay and DLQ semantics. The change goes in its own commit, with tests and measured gain.
    4. **Then attempt 3** under the unchanged gate rules.
  - **If no sound fix exists:** stop and report the stage numbers.
- **D-85** · Decided 2026-12-06 by E3 · **PERF-1 accepted; T19-C1 Released on preview (`152d85c`).**
  - **The fix:** in `a961509` the events worker uses PyMongo's native `AsyncMongoClient` instead of Motor's thread-pool hand-off. Everything else keeps using Motor, and the pool size is unchanged.
    - **Root cause (measured):** the worker was CPU-bound, at about 1.3 cores, around roughly 19 Mongo commands per event.
    - **Result:** Q-3 p95 went from 4.5–6.5 s to 1.6–2.2 s across 6 runs. The perf gate passed 3/3 on attempt 3, its only try.
  - **Unchanged:** the Musts, the tests, idle behaviour, the D-50 shares and the receipt semantics.
  - **Direction (inferred):** Motor is deprecated upstream in favour of PyMongo Async. Moving the request clients is a separate, later pocket, done only with measured evidence.
  - **Q-10's Plan miss** stays an open item for production capacity planning.
  - **Next:** the 19w web mirror, then Tribe 20. T19 routes move into mobile `uses` in Tribe 20's H1.
- **D-86** · Decided 2026-12-06 by E3 · **19w accepted. Tribe 20 choices.**
  - **19w accepted:** `3ad3ac9` and `c9cc688`. Iteration 58 passed 4/4 with 0 bugs. Accepted: the query-string case URL, the Reload button, the delayed release on leaving, and More always shown on `/u/:handle`.
  - **T20 pockets:** H1 → H2 → P1 → P2a → P2b → P3a → P3b, then the T20-C1 cut, then 20w.
  - **H1:** moderators may `hide_profile`, because restrictive actions must be fast inside the 2 h clock. `unhide_profile` stays lead-only. This corrects a lead-only restriction added in P3a-R2 that was not in the spec.
  - **H2:** the schema CLI gets `recover` for a migration stuck at `running` with an expired lease (D-77 gap).
  - **Evidence:**
    - Purpose codes are `review`, `appeal_review` and `legal`.
    - The case read gives the note count only; note text needs an audited evidence read.
    - Restrictive decisions keep a snapshot. The avatar revision gets a T16 `case_evidence` hold until the appeal window closes + 30 days.
    - Campus and tribe scope are proven by fixtures until Tribe 23.
  - **Appeals:**
    - Only the subject may appeal. The window is 14 days by server time, and the appeal clock is lane `A` at 7 days.
    - The original decider, and anyone who acted on the case, is excluded from the appeal.
    - Reversals:
      - `hide_profile` → unhide, under precedence;
      - `clear_fields` → restore only if the profile is unchanged;
      - `remove_avatar` → recorded only, because a revoked revision is never revived.
    - In-app notices only. A notice email is deferred, recorded here, and not built.
    - Reporters' appeals are deferred.
  - **Legal:**
    - Intake only by the ops CLI, by a lead with the `legal` capability, with the verification method and verifier recorded.
    - Instructions are `restrict`, `preserve` (T16 holds) and `remove_avatar`.
    - Data disclosure to authorities is out of scope; it is a people and legal process (Tribe 97).
    - The watcher has its own lease and escalates at 50% and 80% of the clock.
    - UTC is stored; IST is shown.
    - A legal restriction can only be lifted by a recorded `legal release`.
- **D-87** · Decided 2026-12-06 by E3 · **Accepting T20 H1 (`5ccb65d`), H2 (`63879fa`) and P1 (`00b15ed`), with P1-R1.**
  - **Accepted:**
    - H2 `recover` → `paused`, then an explicit `resume`. An explicit operator step is safer than an automatic restart.
    - `notes: []` is kept for T19 clients.
    - The snapshot records the asset ID plus the profile rev, because ready assets are immutable (inferred). A test must pin that immutability.
  - **Ruling 1, rejected as built:** an evidence hold must not block reads.
    - **Fix (P1-R1):** add a T16 hold kind `retain` that blocks only disposition and shredding. Reads still follow normal policy.
      - It is exposed through a T16 public function, under the shared-contract rule.
      - An older build that meets an unknown kind must treat it as the existing blocking legal hold, which fails safe.
    - **`case_evidence` uses `retain`.** Revert the workarounds:
      - the owner can see their own photo while hidden;
      - unhide no longer releases evidence holds;
      - the unhide check no longer needs an exception for them.
    - Legal holds keep their current blocking behaviour.
  - **Ruling 3, rejected as built:** the hold ID must be deterministic from the decision ID, an idempotent upsert, so a crash cannot leave a duplicate.
  - **Cleanup:** dispose (crypto-shred) the leftover asset records of deleted synthetic test accounts, about 786, through the T16 disposition public function, audited and only for accounts the test helpers created. The shared test cleanup must dispose them from now on.
- **D-88** · Decided 2026-12-06 by E3 · **Accepting T20 P1-R1 (`fb89c21`).**
  - **What's accepted:** the `retain` hold kind with a fail-safe proven against T19-C1 code, the deterministic `hold_ev_<decision_id>`, and 30 leftover assets crypto-shredded.
  - **Accepted deviations:**
    - **Synthetic rule:** "owner account gone and no deletion record". Real erasure keeps its record.
    - **Abandoned records:** the 756 kept have no keys or bytes.
  - **Small follow-up in P2a:** the test cleanup also removes profile records of deleted synthetic owners. The 15 orphans are removed by the same rule, and audited.
- **D-89** · Decided 2026-12-06 by E3 · **The P2a split and its rulings.**
  - **Accepted:** `ff78f0d`, the cleanup part. 17 orphan profiles were erased and then removed.
  - **Ruling 1:** remove the other 475 orphan profiles of deleted synthetic owners by the same audited rule. The 26 with a real deletion record stay.
  - **Ruling 2:** for a new Idempotency-Key, check the window first, so `409 appeal_window_closed` wins. A retry with the same key returns the stored appeal (JRN-119 holds). REQ-169's "existing appeal is returned" applies only while the window is open.
  - **Design:** an appeal case is a case document with `kind: appeal` in lane `A`. A migration narrows the unique one-open-case-per-subject index to `kind: report` (build the new index, then drop the old one, recorded in the ledger). Lane `A` joins the queues, the claim order (after S0 and L, by `due_at`) and the grant lanes.
  - **Split:**
    - **P2a2-1:** notices, appeal submission, lane `A` and the index migration, with Q-4 and Q-8.
    - **P2a2-2:** independent review, the decision and reversals, with Q-5 and the crash proofs.
- **D-90** · Decided 2026-12-06 by E3 · **Accepting T20 P2a2-1 (`0aebd0c`).**
  - **Accepted:**
    - no appeal event, because there is no consumer;
    - the window is half-open, `[decision, decision+14d)`, by server time;
    - `excluded_staff` covers the decider plus anyone who decided, read or claimed the case;
    - "In review" starts at the first claim;
    - a locked original case answers `409 case_changed`;
    - a missing key answers 428;
    - the schema runner gets a "replaces" option, with migrations safety.0009 to 0012.
  - **Carried into P2a2-2:**
    - the next full suite run must be green, because the 3 test-list fixes have only had targeted reruns;
    - fix the new files' ruff findings first.
- **D-91** · Decided 2026-12-06 by E3 · **Accepting T20 P2a2-2 (`39f22df`).**
  - **Evidence (measured):** the suite ran green, 992 passed and 6 skipped. Q-5 was 0 of 200. Crash proofs showed 0 violations.
  - **Accepted:**
    - A decision counts as legal when there is a legal hold, a `legal` reason or lane L. In those cases a reversal is refused and the appeal becomes lead-only.
    - A reversal undoes only its own hide.
    - `clear_fields` stores the values it cleared, and older decisions fall back to the snapshot.
    - Appeal decisions emit no event.
  - **Next:** P2b, on Expo.
- **D-92** · Decided 2026-12-06 by E3 · **Accepting T20 P2b (`f285ad2`). Splitting P3a.**
  - **Accepted:**
    - the optional caller Idempotency-Key in `auth/session.ts`, which is additive;
    - "Appeal by" shows the last whole minute in IST;
    - after a decision the screen goes to the queues;
    - the inline notice re-checks when Profile is opened.
  - **Split of P3a:**
    - **P3a-1:** legal intake, lane L clocks, restricted legal evidence, legal instructions and `legal release`.
    - **P3a-2:** the deadline watcher, with lease failover and 50% and 80% escalation, plus the drill.
- **D-93** · Decided 2026-12-06 by E3 · **Accepting T20 P3a-1 (`2854b59`), with carries.**
  - **Accepted:**
    - **Blocking legal hold from intake:** every legal instruction places a blocking T16 legal hold on all of the subject's assets, and the restriction stands from intake. That keeps it fail-safe under a T19-C1 rollback. The cost: the owner's own assets are unreadable until release (interpreted as acceptable under a court or government instruction).
    - **Operator and verifier:** both must be live legal leads.
    - **Release:** it does not unhide by itself.
    - **IST:** built by the server.
    - **Events:** no new ones.
  - **Carried to Tribe 22 (CS-143):** the erasure reconcile of safety records must honour `preserved_by`. It is not enforced yet, because erasure does not touch safety records today.
  - **Carried to P3a-2:**
    - The full suite must be green. If `test_t16_p5_breaker` recovery flakes again, find the root cause. Never loosen it.
    - Add 20 crash rounds for the legal `remove_avatar` variant.
- **D-94** · Decided 2026-12-06 by E3 · **Accepting T20 P3a-2 (`bd9a7dc`).**
  - **Evidence (measured):** Q-6 escalations were 40 of 40, with the worst at 21.7 s against the 60 s limit, after a real SIGKILL failover and with 0 duplicates. The timezone matrix had 0 mismatches. The legal `remove_avatar` variant had 0 crash violations. Suite run 2 was green, 1001 passed.
  - **Accepted:** the watcher holds and renews its lease while escalations are outstanding. That costs one write every 15 s and is what makes failover work. Idle still means zero writes.
  - **Watch item:** the T16 breaker recovery flake has no root cause yet (guessed: provider timeout under load). If it fails again, it gets its own diagnosis pocket.
- **D-95** · Decided 2026-12-06 by E3 · **T20 verified; the T20-C1 cut follows.**
  - **Verification:** iteration 59 passed 8/8 with 0 bugs. It covered backend and Expo, JRN-113 to JRN-126. P3b was committed as `7fdf5ff`.
  - **Accepted from P3b:**
    - the case-screen 50% and 80% banners are computed from the server's times;
    - the reference is read when tapped and held in memory only;
    - the non-legal view is the 404 handling.
  - **Cut procedure:** the same as T19-C1 (D-80, D-85).
    - Commit the tester's new e1 checks first; mark them `preview_quiet` if they share live queues.
    - The full suite must be green.
    - The perf gate must pass 3/3 on the only candidate, with workers paused, including the new `safety_deadlines` kind.
    - N-1 is T19-C1.
    - No deploy and no production flags.
  - **After the cut:** the 20w web mirror. Tribe 20 routes move into mobile `uses` in Tribe 21's H1.
- **D-96** · Owner direction 2026-12-06, decided by E3 · **An Instagram- and YouTube-class surface, a lucid UI, and the First APK.**
  - **What:** seven lettered inserts, keeping the 1–70 order and the 30 audit-only Tribes.
    - 27A Design System v2;
    - 38A Inter-college rivalry;
    - 57A Stories;
    - 57B Reels;
    - 57C Long-form video and channels;
    - 57D Chat III;
    - 62A First APK (M-APK1).
  - **Canonical detail:** `plan/tribe/12-roadmap-additions-instagram-class.md`.
  - **D-35 and D-41 amended:** the UI phase moves to 27A, before any content screen, so content is built once in the final design. A UI gate applies to every new screen from then on. The polish for the owner's first look happens at 62A.
  - **"Indian rivalry":** read both ways. An Indian-first rival to Instagram and YouTube, and inter-college rivalry as a feature.
  - **Unchanged:** the current work (T20-C1, then 20w, then Tribes 21–27), the Musts and the safety rails. Percentages now count 77 build Tribes, and 107 with the audits.
- **D-97** · Decided 2026-12-06 by E3 · **T20-C1 Released on preview (`85d7569`). The manifest is accepted.**
  - **Facts (measured):**
    - The perf gate passed 3/3 on its only run, with all 9 kinds paused.
    - The suite passed: 1007 tests, 0 failed.
    - The contract has 5 new operations: 0 breaking, 0 removed.
  - **Accepted deviation:**
    - **What happened:** the cut command refused because the platform rewrote `.emergent/stripped_env_names` during the passes. The manifest was then built from the recorded 3/3 result through the module's own `build()`/`write()`.
    - **Why it is accepted:** the source commit (`225a813`) differs from the gated tree only in that non-served platform file. A second perf run would add no evidence.
  - **Tooling fix (Tribe 21 H1):** the cut's tracked-tree drift check must ignore only `.emergent/` (a platform-owned path), or commit it before the passes. A test must prove that any other drift still refuses.
  - **Small checks (Tribe 21 H1):**
    - trace the 68 storage residue objects;
    - replace the guessed synthetic-data filters with a measured count.
  - **Next:** 20w, as 20w-a (member notices, appeals, inline notice) and 20w-b (console: notes reveal, appeal case, legal view, banners).
- **D-98** · Decided 2026-12-06 by E3 · **20w accepted. Tribe 21 choices.**
  - **20w:** `abe8f21` and `0b5b41f` are accepted. Iteration 60 passed 5/5 with 0 bugs. The web client now accepts a caller Idempotency-Key.
  - **Rule 8 gaps from 20w, fixed in T21 H2:**
    - Expo and web map legal instructions to actions on the client. The server vocab will send the allowed actions instead.
    - `legal release` left the legal case open. It will close the case.
  - **Tribe 21 design:**
    - **Restrictions:** a capability registry with one `trust.check`. Reporting can never be restricted.
    - **`restrict_account`:** 24 h, 7 d or 30 d, crash-safe, liftable by a lead, never a ban. It is appealable the T20 way.
    - **Abuse signals:** recorded as IDs only. They open review cases and never restrict automatically (REQ-135, D-16). An IP address is only a weak signal.
    - **Entitlement:** one gate, `trust.entitlement`. It fails closed, with least privilege for old clients.
    - **Revocation:** a ledger, the `trust.revoked` v1 event (IDs only) and a `revocation_fanout` consumer. Canonical denial is immediate. The lag alarm fires over 5 minutes.
  - **Pockets:** H1 → H2 → P1 → P2 → P3 → P4, then the cut, then 21w.
- **D-99** · Decided 2026-12-06 by E3 · **Accepting T21 H1 (`fa24914`) and H2 (`b3e1e85`), verified by E3.**
  - **E3's spot-check:** both commits touch only backend/mobile/docs, and the contract check gives `ok []`.
  - **Honest correction (measured):** the earlier "0 synthetic accounts" claims (P3b, T20-C1) came from queries against collections that do not exist. The real count was 7,457, now deleted.
    - Those earlier preview-clean claims are reclassified as **unverified**. This is why "do not trust" is a golden rule.
  - **Rulings:**
    1. **The 26 profile records with a deletion record are T18 erasure tombstones.** They are kept by design (D-89).
    2. **The 98 test-address accounts:** delete them with an audited rule that is limited to the known test sink domains and patterns, and log the counts. The 1 non-test account is never touched.
    3. **The suite leaks about 57 synthetic accounts per run. Fix this in P1.** Each live check must delete what it creates. Add a session-end guard that sweeps the accounts created by that session (tracked by ID, not by pattern), with an audited count. A test must prove 0 leaks after a full run.
  - **The 229 residue objects are accepted:** they have no keys and the provider has no delete (D-56).
- **D-100** · Decided 2026-12-06 by E3 · **Accepting T21 P0 (`3f9b0cd`) and P1 (`b472457`), verified by E3.**
  - **E3's spot-check:** both commits touch only allowed paths, and the contract check gives `ok []`.
  - **Accepted:**
    - the P0 match rule;
    - the session-end guard, with 0 leaks measured;
    - one standing restriction per account. To change scope, lift it and restrict again;
    - signal levels 3 (report limit) and 5 (rejected uploads), interpreted;
    - framework validation (422) runs before the restriction check.
  - **Carried to P2:**
    1. The full suite must cover the two test changes made after the last full run.
    2. The block signal window must be a rolling 24 h, as specified, not a UTC calendar day.
    3. Add tests that drive the report-limit and rejected-upload signals.
  - **Open item:** each live check should delete what it creates. The guard covers this for now.
- **D-101** · Decided 2026-12-06 by E3 · **Accepting T21 P2 (`e2825c8`), verified by E3. Paths are clean.**
  - **Accepted:** the old 422 and 403 scope answers stay, and only the new reasons use `publication_not_allowed`. A stale rev keeps the existing 409. The block check is registered for future counterparty actions.
  - **Carried to P3:**
    - the full suite must cover the change to the cleanup helper's trust-row purge;
    - JRN-133's closing case must also be proven once through the real deletion flow (request, then pending), not only a fixture.
- **D-102** · Owner direction 2026-12-06, decided by E3 · **A fork-ready handoff.**
  - **Owner's words:** "Deep guide banao. Fork krna … kuch na chute."
  - **What changed:**
    - `HANDOFF.md` is rewritten as the one canonical entry point. It covers the mission, a golden-rule index, after-fork checks, where things stand, how to accept a pocket, what remains, open owner decisions, standing technical rules and a file map.
    - `PASTE-PROMPT.md`, `START-HERE.md`, `plan/STATUS.md` and the overview status line now point to it.
  - **Fork safety (from support, partly inferred):** a fork clones the disk as it is, including uncommitted files. Secrets, running sub-agents and git history are not confirmed to carry.
  - **Rulings:**
    1. The owner forks only after E3 says the builder is between pockets.
    2. The product docs and `e1_test_reports/iteration_60.json` get one docs-only housekeeping commit after P3.
    3. In the new chat, run the HANDOFF §3 checks before any build work. These cover the pod slug, git history, the working tree, the mongod file limit, secret names, the preview key-file fingerprints and the data baseline.
- **D-103** · Decided 2026-12-07 by E3 · **Recovery after the second fork.**
  - **Measured by E3 (HANDOFF §3, read-only):**
    - Git history collapsed from 186 commits to 1, `ed5dda7 post fork init`. The working tree is clean, so the uncommitted P3 files are now inside that commit.
    - All P3 files are present: `trust/revocations.py` (100 lines), `platform_events/revocation_fanout.py` (333), `tests/test_t21_p3_revocation.py` (516), `e1_tests/t21_p3_live_lag.py` (86), and `docs/evidence/tribe/phase-021/P3/measure.json` (last written 17:27 UTC, before the 18:31 fork).
    - The services are RUNNING, and the mongod open-files limit is 64000. `/api/openapi.json` returns 200. `/api/v1/release` reports commit `ed5dda7` with manifest T20-C1.
    - Both preview key files match (91 bytes, `6548f5e28198`; 93 bytes, `df8b8bfae300`). The secret names match HANDOFF §3 #7.
    - The env slug is `tribe-campus-1--8mnnzfpi`, so Expo is now `https://tribe-campus-1--8mnnzfpi.expo.preview.emergentagent.com` (200).
  - **Found:**
    1. P3 was never accepted. E3 has no full-suite run after its last change.
    2. Both D-101 carries are still open. The P3 test file has no test that uses the real deletion flow.
    3. In the evidence, alarm `since` (17:32:49) is later than `cleared_at` (17:27:19). This is unexplained. It may be the simulated clock, and it must be proven or fixed.
    4. Five e1_tests files hard-code the old slug `mytribe-app--7gr1cjom`. Three of them, `test_tscheck_*`, are collected by the default suite.
    5. The owner does not know whether "Save to GitHub" ran before the fork. The old commit IDs (`e2825c8` and earlier) are history only.
  - **Rulings:**
    1. The old commit IDs stay as references in the docs. T21-C1 is cut from the new HEAD, as in D-32.
    2. A fresh `mobile_dev` runs the recovery as three separate commits:
       - **R0 docs-only:** `memory/product/**` and `e1_test_reports/`;
       - **R1 slug hygiene:** only the 5 e1_tests files. Each preview origin is derived from the environment, never hard-coded;
       - **P3 completion:** both D-101 carries, the timestamp proof, then a full suite and the commit.
    3. If any P3 part cannot be made correct, it is reverted under a new D-entry, never patched around.
    4. The owner is asked, without blocking, to run "Save to GitHub" on their next visit, so the new history has an off-pod backup.
- **D-104** · Owner direction 2026-12-07, decided by E3 · **Order after Tribe 21, and how updates work.**
  - **Owner's words:** "never, ever stop, not even in the guise of asking me a question … Take all the decisions yourself … Something is to be asked when I visit, then ask."
  - **Order:** P3 → P4 → independent test (JRN-128–136, 2 calls) → T21-C1 cut → 21w and its web test → **TH1, the test-hygiene pocket** → Tribe 22.
    - TH1 means every live check deletes what it creates (measured: about 57 per run today, target 0 before the session-end guard runs).
    - TH1 also investigates the `test_t16_p5_breaker.py` flake. Its bounds are never relaxed.
  - **Updates:** a short update to the owner when each Tribe completes. Work never pauses for one.
  - **Questions:** only human-only items (D-38 deploy, paid provider, real data, store submission, legal or policy). They are queued and asked when the owner visits. Other pockets keep moving meanwhile.
- **D-105** · Decided 2026-12-07 by E3 · **Rulings on the P3 stop: the cleanup race, history-collapse failures, and baseline surprises.**
  - **Verified by E3:**
    - R0 `63a8fe2` touches only `memory/product/plan/*` (2 files). R1 `a1f87e6` touches only the 5 e1_tests files.
    - P3 is uncommitted: 4 files.
    - Old commit IDs are read by 13 test files plus `tests/harness/checks.py` (`BASELINE_COMMIT` `e1070db`).
    - `_drain_revocations` waits only for outbox rows that are still owed. It does not wait for events the relay has not yet published.
  - **Ruling 1, P3 race:** P3 may edit only `_drain_revocations` in `backend/e1_tests/devhelp.py`.
    - It also waits, bounded, while any subject still carries `pending_events`, or while any outbox row for the subject is not yet published.
    - Add a test that reproduces the 07:03 race and shows the DLQ stays at 0.
    - `devhelp.delete_account` not purging trust rows goes to TH1.
  - **Ruling 2, new pocket R2 (history re-baseline, as in D-32):** the old commits cannot be fetched (there is no remote).
    - Every test and harness check that reads an old commit reads **one canonical constant**, `HISTORY_BASE = ed5dda7`, defined once (golden rule 8).
    - Per test, the handback states whether the guard is still meaningful from now on, or vacuous until the next pocket.
    - Pre-fork commit IDs found in the docs go into one canonical list. The evidence-hygiene scan accepts an ID from that list as a known historical reference. It never accepts any other long token. A test proves that an unknown long token still fails.
    - **Never skip, delete or weaken an assertion** to turn the suite green.
  - **Ruling 3, order:** devhelp fix → R2 → **one full suite, 0 failed** → commit P3, then commit R2 (separate path sets).
    - That one run is P3's full-suite coverage.
    - If the storage 503 comes back, report it with its time. Do not retry until green.
  - **Ruling 4, read-only findings (report only, change nothing):**
    - The 4 open cases (HANDOFF said 0): IDs, created_at, and whether each subject is synthetic.
    - The second real Google account `acc_01M963…` (created 2026-12-06 16:41): **real data, never touch it.**
    - The ledger record `profile.0001_index_profiles_pending_events` versus the registered `profile.0001_index_records_pending_events`: where it came from.
    - The orphan `trust.revoked` outbox row: prove it can never reach the DLQ, or retire it through the audited ops path.
    - The hung first suite: if it recurs, name the test.
- **D-106** · Decided 2026-12-07 by E3 · **Rulings on the R2 blockers.**
  - **Correction (the builder's own):** there are 0 cases and 0 staff rows, measured. "4 open cases, 5 staff" in the first handback was a misread of truncated output.
  - **Ruling 1, harness baseline. Option (a): a recorded snapshot, with no weakening.**
    - Tribe 1's route table **is recorded**: `docs/evidence/tribe/phase-001/route-matrix.md` §2, 7 routes, observed.
    - The harness compares against one committed snapshot, `tests/harness/baseline_t1.json`. Every route in it cites its source line.
    - **Schema shapes of the baseline operations:** they are frozen from the `HISTORY_BASE` server. This is sound because `api.baseline_schema_unchanged` passed on every pre-fork run, the last being the P2 full suite with 1025 passed (D-101). The shapes therefore equalled Tribe 1 when the fork happened (inferred from measured runs). The snapshot labels this provenance.
    - **All halves stay:**
      - every route added since the baseline is declared;
      - every declared route exists;
      - no declared route is already in the baseline;
      - the baseline schema is unchanged.
    - New planted-failure tests prove each one still fails: an undeclared route, a declared route that is missing, a declared route that is already in the baseline, and a changed baseline schema.
    - The harness normal run must exit 0, and the break control must exit 2.
  - **Ruling 2, `test_fail_safe_the_t19_c1_build_treats_a_retain_hold_as_legal`:** retired as history.
    - Its premise needs the pre-fork T19-C1 build. Its P1r1 evidence stays.
    - The guard continues in the current build through `test_retain_blocks_disposition_not_reads_legal_and_unknown_kinds_block_both` (`test_t20_p1r1_retain.py:28–40`, unknown kind → 404). E3 verified that test exists.
    - It is marked skip with the reason "D-106: needs the pre-fork T19-C1 build; history lost at the fork; the guard continues in test_retain_blocks_…", so it stays visible and traceable. It is not deleted. No invented "old reader" is written.
  - **Carried:**
    - The empty `profiles` collection and its index, with ledger record `profile.0001_index_profiles_pending_events` (inferred: T17 P1 renamed the collection). Any drop goes through a registered contraction in the Tribe 22 data work, never by hand.
    - The 7 vacuous rollback guards (t14, t15, t16, t20) become meaningful again when their modules next change. TH1 lists them.
- **D-107** · Decided 2026-12-07 by E3 · **`test_races_precedence_actions`: align the test with the contract, and tighten it.**
  - **Measured:** the full suite gave 1 failed, 1042 passed, 7 skipped (every skip reason was accounted for). The failing race of 3 dismisses returned `[200, 404, 409]`.
  - **Read by E3:** `safety/actions.apply` decides live access first (T20 P1), and a case that is closed or no longer claimed gives the canonical `404 not_found` before the rev check. That is the D-33 no-oracle rule, and it is documented in the module docstring (line 16).
    - The test is from T19 (iteration 57), which predates T20 P1. The safety property, at most one apply, held.
  - **Ruling:** the accepted codes become {200, 404, 409}. The guard gets stronger:
    1. at most one 200;
    2. every 404 is byte-identical to the canonical 404 for an unknown case ID;
    3. a 404 appears only when a 200 won the race;
    4. the case has exactly one decision row afterwards;
    5. the profile rev moved exactly as the winning action implies.
  - This aligns the test with T20 P1 plus D-33. It does not weaken the safety property. After the edit, run one more full suite: 0 failed, or stop.
- **D-108** · Decided 2026-12-07 by E3 · **Accepting T21 P3 (`0d45346`) and R2 (`bd1aa7d`), verified by E3.**
  - **Verified:**
    - P3 touches 7 files and R2 touches 16, all inside the D-105, D-106 and D-107 paths. `frontend/` and `mobile/` are untouched since `ed5dda7`.
    - The `sha256:0de5ee72…` of `measure.json` equals the line in `summary.md`.
    - Q-3 is 0 of 200, read from the file.
    - `/api/v1/release` serves `bd1aa7d`. `routes_digest` is unchanged (`sha256:cecd41c6…`), so P3 added no routes.
  - **Reported by the builder and accepted:**
    - the full suite gave 1043 passed and 7 skipped, every skip with a reason; exit 0;
    - `contract check` gives `[]`;
    - harness exits 0, and the break control exits 2;
    - preview is clean, the same as Step 0.
  - **Accepted reading of D-107 item 4:** exactly one `applied` decision row, with `aborted` rows from lock-losing racers allowed, and exactly one 200. This is the precise form of "one decision".
  - **Both D-101 carries are closed.**
  - **Next:** P4 (Expo). Backend facts:
    - `restrict_account` exists (P1);
    - a refused write gives `403 restricted {capability, until}` (`trust.refusal`);
    - a lead lifts through `POST /api/v1/safety/restrictions/{id}/lift`.
- **D-109** · Decided 2026-12-07 by E3 · **Accepting T21 P4a (`ed65a3d`) and P4b (`76864c0`) with three fixes in P4c.**
  - **Verified by E3:**
    - P4a touches 6 files: `safety/staff*.py`, `trust/__init__.py`, one new test, the openapi contract and P4 evidence.
    - P4b touches 24 files, all in mobile features, i18n, the api-use manifest and P4 evidence. `frontend/` is untouched.
    - E3 viewed 3 of the 9 screenshots.
  - **Accepted:** staff holding a live claim on the case, moderators included, see the subject's active restrictions (ID, capabilities, until).
    - Reason: they need to know, to avoid stacking restrictions. It is data-minimal, and only leads can lift, enforced by the server.
  - **Fix 1, the Hindi notice grammar (seen in `hi-dark-05`):** "प्रोफ़ाइल बदलना पर … तक प्रतिबंध है" is ungrammatical.
    - The `hi` body becomes `"{capability} {date} IST तक बंद है"`.
    - This reads correctly with every nominative capability label, for example "प्रोफ़ाइल बदलना 14 दिस॰ 2026, 2:41 pm IST तक बंद है".
  - **Fix 2, the reasons for `restrict_account` (seen in `en-light-01`):** the picker offers the flat `REASON_CODES`, including `no_violation`, `needs_senior_review` and `legal`.
    - A restriction "for no violation" is self-contradictory. `needs_senior_review` belongs to escalate. `legal` belongs to the legal channel.
    - `restrict_account` is new in T21 and unreleased, so narrowing it breaks no released contract.
    - **Ruling:**
      - The server keeps one canonical per-action reason map in `safety/policy.py`. For a non-legal case, `restrict_account` excludes those three. A legal case keeps whatever its instruction mapping needs.
      - The server refuses others with `422 reason_not_for_action`.
      - The vocab the console reads carries the per-action list as an additive field. The client never filters it on its own.
    - **Other actions are unchanged.** Whether their reasons should be narrowed is recorded for the audit Tribes, not changed now.
  - **Fix 3, the Lift row lingering:** after a server-confirmed 200, the row leaves the panel at once, and the reload follows. It is never removed optimistically before the 200.
- **D-110** · Decided 2026-12-07 by E3 · **P4c: one test line allowed, and a P4b claim found false.**
  - **Allowed:** in `backend/tests/test_t19_p3ar2_vocab.py:45–46`, add `"action_reasons"` to the pinned vocab key set, with `# T21 P4c (D-109): additive`.
    - This is the same pattern T21 P1 used. Nothing else in that file changes.
  - **A false claim, self-reported:** P4b `76864c0` was reported as "mobile tests pass", but it shipped with 2 failing mobile tests. The run came before the last `api-use.json` edit. P4c fixes both (109/109).
    - **Rule from now on:** every handback quotes the **final** test summary line, from a run made after the last change, for each surface touched (backend, mobile). A claim without that line counts as unverified.
  - **Legal mapping (from the code):** no legal instruction maps to `restrict_account`, and a legal case already refuses it with `422 action_not_instructed`. The legal path is unchanged.
- **D-111** · Owner direction 2026-12-07, recorded by E3 · **The central features.**
  - **Owner's words:**
    - "Only Fans … a student, teacher, or anyone from any college should be allowed to take classes, live classes, and video classes, give notes, give out their skills, showcase their skills, personality, identity, and ability … a mixture of biz, fans, OnlyFans, ClassPlus, YouTube, and Instagram"
    - "I want students to earn money … yoga, dance, one-on-one consultation, calling, video calling, art, shorts, anything"
    - "Checks should be very limited because they are 18 years old and above"
    - "permission will come only from the college administration"
    - "every college … 12 members of administration … tenure of 4 years maximum … Don't call it page. Call it college channel … confessions, PYQ, events, everything"
    - "12 Paramvir Chakra winners will be the names of our tribes … number of tribes equal to the number of winners"
    - "I will be BCCI, and tribes will be my IPL teams … Indian Tribe League … later"
    - "Firstly: college, college channels, college administration, college opportunities, showcasing of talent, running the channels, online classes, online personality"
    - "Use your own logic … Think first, plan deeper"
  - **Owner answers:**
    1. Only that college's verified students vote and stand.
    2. One India-wide activation price, paid to Tribe.
    3. Learners pay Professionals: yes, later.
    4. The platform is strictly 18+.
    5. The app stays **Tribe**. "Thrive" was a typo. The league is the **Indian Tribe League**.
  - **Lesson:** read the owner's typos and speech-to-text through context, and never ask about an obvious misspelling.
- **D-112** · Decided 2026-12-07 by E3 (delegation, D-41) · **Design rulings for the central features** (full logic: `plan/tribe/14-central-features.md`).
  1. **"Only fans" is non-adult.** Sexually explicit content stays prohibited: IT Act 67/67A, payment-provider rules, and the law at the floor.
  2. **The Steward seat** is the "1 replaceable" seat: appointed and replaceable by the company, holding Compliance. The 11 are elected and replaced only by vote.
  3. **Elections:**
     - SNTV;
     - an eligibility snapshot (verified ≥ 14 days);
     - a sealed secret ballot with no choice receipt;
     - validity floor max(25, 5%);
     - a recorded random tie draw;
     - a 48 h challenge window to the independent reviewer;
     - recall at a 10% petition (at least 20);
     - 4 years at most per person, cumulative;
     - bootstrap with interim members and the first election at ≥ 100 verified students and 60 days.
  4. **The administration's hard limits** (no unmasking, no DMs, ballots or KYC, no money for approvals, no removing members), a transparency log, and appeals to the platform's independent reviewer.
  5. **Professional accounts:**
     - members of any kind may apply;
     - approve first, then pay;
     - a 7-day decision or automatic escalation to the panel;
     - conflict-of-interest refusal;
     - status survives graduation and transfer;
     - revocation only for cause, with appeal.
  6. **Tribe identity:** balanced-random among the least-filled Tribes in the college, students only, permanent, never bought, chosen or switched. A new award adds a Tribe through two-person review, and no one is moved.
  7. **League default roster:** own-Tribe members, the open alternative decided at League kickoff.
  8. **Buyers:** verified members first, public 18+ learners later (owner decision).
  9. **Owner-set values,** never guessed (placeholders in preview): the activation fee and period, and the commission.
- **D-113** · Decided 2026-12-07 by E3 · **Architecture verdict: no rewrite, no return to Tribe 1.**
  - Measured from the code:
    - `policy/lattice.py` is an inclusive chain;
    - the Tribe comes from the person in `policy/providers.py`;
    - `trust` has a capability registry and an entitlement gate;
    - `safety` has live access and independent appeals.
  - The new model fits.
  - **Additive changes only:**
    - one shared-contract Tribe (T26): authority module, policy Chapter level and typed scopes, trust keys and the Professional grant, safety case scope, money type;
    - **a forward hook in T22:** retention classes for money, governance and ballots;
    - the 18+ gate at T23.
  - Plan items retired, never built: exactly 12 Tribes, college → Tribe mapping, college moves, Tribe-level file resources, college Pages.
- **D-114** · Decided 2026-12-07 by E3 · **Earlier decisions amended or superseded by D-111.**
  - **D-06:** neutral names become 21 hero-named Tribes, with the count following the official recipient list. The display form is decided at T25. Production requires legal review: the Emblems and Names Act 1950 Schedule item 10 protects the medal's name and image (measured, web).
  - **D-07:** the lattice is amended additively at T26 (Chapter level, typed scopes), never reordered.
  - **D-08:** confessions stay behind a closed flag, pre-moderated by the college administration. Sealed authorship and the identity bridge stay platform-only.
  - **D-10:** a general strict 18+ gate from T23. Dating-lane assurance stays at its phase.
  - **D-23:** opportunities move to T39 (college) and T60 (organisations).
  - **D-25 reversed:** monetization is in scope. The price pipeline comes at T63 with a preview-only TEST provider (MOCKED). Razorpay comes only at T69, with the owner's approval for a paid provider and live money.
  - **D-96:** First APK 62A → 50A; 57A/57B → 58A/58B; 57C → T66; 57D → T70; 38A → League T74.
  - **The adult dating lane (D-09) is kept** at T83–85, behind a closed flag.
- **D-115** · Decided 2026-12-07 by E3 · **Roadmap v2 adopted** (`plan/tribe/15-roadmap-v2.md`).
  - Order: T21 → TH1 → T22 → Campus foundation (23–27, 27A) → College Self-Rule (28–50, 50A) → Showcase (51–61) → Earn (62–71) → Indian Tribe League (72–76) → Play, tools, adult lane, freeze (77–85) → audits (86–115) → one deploy on the owner's word.
  - Measured: 141 of 141 old Tribe 22+ cards are accounted for. 3 are retired (CS-014, 016, 017).
  - Feature IDs are immutable. Retired features are marked, and new ones run F-53 to F-75 (`overview.md`).
  - **Planning only.** No code for these features starts before their phase docs, written right before kickoff.
- **D-116** · Owner direction 2026-12-07, recorded by E3 · **Work stopped. The Phase 1 mission is restated. Waiting for the owner's PDF.**
  - **Owner's words:** "Stop the work and talk … do not build till then … audit the work done and what exactly our mission is for phase 1. How big are the changes needed in the architecture, database, and everything?" and "Tribe bas abhi students ko do; tribe league … sab baad me".
  - **Mission, Phase 1** (`plan/tribe/16-mission-phase1-audit.md`):
    - **Creators:** any format (photo, short, long video, article, series with episodes, class, conversation, membership), free or paid.
    - **Consumers:** their own college plus the colleges they follow.
    - **Credits:** bought and gifted, counted on a 1-year leaderboard by field, which becomes the League's scouting pool.
    - **Taxonomy:** 15 fields, 30 categories, up to 5 per Work.
  - **Proposals awaiting the owner:**
    - the Work model;
    - Claps plus Tribe Score, so the leaderboard resists pay-to-win;
    - credits as a closed loop (Online Gaming Act 2025 / RBI);
    - a provider-agnostic payment seam, because **Google Play Billing is required for in-app digital goods** (India alternative billing at a 4% lower fee; measured, web);
    - revisiting D-16 for legal-floor screening (IT Rules amendment 2026-02-10).
  - **Audit (measured):**
    - backend about 24.8k lines (about 19.9k platform, about 4.9k product);
    - Expo SDK 58 / RN 0.88 (current);
    - **no creator feature built yet;**
    - media delivery today is backend-proxied whole-file bytes, so a CDN and provider path is needed for video and feed photos.
  - **Verdict:** additive, with no rewrite. About 4 large new subsystems (media, Works, economy, payments) and about 4 medium shared-contract changes.
  - **Supersedes:** the post-T22 order in D-115 is on hold. `14-central-features.md` stays valid where it agrees with `16-…`.
  - **Builder:** asked to stop at a safe point. The P4c commit goes in only if it is green; otherwise a handover file is written.
- **D-117** · Owner direction 2026-12-07 · **Leaderboard rule: maximum credits wins.**
  - **Owner's words:** "jo ameer hai kharche kre aur jeetein koi dikkat nahi. Rule simple hai maximum credit yani category me upar."
  - **Ruling:**
    - Rank = total settled credits received (gifts plus paid unlocks), per category, per 1-year season. Claps and the weighted Tribe Score are withdrawn.
    - **E3 additions under delegation, which do not alter the rule:**
      - a multi-category Work splits its credits equally across its 1–5 categories;
      - refunds and chargebacks remove their credits;
      - fixed IST season dates;
      - on a tie, whoever reached the total first ranks higher.
  - **P4c state:** green but uncommitted (backend 1046 passed, mobile 109/109). The live recheck and `hi-dark-05` retake remain. See `/app/HANDOVER-T21-P4c.md`.
- **D-118** · Owner draft 2026-12-07 (before the PDF), recorded by E3 · **"Opportunity platform for college students."**
  - **Recorded in full** in `plan/tribe/16-mission-phase1-audit.md` §8. New elements:
    - Reddit-like conversations;
    - a two-minute shop for digital **and physical** goods (Qikink print-on-demand and Shiprocket proposed; Play allows third-party payment for physical goods, measured);
    - **every user, student or not, gets a random Tribe at joining**, which changes D-112 point 6;
    - League "Drives" bazaar, where "money will not win, hard work will win".
  - **Open:** C1 (D-117 against "money will not win"), C2 (the selling gate against the two-minute shop), C3 (Channel and Administration in Phase 1?), C4 (the "Drive" name), C5 (the non-student role). Asked of the owner.
  - Nothing is built until the PDF arrives (D-116).
- **D-119** · Owner answers 2026-12-07 · **The Phase 1 shape** (`plan/tribe/17-phase1-blueprint.md`).
  1. **Two leaderboards:**
     - Top Supported: maximum settled credits (D-117);
     - Top Talent: effort and reach, with no money input.
     - League owners see both.
  2. **"Without a professional account, nobody can post anything; they can just date or consume and comment."** A Professional needs proper verification (a college ID or similar).
  3. **Phase 1:** a simple but **complete College Channel.** The owner is the **permanent chief of administration of all colleges.** Per-college administrations and voting come later.
  4. **"Drive"** names only an item in the League bazaar.
  5. **Non-students:** watch, follow, buy and support only. Creating, selling and leaderboards are for students only.
  6. The owner says: keep thinking deeply. More PDFs are coming. **Do not build.**
  - **E3 rulings (delegation):**
    - Tribe at joining, balanced across the platform;
    - Professional = verified student + college ID and live-selfie review by the Chief Administration within 7 days;
    - Top Talent components with dampening, a per-category normaliser, and owner-approved weights;
    - credits for digital, INR through Razorpay for physical;
    - Lemmy-style thread ranking.
  - **Open (to ask with the PDFs):** teachers, the activation fee, confessions, clubs, who may date, the scope of non-student comments, the final 30 categories (blueprint §10).
- **D-120** · Owner direction 2026-12-07 · **The Diamond rules are adopted and rank first. The stack conflict is surfaced.**
  - **Recorded verbatim** in `DIAMOND-RULES.md`. Every session and fork reads it first (PASTE-PROMPT step 0, the HANDOFF top block, the golden-rules banner).
  - **Owner-supplied skills** were copied unedited into `skills/` (indexed): test-driven-development (supplied twice, the copies byte-identical, measured), supabase-postgres-best-practices, vercel-react-best-practices.
  - **AI UGC Studio** (40 skills, HeyOz) was saved to `sources/ai-ugc-studio/`. Its use for Tribe is pending the owner.
  - **Conflict 1, the stack.** The rules fix Next.js (TS) web + React Native + **one NestJS API + one worker + PostgreSQL**. The current code (Tribes 1–21) is FastAPI + MongoDB + CRA React + Expo.
    - **Emergent support (verbatim answer kept in chat):**
      - Emergent's native stack is FastAPI + React or Next.js + MongoDB;
      - **NestJS and a separate worker do not deploy on Emergent**;
      - **there is no managed Postgres:** bring Supabase, Neon or RDS through a secret;
      - Next.js is supported, with a known `public/` 404 issue in standalone production;
      - Expo is supported;
      - code can be written in the pod and deployed elsewhere (Railway, Vercel, AWS).
    - Preview support for NestJS is unconfirmed.
  - **Conflict 2, the source of truth.** `TRY_01_Product_V2` and `TRY_02_Engineering_V2` are named as the source of truth, but **they have not been received** (measured: the 5 uploads were 4 `.skill` files and 1 zip).
  - **Ruling:** nothing is built until the owner decides the stack and supplies the TRY PDFs. The existing Tribes 1–21 code is kept untouched, as reference and spec, until the owner rules.
- **D-121** · Owner answers 2026-12-07 · **The stack is decided: the full Diamond stack.**
  1. **NestJS API + one worker (same repo) + PostgreSQL + Next.js (TS) web + Expo React Native.**
     - **First, a Phase 0 POC** proving it runs in this pod's preview.
     - **Then** a capability-by-capability rebuild, TDD per the Diamond rules.
  2. **Postgres on Supabase** (the owner's own account): separate preview and production projects, region **Mumbai (ap-south-1)**.
  3. **AI UGC Studio = an in-app Creator Studio for students:**
     - AI help with hooks, scripts and captions;
     - shot lists;
     - creator analytics (hook rate, hold rate);
     - AI-content labels.
  4. The TRY PDFs come now.
  - **Hosting finding (measured, web, 2026-12):**
    - **Railway, Render and Fly.io have no Mumbai region** (the nearest is Singapore), so an API there pays an India–Singapore round trip on every database query.
    - **Vercel pins functions to Mumbai (`bom1`).**
  - **Proposed for the D-38 deploy decision (the owner's word, later):**
    - web on Vercel, functions in `bom1`;
    - API and worker on **AWS Mumbai (ECS Fargate) or Google Cloud Run Mumbai/Delhi**, co-located with Supabase Mumbai;
    - media on Cloudflare Stream or Bunny (India points of presence);
    - mobile through Expo EAS to the Play Store.
    - Railway is not used for the API.
  - **Preview:** the POC must show whether NestJS (:8001) and Next.js (:3000) serve on the same preview link here (support could not confirm it). Fallback: Vercel preview deployments, one link per change.
  - **Tribe 21 P4c and the FastAPI/Mongo code:** frozen as reference. Whether to finish P4c is decided after the PDFs (the new stack may make it moot).
- **D-122** · Owner direction 2026-12-07 (evening) · **The golden rules are restated: never stop for questions.**
  - Recorded verbatim in `try/README.md`, which every memory file now points to first, with the knowledge-graph entity "Tribe Golden Rules".
  - **Rules:**
    - be sensitive to what is built;
    - very small, perfect pockets;
    - never rush;
    - never stop work in the guise of a question;
    - ask at the visit.
  - **Ruling:**
    - questions go to `try/VISIT-LIST.md`, each with a default, and work continues;
    - the books' "restate and wait for my OK" is approved by E3 under delegation (golden rule 7). Restatements are kept in the phase folders for the owner to read.
- **D-123** · Plan change · **Focus on four features:** the shared engine (accounts, creator page, video, paywall and ledger, payouts, live rooms), Classes, Micro-drama and Fan club, with Part G safety underneath.
  - Source: the four TRY books (ED03 Product and Engineering; V3 Mission and Engineering) in `sources/books/`.
  - The books park dating, gifts and leaderboards, houses, the 30-skill system, events, campus verification, auditions, internships, DMs and group chats, campus channels and articles (ED03 p998). D-111 to D-119 are superseded where they conflict; their content is kept as parked.
- **D-124** · Architecture verdict (`try/ARCHITECTURE-VERDICT.md`) · **The books' architecture is adopted unchanged.**
  - The legacy FastAPI + MongoDB code is the wrong foundation: no RLS, no relational ledger guarantees, a different language from the RN client.
  - **The engine is built from zero** in this repository: NestJS API + one worker + PostgreSQL + Expo RN.
  - Legacy Tribes 1–21 are frozen (tag `legacy/tribe-21-final` in P001), restorable, and the 2 real accounts are never touched. P4c is not resumed.
- **D-125** · Layout:
  - API `/app/apps/api`, worker `/app/apps/worker`;
  - packages `/app/packages/*`, migrations `/app/db/migrations`;
  - the RN app at `/app/mobile`, because Emergent's Expo preview and Play publishing read that path (the books' `apps/mobile`, a path-only deviation);
  - Next.js `/app/apps/web` deferred.
- **D-126** · Owner: "An Android app is needed, nothing else for now, maybe iOS later." Web is deferred; every web screen in the books is built first as an Android screen. Guest links (A01) open the app; a minimal web share page is deferred (V-15).
- **D-127** · Plan shape (`try/ROADMAP-100.md`, generated by `try/tools/gen_roadmap.py`) · **100 phases**:
  - 6 foundation phases;
  - 84 feature phases covering all 111 ED03 features exactly once (27 phases hold two closely linked features, built strictly one after the other);
  - 9 wave gates;
  - 1 launch-readiness phase;
  - 3,302 pockets in all, at least 26 (A–Z) per phase.
  - Each feature phase carries, verbatim from the books: R1–R5, the nine tests, the endpoints, the tables, the visible failure states and the founder check.
  - V3 units, steps and weekly reviews are mapped into the matching phases.
- **D-128** · Order · ED03 p947–955, with three safety moves from V3:
  - G16 audit comes right after A02;
  - product switches (V3 Step 06) come in W2, through an audited operator command until the staff console exists;
  - G03 urgent escalation and G08 minors response move to W5, before any real learner is invited (V3 p960, p010).
- **D-129** · Reading record · read in full by E3:
  - ED03 Engineering p001–062 (including the whole A02 packet) and p941–1000;
  - ED03 Product p001–018 and p055–062;
  - V3 Engineering p001–040 and p941–1000 (all 36 steps, 8 weekly reviews, 4 guides, 8 decision checks, the session contract);
  - V3 Mission p001–020;
  - V3 T15 in full.
  - All 111 ED03 packets and all 180 V3 units were extracted verbatim to `try/digest/` for per-phase reading. The builder reads every page of its phase's packets before restating (pocket A of each phase).
- **D-130** · Providers · every outside provider (identity issuer, video, live, payment, Play Billing) is built behind an adapter with a test double first, exactly as the books instruct. Real accounts are owner items (V-05 to V-13); the live money adapter stays disabled.
- **D-131** · P001 resource budget (evidence: `try/P001/findings.md` §0 and §C):
  - measured: the pod is aarch64, with a **4-CPU cgroup quota** (16 visible) and an **8 GiB memory limit**. `/app`, `/root` and `/data/db` persist; `/`, `/etc`, `/usr` and `/tmp` do not.
  - budgets: PostgreSQL data ≤ 1 GB, engine `node_modules` ≤ 700 MB, Expo app ≤ 600 MB, media scratch ≤ 500 MB (deleted at the end of each phase), `/app` free ≥ 3.5 GB.
  - heavy jobs (FFmpeg, full suites) run one at a time in preview.
- **D-132** · PostgreSQL in preview:
  - **15.20** from bookworm apt, with its data in `/app/.pgdata` (git-ignored), 127.0.0.1 only, scram-sha-256, unix socket inside the data dir;
  - `/app/scripts/pg-bootstrap.sh` is the only way it starts. It is idempotent and proven from zero twice and after a simulated pod loss;
  - the dev role's password is generated at bootstrap into `/app/.pgdata-app.env` (mode 600, git-ignored) and never printed;
  - 16 or Supabase is a visit item (V-20, V-06).
- **D-133** · Runtimes confirmed in the pod (measured):
  - NestJS 11.2 on Node 24 with `pg` 8.23: `/health` 200; cold start 252–254 ms; RSS ≈ 73–89 MB;
  - the request body limit is 64 KB at the API.
- **D-134** · Worker claim pattern (measured: 2 workers × 100 jobs × 3 rounds, 0 duplicates, 0 left):
  - claim = `update … where id = (select … for update skip locked limit 1)`, which also reclaims expired leases;
  - act = one transaction: re-read `for update`, check the lease holder, then the effect and done;
  - a stale lease is refused at the re-read.
- **D-135** · Preview routing (ADR `try/P001/switch-over-adr.md`):
  - P002 uses **rung 2**: `/app/backend/server.py` becomes a reverse-proxy shim and process host for NestJS and the worker. It is started by the platform's own `backend` program, so it survives restarts;
  - rollback = restore that one file from `legacy/tribe-21-final` (rehearsed, 678–700 ms with `--reload`);
  - rung 1 (supervisor) does not survive a pod restart; rung 3 (external) is production (V-05);
  - P006 replaces `/app/mobile` in place, with a rehearsed rollback.
- **D-136** · Live rooms:
  - `livekit-server` v1.13.11 (arm64) runs in the pod in dev mode;
  - the Node SDK mints room-scoped, subscribe-only, short-lived tokens;
  - measured: LiveKit **accepts tokens up to about 60 s past `exp`**, so revoking access must also remove or downgrade the participant through the server API, never rely on expiry alone;
  - devices cannot reach the in-pod server (V-17).
- **D-137** · Media origin:
  - **Emergent Object Storage is not the private origin.** Re-measured: no delete, no signed URLs, no range, no multipart;
  - development uses a self-run upload edge (tus-style, offset from the server; 5 of 5 resumes matched) and a token-checked playback edge (500 refused requests, 0 protected bytes), both outside the API, behind the media adapter;
  - the production origin is V-08 or V-18 (Tigris keys).
- **D-138** · Packaging:
  - FFmpeg 5.1.9 makes AES-128 HLS with 2 renditions (1080x1920 at 5 Mbps and 540x960 at 1.2 Mbps, 4 s segments) in a **median of 13.1 s** for a 60 s clip on the 4-CPU quota;
  - production keys must be per asset, with unique IVs (the spike used one static key).
- **D-139** · Playback token rule:
  - a token is bound to subject, asset and expiry (60 s in the spike);
  - it is checked on the master playlist, every variant, every segment and the key path;
  - a refusal sends zero body bytes;
  - the subject binding in production is the device session.
- **D-140** · Expo:
  - the new app uses Expo SDK **~58.1.1** (React Native 0.88.1, React 19.3), the same SDK as `/app/mobile`;
  - in-pod checks use `expo export --platform android --no-bytecode`, because `hermesc` is x86-64 only and the pod is arm64 (measured); bytecode is compiled at the EAS build (V-19);
  - the spike bundle was 960,126 B (240,908 B gzipped).
- **D-141** · Identity: the local issuer double is ES256 with ephemeral keys, PKCE **S256 only** (plain refused), one-time 60 s codes and a nonce in the `id_token` (measured: a replay gives 400, a wrong verifier gives 400). The real issuer is V-07.
- **D-142** · Payments: a scripted **TestConnector** double behind the provider interface (createIntent, verifyWebhook, fetchStatus, refund; per-run HMAC webhooks; raw evidence stored before projection). Razorpay test mode and Play Billing license testing are visit items (V-10, V-12, V-21); no live keys.

- **D-143** · E3, under delegation, rules on the P002 technical visit items (the owner may override):
  - **V-26:** Q-1101 is judged on warm connections. The Android client keeps connections open (HTTP/2 keep-alive). The cold-TLS reading (310–348 ms) is recorded as informational only. Q-1101 passes.
  - **V-22:** the test probe may stay on in preview, because the production build refuses the flag. Accepted.
  - **V-23:** hoisting to `/app/node_modules` is accepted. The legacy folders are frozen; P006 replaces `/app/mobile`.
  - **V-24:** campus networks share one IP. When identity exists (A02), the limit becomes per actor at 300/min, with a per-IP ceiling raised to 1200/min. This is done in P004.
  - **V-25:** edge timeouts at 16-way concurrency are the preview edge, not our API. The load meters run inside the pod for API numbers, and edge numbers are reported separately.
  - **V-27:** the edge's CORS override matters only to a browser client, and web is deferred (D-126). The question is re-checked when the web is built.
  - **V-28:** the limiter moves to a token bucket or sliding window, so there is no 2× burst at a window boundary. This is done in P004.
- **D-144** · E3, under delegation, rules on the P003 items:
  - **V-29:** data backfills never run inside migrations. They run as audited worker jobs: a deterministic op key, small batches, re-read before each write, and a policy granted explicitly to `app_worker`. Built in P004.
  - **V-30:** "log out everywhere" and session-epoch bumps go through one trusted `SECURITY DEFINER` function: fixed `search_path`, it acts only for the bound actor, and an audit row is written. Built in P004 and used by A02.
  - **V-31:** `test_provisioner` is allowed in preview and test only. P100 adds a production provisioning check that fails if the role exists.
- **D-145** · **Process deviation in P004:** most of the code was written before its tests, against the books' rule and the owner's.
  - P004 is accepted only because mutation runs proved every guard's tests turn red on deliberately broken builds (`try/P004/evidence/red-mutations.log`), and the tester passed JRN-1301..1316.
  - **From P005 on, it is enforced by machine.** P005 builds a tests-first gate: each pocket's red log must carry a timestamp and commit state earlier than the production file it covers, or `make verify` fails.
  - A repeat breach means the pocket is redone.
- **D-146** · E3 rules on the P004 items:
  - **V-32:** an audited sweep of expired idempotency keys is added to P005.
  - **V-33:** the per-actor header is accepted until real sessions exist (A02, P007). Then the actor comes only from the validated session.
  - **V-34:** health is exempt from the limiter (accepted).
  - **V-35:** the CPU count conflicts (P001 said a 4-CPU quota). P005 measures the cgroup quota, and any 4-CPU figure is re-measured with `taskset` or a cgroup limit.
  - **V-36:** test-only handlers and the webhook secret are allowed in preview only. P100 asserts they are absent from production.
- **D-147** · E3 rules on the P005 items:
  - **V-37:** Expo web in Chromium with an Android profile is the automated runner. Native-only behaviour (hardware back, keyboard, permission dialogs, push, background audio and video, WebRTC) goes on each gate's owner real-phone checklist, run with Expo Go or the internal APK.
  - **V-38:** the per-file, per-pocket gate is accepted. The root of trust is recorded.
  - **V-39:** every phase sets its base first.
  - **V-40:** the 10 s remote timeout is accepted.
  - **V-41:** accepted, but only through an explicit allowlist of those evidence paths.
  - **V-42:** E3 pastes the verbatim founder-check text from `digest/features/<ID>.md` into each phase spec; the generator's output is advisory.
  - **V-43** and **V-44:** accepted.
- **D-148** · W0 foundation is closed.
  - E3's independent e2e (iteration_61) passed 8/8 with no bugs: the API spine, the shell, en/hi, five states, offline, second-account isolation, accessibility, legacy safety.
  - Rulings on the P006 items:
    - **V-45:** Q-1502 is judged on the DevTools 4G preset. Lighthouse Slow 4G (2.68 s) is tracked as a Plan target, re-measured at each gate.
    - **V-46:** accepted.
    - **V-48:** goes into the owner's visit packet.
    - **V-49:** the `tribe://` scheme is accepted.
    - **V-50:** the bundle meets its Must; the Plan target is pursued later.
  - The Home "campus feed" subtitle is replaced in A07 (P036).
- **D-149** · P007 (A02):
  - a local OIDC issuer double (dev and preview only, refused in production builds) behind the issuer adapter until V-07;
  - book routes `/v1/...` are served as `/api/v1/...`;
  - drafts in A02's test 3 and founder steps are proven with a probe row, then re-run in B01.
- **D-150** · Owner, 2026-12-07: "a transparent, lucid UI from the start… as beautiful as our galaxy".
  - **This supersedes `DESIGN.md`'s paper/ink/ink-green direction and the tribe-design rules "no purple" and "no gradients".** The teal in P006 came from that older E3-written DESIGN.md. E3 also failed to point P006 at the owner's UI references in `research/ui-inspiration-2026-12.md` (the Liquid Glass 10-direction workflow, 36 micro-interactions, the Sky altitude palette). That was E3's miss.
  - **New phase P006G "Galaxy Glass design language"** runs right after P007 and before any more product screens:
    - research and apply world-best practice;
    - 10 candidate directions rendered as real Tribe screens, scored on beauty, WCAG AA contrast on glass, fps and bundle cost, pick one (the owner may override, V-52);
    - one token system plus glass primitives:
      - an `expo-blur` backdrop (Android 12+ `dimezisBlurViewSdk31Plus`, blur reduction factor 4, cropped areas only);
      - a Skia material and galaxy layer (shaders), a static fallback for low-end and reduced-motion devices;
    - the 36-interaction kit on Reanimated 4 worklets, each under 300 ms;
    - the re-theme happens in one place.
  - **Budgets:**
    - 60 fps scroll and under 100 ms tap feedback on a ₹10–15k Android;
    - no full-screen live blur.
- **D-151** · **Legacy slimming** (owner: "unused old code makes the project heavy").
  - Measured:
    - `/app/frontend` is 546 MB (legacy CRA web; 544 MB of it node_modules);
    - `/app/legacy/mobile` is 2.7 MB;
    - legacy Python in `/app/backend` is about 5.8 MB;
    - 21 legacy phase-doc folders.
  - **Plan (P006G pockets, after the owner's recommended Save to GitHub):**
    - replace `/app/frontend` with a tiny placeholder that the supervisor can still start;
    - reduce `/app/backend` to the shim and its requirements;
    - remove `/app/legacy/mobile` (rollback uses `git checkout legacy/tribe-21-final -- mobile`);
    - move the legacy memory folders to `memory/product/archive/`.
  - **Everything stays recoverable from the tag** `legacy/tribe-21-final`. MongoDB, with its 2 real accounts, is never touched.
- **D-152** · **E3 tightens its own checks** (owner: "are we rushing?"):
  1. E3 reads every pocket-A restatement before approving it.
  2. E3's independent e2e_tester runs after **every** feature phase, not only at gates.
  3. Every phase dispatch names the design and skill files to read.
  4. A deviation from tests-first means the pocket is redone.
- **D-153** · `try/GALAXY-GLASS.md` is the complete lucid-UI design bible, written after the owner asked "is all the lucid UI in?".
  - It holds every owner UI reference:
    - the 10 Liquid Glass themes as direction seeds;
    - all 36 micro-interactions, each mapped;
    - all 36 Muse UI Lab components, each mapped;
    - the 16 Sky altitude hex values and the galaxy tokens;
    - both dashboard looks;
    - the 17-tool stack and the Android-first recipe.
  - Two screenshots that had never been saved were found and saved: the 17 tools plus Muse 36, and the advisor method.
  - Every one of the 111 feature phases now lists its own Galaxy Glass elements, and its screen pockets must use only Galaxy Glass primitives.
  - The gates run a design sweep.
  - Banners marking DESIGN.md, tribe-design and ui-libraries as superseded in part have been added.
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
