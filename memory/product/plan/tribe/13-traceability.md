# Traceability — every source item has exactly one home

> Generated. Proves nothing from the books was dropped: **240/240 pockets**, **26/26 source phases**, **40/40 supplemental prompts** and **10/10 acceptance journeys** each map to a Tribe phase.

## 1. Pockets (CS) → Tribe phase

| Pocket | Title | Source phase | Class | Tribe phase |
|---|---|---|---|---|
| CS-001 | Create an account | D | Authoritative write | Tribe 8 |
| CS-002 | Rotate a refresh token | D | Authoritative write | Tribe 8 |
| CS-003 | Revoke a device session | D | Authoritative write | Tribe 8 |
| CS-004 | List owned sessions | D | Read and view | Tribe 9 |
| CS-005 | Recover account access | D | Authoritative write | Tribe 9 |
| CS-006 | Disable compromised identity | D | Restriction and lifecycle | Tribe 9 |
| CS-007 | Find the right campus | G | Read and view | Tribe 23 |
| CS-008 | Verify college email | G | Authoritative write | Tribe 23 |
| CS-009 | Review alternate campus proof | G | Authoritative write | Tribe 23 |
| CS-010 | Approve campus membership | G | Authoritative write | Tribe 24 |
| CS-011 | Renew graduating or returning membership | G | Authoritative write | Tribe 24 |
| CS-012 | Correct a wrong college assignment | G | Restriction and lifecycle | Tribe 24 |
| CS-013 | List twelve tribe identities | H | Read and view | Tribe 25 |
| CS-014 | Assign a college to a tribe | H | Authoritative write | Tribe 25 |
| CS-015 | Resolve user tribe membership | H | Read and view | Tribe 25 |
| CS-016 | Approve a tribe exception | H | Authoritative write | Tribe 26 |
| CS-017 | Move a college between tribes | H | Authoritative write | Tribe 26 |
| CS-018 | Read a tribe roster safely | H | Read and view | Tribe 26 |
| CS-019 | Set profile audience | F | Authoritative write | Tribe 17 |
| CS-020 | Render public student card | F | Read and view | Tribe 17 |
| CS-021 | Set avatar or profile media | F | Authoritative write | Tribe 17 |
| CS-022 | Block a user across the system | F | Authoritative write | Tribe 18 |
| CS-023 | Mute a person or topic | F | Authoritative write | Tribe 18 |
| CS-024 | Close and erase an account | F | Restriction and lifecycle | Tribe 18 |
| CS-025 | Create a college page | K | Authoritative write | Tribe 35 |
| CS-026 | Invite a page administrator | K | Authoritative write | Tribe 35 |
| CS-027 | Transfer page ownership | K | Authoritative write | Tribe 35 |
| CS-028 | Publish as page | K | Authoritative write | Tribe 36 |
| CS-029 | View public club page | K | Read and view | Tribe 36 |
| CS-030 | Investigate page impersonation | K | Restriction and lifecycle | Tribe 36 |
| CS-031 | Follow a public profile | N | Authoritative write | Tribe 47 |
| CS-032 | Request access to private profile | N | Authoritative write | Tribe 47 |
| CS-033 | Accept or decline follow requests | N | Authoritative write | Tribe 47 |
| CS-034 | Unfollow a relationship | N | Authoritative write | Tribe 48 |
| CS-035 | Read follower or following list | N | Read and view | Tribe 48 |
| CS-036 | Rebuild relationship counts | N | Asynchronous worker | Tribe 48 |
| CS-037 | Save draft posts | I | Authoritative write | Tribe 28 |
| CS-038 | Publish a mixed post | I | Authoritative write | Tribe 28 |
| CS-039 | Edit post caption and audience | I | Authoritative write | Tribe 28 |
| CS-040 | Load a post permalink | I | Read and view | Tribe 29 |
| CS-041 | Archive or delete a post | I | Authoritative write | Tribe 29 |
| CS-042 | Reprocess post attachments | I | Asynchronous worker | Tribe 55 |
| CS-043 | Add top-level comments | K | Authoritative write | Tribe 33 |
| CS-044 | Reply to a comment | K | Authoritative write | Tribe 33 |
| CS-045 | Load a thread by order | K | Read and view | Tribe 33 |
| CS-046 | Cast or change a vote | K | Authoritative write | Tribe 34 |
| CS-047 | Remove and restore a comment | K | Authoritative write | Tribe 34 |
| CS-048 | Reconcile reaction aggregates | K | Asynchronous worker | Tribe 34 |
| CS-049 | Load an original home feed | J | Read and view | Tribe 30 |
| CS-050 | Paginate an existing feed | J | Read and view | Tribe 30 |
| CS-051 | Generate low-degree fanout | J | Asynchronous worker | Tribe 30 |
| CS-052 | Merge high-degree sources | J | Read and view | Tribe 31 |
| CS-053 | Record a feed preference | J | Authoritative write | Tribe 31 |
| CS-054 | Promote a ranking candidate | J | Asynchronous worker | Tribe 31 |
| CS-055 | Query a college or tribe | U | Read and view | Tribe 41 |
| CS-056 | Search posts and pages | U | Read and view | Tribe 41 |
| CS-057 | Serve an autocomplete menu | U | Read and view | Tribe 41 |
| CS-058 | Reindex content online | U | Asynchronous worker | Tribe 42 |
| CS-059 | Save a private discovery query | U | Authoritative write | Tribe 42 |
| CS-060 | Suppress stale search data | U | Restriction and lifecycle | Tribe 42 |
| CS-061 | Reserve private photo ingestion | P | Authoritative write | Tribe 54 |
| CS-062 | Check and normalize an image | P | Asynchronous worker | Tribe 54 |
| CS-063 | Build and distribute picture variants | P | Asynchronous worker | Tribe 54 |
| CS-064 | Resolve image delivery | P | Read and view | Tribe 55 |
| CS-065 | Replace a photo without breaking existing posts | P | Authoritative write | Tribe 55 |
| CS-066 | Remove a photo and derivatives | P | Restriction and lifecycle | Tribe 55 |
| CS-067 | Register video upload | Q | Authoritative write | Tribe 56 |
| CS-068 | Transcode adaptive renditions | Q | Asynchronous worker | Tribe 56 |
| CS-069 | Authorize player startup | Q | Read and view | Tribe 56 |
| CS-070 | Switch quality and resume playback | Q | Read and view | Tribe 57 |
| CS-071 | Create captions and accessibility tracks | Q | Asynchronous worker | Tribe 57 |
| CS-072 | Unpublish video and rights claims | Q | Restriction and lifecycle | Tribe 57 |
| CS-073 | Schedule an authorized live event | R | Authoritative write | Tribe 58 |
| CS-074 | Start host stage securely | R | Authoritative write | Tribe 58 |
| CS-075 | Join large audience playback | R | Read and view | Tribe 58 |
| CS-076 | Moderate a live chat room | R | Authoritative write | Tribe 59 |
| CS-077 | End or emergency stop live output | R | Authoritative write | Tribe 59 |
| CS-078 | Publish a replay after moderation | R | Asynchronous worker | Tribe 59 |
| CS-079 | Create a turn-based match | S | Authoritative write | Tribe 60 |
| CS-080 | Accept or decline game invitation | S | Authoritative write | Tribe 60 |
| CS-081 | Commit an authoritative move | S | Authoritative write | Tribe 60 |
| CS-082 | Resume an interrupted game | S | Read and view | Tribe 61 |
| CS-083 | Settle leaderboards independently | S | Asynchronous worker | Tribe 61 |
| CS-084 | Stop a compromised or harmful game mode | S | Restriction and lifecycle | Tribe 61 |
| CS-085 | Connect personal Google Drive | T | Authoritative write | Tribe 63 |
| CS-086 | Pick a specific Drive file | T | Read and view | Tribe 63 |
| CS-087 | Import a selected file privately | T | Authoritative write | Tribe 63 |
| CS-088 | Open an original-permission link | T | Read and view | Tribe 64 |
| CS-089 | Disconnect Drive consent | T | Authoritative write | Tribe 64 |
| CS-090 | Resolve provider removal or user erasure | T | Restriction and lifecycle | Tribe 64 |
| CS-091 | Submit a moderated resource | L | Authoritative write | Tribe 39 |
| CS-092 | Scan and classify a resource | L | Asynchronous worker | Tribe 39 |
| CS-093 | Assign tribe community review | L | Authoritative write | Tribe 39 |
| CS-094 | Approve or reject one exact revision | L | Authoritative write | Tribe 40 |
| CS-095 | Publish the approved download | L | Read and view | Tribe 40 |
| CS-096 | Withdraw and appeal a decision | L | Restriction and lifecycle | Tribe 40 |
| CS-097 | Save a private confession draft | M | Authoritative write | Tribe 51 |
| CS-098 | Submit text for moderated confession | M | Authoritative write | Tribe 51 |
| CS-099 | Read a segmented confession zone | M | Read and view | Tribe 51 |
| CS-100 | Reply without unmasking identities | M | Authoritative write | Tribe 52 |
| CS-101 | Handle an urgent confession report | M | Authoritative write | Tribe 52 |
| CS-102 | Seal or release exceptional author evidence | M | Restriction and lifecycle | Tribe 52 |
| CS-103 | Enable a private adult dating profile | O | Authoritative write | Tribe 68 |
| CS-104 | Discover eligible dating candidates | O | Read and view | Tribe 68 |
| CS-105 | Express interest without sending text | O | Authoritative write | Tribe 68 |
| CS-106 | Allow the woman to send the first message | O | Authoritative write | Tribe 69 |
| CS-107 | Decline, expire or unmatch | O | Authoritative write | Tribe 69 |
| CS-108 | Remove dating data and escalate abuse | O | Restriction and lifecycle | Tribe 69 |
| CS-109 | Create a chat with explicit eligibility | N | Authoritative write | Tribe 49 |
| CS-110 | Send a message once | N | Authoritative write | Tribe 49 |
| CS-111 | Fetch authorized conversation history | N | Read and view | Tribe 49 |
| CS-112 | Update unread and delivery markers | N | Authoritative write | Tribe 50 |
| CS-113 | Reconnect subscriptions at scale | N | Asynchronous worker | Tribe 50 |
| CS-114 | Moderate or report a message | N | Restriction and lifecycle | Tribe 50 |
| CS-115 | Set notification preferences | U | Authoritative write | Tribe 43 |
| CS-116 | Materialize an inbox event | U | Asynchronous worker | Tribe 43 |
| CS-117 | Read inbox and mark events | U | Read and view | Tribe 43 |
| CS-118 | Deliver privacy-preserving push | U | Asynchronous worker | Tribe 44 |
| CS-119 | Rotate and remove push tokens | U | Authoritative write | Tribe 44 |
| CS-120 | Pause campaigns during an incident | U | Restriction and lifecycle | Tribe 44 |
| CS-121 | Register a campus club | K | Authoritative write | Tribe 37 |
| CS-122 | Schedule a campus event | K | Authoritative write | Tribe 37 |
| CS-123 | RSVP under a capacity limit | K | Authoritative write | Tribe 37 |
| CS-124 | Cancel or promote waitlist spot | K | Authoritative write | Tribe 38 |
| CS-125 | Read discoverable campus events | K | Read and view | Tribe 38 |
| CS-126 | Finish campus event and attendance report | K | Asynchronous worker | Tribe 38 |
| CS-127 | Submit a campus opportunity | B | Authoritative write | Tribe 65 |
| CS-128 | Approve verified listing | B | Authoritative write | Tribe 65 |
| CS-129 | Filter active opportunity listings | B | Read and view | Tribe 65 |
| CS-130 | Express private interest in an opportunity | B | Authoritative write | Tribe 65 |
| CS-131 | Close expired or misleading listings | B | Restriction and lifecycle | Tribe 65 |
| CS-132 | Export aggregate opportunity outcomes | B | Read and view | Tribe 65 |
| CS-133 | Accept a safety report | F | Authoritative write | Tribe 19 |
| CS-134 | Triage reports by severity and SLA | F | Asynchronous worker | Tribe 19 |
| CS-135 | Apply moderation action | F | Authoritative write | Tribe 19 |
| CS-136 | Read reviewer case evidence | F | Read and view | Tribe 20 |
| CS-137 | Appeal a moderation decision | F | Authoritative write | Tribe 20 |
| CS-138 | Handle approved emergency or legal action | F | Restriction and lifecycle | Tribe 20 |
| CS-139 | Set temporary connection restrictions | F | Authoritative write | Tribe 21 |
| CS-140 | Assess new publication entitlement | F | Read and view | Tribe 21 |
| CS-141 | Propagate privacy revocation eventually | F | Asynchronous worker | Tribe 21 |
| CS-142 | Manage user data download request | F | Authoritative write | Tribe 22 |
| CS-143 | Run a scoped data erasure | F | Restriction and lifecycle | Tribe 22 |
| CS-144 | Read public privacy history for a user | F | Read and view | Tribe 22 |
| CS-145 | Render five bottom navigation targets | B | Read and view | Tribe 4 |
| CS-146 | Load low-data feed shell | V | Read and view | Tribe 66 |
| CS-147 | Preserve drafted work on backgrounding | V | Authoritative write | Tribe 66 |
| CS-148 | Support screen reader and low contrast settings | V | Read and view | Tribe 66 |
| CS-149 | Collect safe mobile performance signals | V | Asynchronous worker | Tribe 66 |
| CS-150 | Recover from a broken app build | V | Restriction and lifecycle | Tribe 66 |
| CS-151 | Introduce a compatible column or table | E | Authoritative write | Tribe 10 |
| CS-152 | Backfill data safely in batches | E | Asynchronous worker | Tribe 10 |
| CS-153 | Build a large online index | E | Asynchronous worker | Tribe 10 |
| CS-154 | Verify a mixed-version persistence contract | E | Read and view | Tribe 10 |
| CS-155 | Rehearse sharding a hot data pocket | E | Asynchronous worker | Tribe 93 |
| CS-156 | Retire old schema safely | E | Restriction and lifecycle | Tribe 10 |
| CS-157 | Create idempotent mutation protocol | E | Authoritative write | Tribe 11 |
| CS-158 | Load consistent paginated collections | E | Read and view | Tribe 11 |
| CS-159 | Apply gateway caller budgets | E | Read and view | Tribe 11 |
| CS-160 | Enroll a versioned client build | E | Authoritative write | Tribe 12 |
| CS-161 | Confirm API schema contract parity | E | Asynchronous worker | Tribe 12 |
| CS-162 | Fence a degraded endpoint | E | Restriction and lifecycle | Tribe 12 |
| CS-163 | Write state and an outbox event atomically | E | Authoritative write | Tribe 13 |
| CS-164 | Deliver idempotently to a consumer | U | Asynchronous worker | Tribe 13 |
| CS-165 | Lease and fence a background task | U | Asynchronous worker | Tribe 13 |
| CS-166 | Replay a limited event window | U | Asynchronous worker | Tribe 14 |
| CS-167 | Handle poison messages | U | Asynchronous worker | Tribe 14 |
| CS-168 | Pause a background capability safely | U | Restriction and lifecycle | Tribe 14 |
| CS-169 | Cache a safe public read | W | Read and view | Tribe 32 |
| CS-170 | Use a restricted derived cache | W | Read and view | Tribe 32 |
| CS-171 | Mitigate a stampede on hot reads | W | Asynchronous worker | Tribe 32 |
| CS-172 | Define dependency latency tracing | W | Asynchronous worker | Tribe 32 |
| CS-173 | Read service health by cell and campus tier | W | Read and view | Tribe 32 |
| CS-174 | Disable an experiment or cache family | W | Restriction and lifecycle | Tribe 32 |
| CS-175 | Issue narrow object upload authority | P | Authoritative write | Tribe 16 |
| CS-176 | Grant protected object access | P | Read and view | Tribe 16 |
| CS-177 | Reconcile incomplete object uploads | P | Asynchronous worker | Tribe 16 |
| CS-178 | Check cost and origin footguns | P | Asynchronous worker | Tribe 16 |
| CS-179 | Test loss of a storage or CDN dependency | P | Asynchronous worker | Tribe 16 |
| CS-180 | Enforce lifecycle and deletion hold | P | Restriction and lifecycle | Tribe 16 |
| CS-181 | Define a 1 million DAU workload | W | Read and view | Tribe 92 |
| CS-182 | Define a 10 million DAU workload | W | Read and view | Tribe 92 |
| CS-183 | Run 1M concurrent session qualification | W | Asynchronous worker | Tribe 92 |
| CS-184 | Run 10M concurrent design qualification | W | Asynchronous worker | Tribe 92 |
| CS-185 | Measure capacity and saturation curves | W | Asynchronous worker | Tribe 92 |
| CS-186 | Publish a scoped capacity statement | W | Restriction and lifecycle | Tribe 92 |
| CS-187 | Create protected metadata backups | X | Asynchronous worker | Tribe 91 |
| CS-188 | Restore PostgreSQL into isolation | X | Asynchronous worker | Tribe 91 |
| CS-189 | Recover an object manifest | X | Asynchronous worker | Tribe 91 |
| CS-190 | Fail over a region safely | X | Asynchronous worker | Tribe 91 |
| CS-191 | Report actual recovery objectives | X | Read and view | Tribe 91 |
| CS-192 | Stop a faulty restore or drill | X | Restriction and lifecycle | Tribe 91 |
| CS-193 | Resolve stable home-cell routes | W | Read and view | Tribe 93 |
| CS-194 | Assign new campuses to cells | W | Authoritative write | Tribe 93 |
| CS-195 | Replicate permitted cross-cell summaries | W | Asynchronous worker | Tribe 93 |
| CS-196 | Move one hot campus or entity partition | W | Asynchronous worker | Tribe 93 |
| CS-197 | Limit dependency fanout between cells | W | Read and view | Tribe 93 |
| CS-198 | Contain a failing cell | W | Restriction and lifecycle | Tribe 93 |
| CS-199 | Freeze a small change pocket | X | Authoritative write | Tribe 6 |
| CS-200 | Build an immutable candidate package | X | Asynchronous worker | Tribe 6 |
| CS-201 | Pass old-new version integration | X | Asynchronous worker | Tribe 6 |
| CS-202 | Open a controlled canary | X | Authoritative write | Tribe 6 |
| CS-203 | Disable one pocket and roll back | X | Restriction and lifecycle | Tribe 6 |
| CS-204 | Close rollout with serving evidence | X | Asynchronous worker | Tribe 6 |
| CS-205 | Observe user journey SLOs | Y | Read and view | Tribe 97 |
| CS-206 | Detect and respond to cascading overload | Y | Asynchronous worker | Tribe 97 |
| CS-207 | Record replica, queue and storage lag | Y | Authoritative write | Tribe 97 |
| CS-208 | Monitor and staff review queues | Y | Asynchronous worker | Tribe 97 |
| CS-209 | Communicate and recover an incident | Y | Restriction and lifecycle | Tribe 97 |
| CS-210 | Conduct a learning review after incident | Y | Asynchronous worker | Tribe 97 |
| CS-211 | Register a campus-cluster experiment | W | Authoritative write | Tribe 45 |
| CS-212 | Log minimal randomized exposure | W | Asynchronous worker | Tribe 45 |
| CS-213 | Measure college activation and retention | W | Read and view | Tribe 45 |
| CS-214 | Audit ranking and moderation disparities | W | Read and view | Tribe 45 |
| CS-215 | Enforce optional analytics consent and deletion | W | Asynchronous worker | Tribe 45 |
| CS-216 | Stop a poorly performing treatment | W | Restriction and lifecycle | Tribe 45 |
| CS-217 | Register an event schema | E | Authoritative write | Tribe 15 |
| CS-218 | Validate a report export | E | Read and view | Tribe 15 |
| CS-219 | Redrive an out-of-date consumer schema | E | Asynchronous worker | Tribe 15 |
| CS-220 | Inspect producer and reader dependencies | E | Read and view | Tribe 15 |
| CS-221 | Test stale consumer invalidation | E | Asynchronous worker | Tribe 15 |
| CS-222 | Deprecate a contract version | E | Restriction and lifecycle | Tribe 15 |
| CS-223 | Compute per-1000-feed opens | W | Read and view | Tribe 94 |
| CS-224 | Compute per-1000-watched-minutes | W | Read and view | Tribe 94 |
| CS-225 | Calculate human review capacity | W | Read and view | Tribe 94 |
| CS-226 | Check rate and quota budgets | W | Asynchronous worker | Tribe 94 |
| CS-227 | Stress reserve and N-minus-one economics | W | Asynchronous worker | Tribe 94 |
| CS-228 | Pause spend growth safely | W | Restriction and lifecycle | Tribe 94 |
| CS-229 | Register a provider with narrow responsibilities | C | Authoritative write | Tribe 7 |
| CS-230 | Consume a verified provider webhook | C | Asynchronous worker | Tribe 7 |
| CS-231 | Rotate provider credentials | C | Authoritative write | Tribe 7 |
| CS-232 | Open an optional AItools link | C | Read and view | Tribe 7 |
| CS-233 | Exercise provider timeout and fallback | C | Asynchronous worker | Tribe 7 |
| CS-234 | Exit or disable a vendor integration | C | Restriction and lifecycle | Tribe 7 |
| CS-235 | Record proposed vs proven decisions | Z | Read and view | Tribe 100 |
| CS-236 | Approve a technically risky migration | Z | Authoritative write | Tribe 100 |
| CS-237 | Deliver verified cross-pocket integration | Z | Asynchronous worker | Tribe 100 |
| CS-238 | Read a clean owner operations packet | Z | Read and view | Tribe 100 |
| CS-239 | Reconcile open risk and backlog | Z | Asynchronous worker | Tribe 100 |
| CS-240 | Exercise the owner handoff drill | Z | Restriction and lifecycle | Tribe 100 |

## 2. Source phase letter → Tribe phases

| Letter | Book phase name | Tribe phases (pockets) |
|---|---|---|
| A | Current-state inventory and product constraints | phase-level work: Tribe 1, Tribe 2, Tribe 27, Tribe 89 |
| B | Original product interaction and release registry | Tribe 4, Tribe 65 · phase-level work: Tribe 5, Tribe 88 |
| C | Runtime, provider and deployment proof | Tribe 7 · phase-level work: Tribe 3, Tribe 67, Tribe 86 |
| D | Identity, sessions, membership and actor context | Tribe 8, Tribe 9 · phase-level work: Tribe 72 |
| E | Database invariants and event discipline | Tribe 10, Tribe 11, Tribe 12, Tribe 13, Tribe 15, Tribe 93 · phase-level work: Tribe 89, Tribe 90 |
| F | Privacy, audience and moderation foundation | Tribe 17, Tribe 18, Tribe 19, Tribe 20, Tribe 21, Tribe 22 · phase-level work: Tribe 46, Tribe 74, Tribe 75, Tribe 76, Tribe 87, Tribe 95 |
| G | College registry and verified campuses | Tribe 23, Tribe 24 · phase-level work: Tribe 73 |
| H | Twelve global tribes and assignment | Tribe 25, Tribe 26 · phase-level work: Tribe 27, Tribe 74 |
| I | Post model, Create and author controls | Tribe 28, Tribe 29, Tribe 55 · phase-level work: Tribe 46, Tribe 77 |
| J | Home discovery, feed policy and pagination | Tribe 30, Tribe 31 · phase-level work: Tribe 77 |
| K | Discussion, reactions and page features | Tribe 33, Tribe 34, Tribe 35, Tribe 36, Tribe 37, Tribe 38 · phase-level work: Tribe 78 |
| L | Approved public tribe files | Tribe 39, Tribe 40 · phase-level work: Tribe 46, Tribe 79 |
| M | Segmented campus confessions | Tribe 51, Tribe 52 · phase-level work: Tribe 53, Tribe 82 |
| N | Normal connections and communication | Tribe 47, Tribe 48, Tribe 49, Tribe 50 · phase-level work: Tribe 53, Tribe 81 |
| O | Adult dating eligibility and restricted transition | Tribe 68, Tribe 69 · phase-level work: Tribe 70, Tribe 83 |
| P | Photo ingestion, transformation and delivery | Tribe 16, Tribe 54, Tribe 55 · phase-level work: Tribe 62, Tribe 79, Tribe 84 |
| Q | On-demand video | Tribe 56, Tribe 57 · phase-level work: Tribe 84 |
| R | Live events and media safety | Tribe 58, Tribe 59 · phase-level work: Tribe 85 |
| S | Scoped games and event rounds | Tribe 60, Tribe 61 · phase-level work: Tribe 62, Tribe 85 |
| T | Personal Google Drive selection and revocation | Tribe 63, Tribe 64 · phase-level work: Tribe 67, Tribe 86 |
| U | Search, notifications and async projections | Tribe 13, Tribe 14, Tribe 41, Tribe 42, Tribe 43, Tribe 44 · phase-level work: Tribe 46, Tribe 80 |
| V | Client resilience, accessibility and feature isolation | Tribe 66 · phase-level work: Tribe 67, Tribe 71, Tribe 88 |
| W | Scale rehearsal, bottleneck attribution and cost | Tribe 32, Tribe 45, Tribe 92, Tribe 93, Tribe 94 · phase-level work: Tribe 87, Tribe 89 |
| X | Migrations, recovery and shipping preview | Tribe 6, Tribe 91 · phase-level work: Tribe 71, Tribe 90, Tribe 96, Tribe 98 |
| Y | Controlled launch and operations | Tribe 97 · phase-level work: Tribe 95, Tribe 96, Tribe 98, Tribe 99 |
| Z | Handoff, succession and next capacity tier | Tribe 100 · phase-level work: Tribe 70, Tribe 98 |

> Ranges such as A-H or I-L on wave-exit phases mean "checks every phase in that range"; they are listed in the roadmap, not here.

## 3a. Acceptance journeys (AR p.24–25) → Tribe phase

| # | Journey | Proved at | Audited at |
|---|---|---|---|
| 1 | New fresher with alternate address (similar-name trap) | Tribe 27 | Tribe 73 |
| 2 | Trip after a moved event | Tribe 46 | Tribe 78 |
| 3 | Inter-college collaboration | Tribe 46 | Tribe 74 |
| 4 | Noisy first-class question (Hinglish/Hindi) | Tribe 46 | Tribe 77 |
| 5 | Private club information (pending file approval) | Tribe 46 | Tribe 79 |
| 6 | Dated club succession | Tribe 46 | Tribe 78 |
| 7 | Dating eligibility and consent | Tribe 70 | Tribe 83 |
| 8 | Reporter follow-up (campus confession) | Tribe 53 | Tribe 82 |
| 9 | Slow-network copy and recovery | Tribe 66 | Tribe 88 |
| 10 | Canceled Live with no replay | Tribe 62 | Tribe 85 |

## 3. Supplemental prompts (EP-PROMPTS, PB p.517–530) → Tribe phase

| Prompt | Tribe phase |
|---|---|
| EP-PROMPTS-01 | Tribe 1 |
| EP-PROMPTS-02 | Tribe 4 |
| EP-PROMPTS-03 | Tribe 3 |
| EP-PROMPTS-04 | Tribe 9 |
| EP-PROMPTS-05 | Tribe 23 |
| EP-PROMPTS-06 | Tribe 25 |
| EP-PROMPTS-07 | Tribe 25 |
| EP-PROMPTS-08 | Tribe 26 |
| EP-PROMPTS-09 | Tribe 28 |
| EP-PROMPTS-10 | Tribe 28 |
| EP-PROMPTS-11 | Tribe 30 |
| EP-PROMPTS-12 | Tribe 30 |
| EP-PROMPTS-13 | Tribe 33 |
| EP-PROMPTS-14 | Tribe 34 |
| EP-PROMPTS-15 | Tribe 35 |
| EP-PROMPTS-16 | Tribe 39 |
| EP-PROMPTS-17 | Tribe 40 |
| EP-PROMPTS-18 | Tribe 40 |
| EP-PROMPTS-19 | Tribe 51 |
| EP-PROMPTS-20 | Tribe 52 |
| EP-PROMPTS-21 | Tribe 47 |
| EP-PROMPTS-22 | Tribe 49 |
| EP-PROMPTS-23 | Tribe 68 |
| EP-PROMPTS-24 | Tribe 68 |
| EP-PROMPTS-25 | Tribe 69 |
| EP-PROMPTS-26 | Tribe 18 |
| EP-PROMPTS-27 | Tribe 54 |
| EP-PROMPTS-28 | Tribe 56 |
| EP-PROMPTS-29 | Tribe 57 |
| EP-PROMPTS-30 | Tribe 58 |
| EP-PROMPTS-31 | Tribe 59 |
| EP-PROMPTS-32 | Tribe 61 |
| EP-PROMPTS-33 | Tribe 63 |
| EP-PROMPTS-34 | Tribe 64 |
| EP-PROMPTS-35 | Tribe 41 |
| EP-PROMPTS-36 | Tribe 43 |
| EP-PROMPTS-37 | Tribe 22 |
| EP-PROMPTS-38 | Tribe 92 |
| EP-PROMPTS-39 | Tribe 90 |
| EP-PROMPTS-40 | Tribe 67 |
