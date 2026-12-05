# Tribe 17 — Profiles and privacy I

- **Phase version:** phase-17
- **Overall goal:** Build the **one audience policy module** (DR S01) that every later read uses.
  - It follows the books' audience lattice exactly (D-07).
  - On top of it come: profile fields with their own audience, a public student card, and a safe avatar.
  - This is the first phase that changes the Expo app since Tribe 12.
- **Pocket cards:** `plan/tribe/pockets/tribe-017.md`:
  - CS-019 · Set profile audience
  - CS-020 · Render public student card
  - CS-021 · Set avatar or profile media
- **Owns:**
  - `backend/modules/policy/` (a **shared contract**)
  - `backend/modules/profile/`
  - `mobile/src/features/profile/`
- **Starts from:** T16-C1 (`0c35626`, served at `0265f71`).
- **Decisions:**
  - D-07: the lattice exactly as written.
  - D-57: the image cache is memory-only and dropped on sign-out.
  - D-59: the Tribe 17 choices.
- **The lattice (source digest A5), from narrowest to widest:**
  1. Draft/Private (Owner)
  2. Personal recipients
  3. Campus only
  4. Tribe only
  5. Verified invited campuses
  6. Public. This needs explicit eligibility plus the publisher's assent.

  Other rules:
  - Audience kinds use typed scope references.
  - Derived items may be stricter, never broader.
  - A denial returns zero bytes.
- **Reality today:** campus membership (Tribe 23), Tribes (Tribe 25), contacts (Connections) and block/mute (Tribe 18) do not exist yet.
  - The policy reads them through **provider interfaces**. Today the real providers return "no membership" and "no relationship", so campus and Tribe audiences reach only the owner.
  - The synthetic harness supplies fixture providers for the 13-role actor matrix (`04-pocket-method.md`).

**Pockets, one commit each:**
- **P1** · CS-019 · The policy module plus profile field audiences (backend)
- **P2** · CS-020 · The public student card: backend plus Expo card and edit screens
- **P3** · CS-021 · Avatar: sanitised image, atomic swap, Expo picker and display
- **Then 17w:** a web mirror of the profile screens (`e1_web_frontend_dev`)

## Functional requirements

### P1 · Policy and profile audience (CS-019)
- REQ-85 [always] The system shall decide every profile read through `policy.decide(viewer, object, field)`.
  - The policy uses the lattice and the providers (membership, relationship, eligibility and age) and returns allow or deny with a reason code.
  - No other module may compare audiences itself. A CI gate fails on any direct audience comparison outside `policy`.
- REQ-86 [always] The system shall store a profile with these fields:
  - `display_name`: 1–40 characters, NFC normalised, no control or zero-width characters, no URLs or emails.
  - `headline`: 0–120 characters, with the same text rules.
  - `pronouns`: 0–20 characters.
  - `avatar`: set in P3.

  Each field has its own audience. The default is **Owner** for headline and pronouns, and **Campus** for display_name and avatar. "Public" for a field requires the account's public eligibility and an explicit assent flag on that change.
- REQ-87 [event] When the owner changes a field or its audience, the system shall require the `profile_rev` they last saw.
  - A mismatch gives 409 `profile_conflict`.
  - A success bumps `profile_rev` and the **policy epoch** for that profile.
  - It emits `profile.changed` through the outbox with IDs only.
- REQ-88 [unwanted] If a viewer, cache or projection holds a card from an older policy epoch, then the system shall never use it to grant access. Every read recomputes the decision against the current epoch. The race: an older app holds a cached public card after visibility is narrowed.
- REQ-89 [always] The system shall pass the 13-role actor matrix for each field and audience, using fixture providers. Every enforcement point that exists today is checked: mutation, stored state, direct read, cached delivery, logs, exports and events.

### P2 · Public student card (CS-020)
- REQ-90 [event] When a viewer requests a card (`GET /api/v1/profiles/{handle}/card`), the system shall return only the fields the policy allows. It sends ETag = hash(profile_rev, epoch, viewer class) and `Cache-Control: private, no-cache`.
- REQ-91 [unwanted] If the card is unavailable for any reason (unknown handle, all fields denied, blocked or muted through the relationship provider, closed account), then the system shall return one identical "unavailable" answer with no metadata. The race: a muted user's card requested indirectly, for example from a search result.
- REQ-92 [always] The system shall label cards in English and Hindi on the mobile app.
- REQ-93 [event] When the owner opens Profile → Edit profile in the Expo app, the system shall let them edit the fields and pick each field's audience (Owner, Campus or Public). Campus is labelled "Your campus (after verification)". Public needs an explicit confirm. A conflict gives a clear reload prompt.
- REQ-94 [event] When the owner opens Profile → Preview my card, the system shall show their own card as seen by a public guest and by a same-campus member, rendered from the server answer, not computed in the app.

### P3 · Avatar (CS-021)
- REQ-95 [event] When the owner picks an image in the app, the system shall upload it through the Tribe 16 storage contract (purpose `avatar`).
  - The backend then decodes it and checks the dimension limits (at most 4096 px a side and 25 MP; interpreted).
  - It strips all metadata and re-encodes a sanitised variant, at most 1024 px.
  - It pins the variant as a new asset, which is the only one ever served.
- REQ-96 [event] When the sanitised variant is ready, the system shall swap `profile.avatar` with one compare-and-set on `profile_rev`. The prior avatar stays readable until the swap. It is then revoked, and the P6 retention applies.
- REQ-97 [unwanted] If validation or sanitising fails after the member submits, then the system shall keep the prior avatar, make nothing public and show a clear error.
- REQ-98 [always] The system shall make the avatar's read audience follow the avatar field's audience through the Tribe 16 audience hook. The app holds decrypted images in memory only and drops them on sign-out or account switch (D-57).

### Boundaries
- REQ-99 [always] The system shall change only:
  - `backend/modules/policy/` and `backend/modules/profile/`
  - the storage avatar audience hook and sanitising step
  - the new routes, behind the flag `profile.cards`, which is on in preview and off in production
  - the registry entries, the contract and migrations
  - `mobile/src/features/profile/` and the Profile tab entry points
  - `backend/tests/` and `docs/`
- REQ-100 [always] The system shall leave identity responses, the existing routes, auth flows and the T12 client protocol unchanged.

## Quality requirements
```
Q-1  Tag: Privacy.ActorMatrix
     Scale: false allows across 13 roles × 4 fields × 3 audiences × enforcement points
     Meter: generated matrix
     Must: 0
     Plan: 0
Q-2  Tag: Privacy.StaleEpoch
     Scale: hidden fields served after narrowing, via a stale ETag, cache or projection
     Meter: 200 narrow-then-read races
     Must: 0
     Plan: 0
Q-3  Tag: Privacy.UnavailableOracle
     Scale: byte differences between unavailable answers
     Meter: all unavailable reasons
     Must: 0
     Plan: 0
Q-4  Tag: Privacy.Metadata
     Scale: EXIF, GPS or XMP bytes in a served avatar
     Meter: 50 fixture images with metadata
     Must: 0
     Plan: 0
Q-5  Tag: Correctness.AvatarSwap
     Scale: moments with no readable avatar, or an invalid variant public
     Meter: 100 swaps with injected failures
     Must: 0
     Plan: 0
Q-6  Tag: Speed.Card
     Scale: p95 ms for a card read
     Meter: 200 reads
     Must: 150
     Plan: 50
Q-7  Tag: Speed.PolicyDecide
     Scale: p95 µs per policy.decide
     Meter: 10,000 calls
     Must: 500
     Plan: 100
```
