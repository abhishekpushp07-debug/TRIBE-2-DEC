---
name: free-assets
description: Use when any third-party 3D model, texture, HDRI, sprite, icon pack, animation, sound effect or music file is considered for Tribe or AItools (shipped in the app, used in a game, or used as a test fixture), or when someone says "it's free" about an asset site.
---

# Third-party assets (free game-asset sites)

- **Sources:** `../../research/free-game-assets-2026-12.md`. It holds 20 sites with licences checked on 2026-12-03.
- **Status:** inferred, not yet proven in a build.
- **Ruling:** decision D-30 in `plan/02-decision-register.md`.

## 1. The rule
**"Free to download" never means "free to ship".**
- **Licence is per file, not per site.** Read the licence on the asset's own page on the day you download it. That version governs.
- **Default: Green only** (CC0 or public domain) for anything Tribe or AItools ships, shows or stores.
  - The reason: Tribe runs on the web and in Expo, so every shipped file can be downloaded or extracted. Embedded-only licences cannot be honoured there.
- **Amber** (commercial use, but embedded-only or credit-required) is allowed only when:
  - no Green alternative exists,
  - the use cannot hand the raw file to users, and
  - it has its own decision record.
  - Credit-required assets also need an in-app **Credits** entry.
- **Red, never:** NC, Editorial, ND, SA, GPL, "personal use only", unknown or missing licence, real people's likeness, brand logos or trademarks. Red also covers any asset whose terms ban AI/ML use when the feature is AI-backed (Unity, Mixamo, Sonniss, and Freesound files that opted out).

## 2. Quick tiers by site (re-check the page each time)
- **Green:** Kenney · Poly Haven · ambientCG · cgbookcase · KayKit free packs.
- **Green or Amber, per pack or asset:** Quaternius (CC0 or QAL) · Poly Pizza (CC0 or CC BY) · BlenderKit (CC0 or Royalty-Free).
- **Amber:**
  - Fab/Megascans (Fab Standard License)
  - Amazon Berkeley Objects (CC BY 4.0, credit Amazon.com and the ABO authors)
  - ShareTextures (no automated downloads, no bundling)
  - CraftPix · Pixabay · Sonniss GDC · Unity Asset Store · Mixamo
- **Per asset (Green only if CC0):** itch.io · OpenGameArt · Sketchfab · Freesound.
- **Accounts:** Epic, Unity, Adobe, BlenderKit, Sketchfab and Freesound-originals need an **owner-held account**.
  - Agents never sign in.
  - The owner downloads; the builder records and optimises.

## 3. Provenance manifest (REQUIRED for every file)
- **One canonical file:** `assets/third-party/manifest.json` at the root of the package that uses it (for example `mobile/`, or the AItools fixtures).
- **Record shape:** one record per file, sorted by `id`:
```json
{"id": "kenney-interface-sounds/click_002", "source_url": "https://kenney.nl/assets/interface-sounds",
 "author": "Kenney", "license": "CC0-1.0", "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
 "tier": "green", "retrieved_utc": "2026-12-03T00:00:00Z", "sha256_original": "…", "sha256_shipped": "…",
 "modified": "trimmed 40 ms, -6 dB, OGG 48 kbps", "credit_text": null, "used_in": ["mobile/src/sound/"], "decision": null}
```
- **Field rules:**
  - `license` is an SPDX ID where one exists; otherwise `LicenseRef-<site>-<version>`.
  - Times are UTC.
  - Amber files set `decision` to their decision-record ID, and credit-required files set `credit_text`.
- **A test fails** when a file under `assets/third-party/` has no record, a hash mismatches, or a Red licence appears.
- **Keep the licence text next to the files:** `assets/third-party/LICENSES/<license>.txt`.

## 4. Pipeline (one asset pocket)
1. **Find:** the need comes first (a journey or a fixture row), not the site.
2. **Check:** open the asset page and save the licence name, URL and date.
3. **Download:** manually or through an official API only.
   - Poly Haven: unique `User-Agent`, and credit Poly Haven to users.
   - ambientCG: read-only `api/v3`.
   - ShareTextures: no scripts, no hotlinks.
4. **Hash** the original.
5. **Optimise** within the budget (§5).
6. **Hash** the shipped file and write the manifest record.
7. **Review:** design review for anything visible; the licence test for everything.
- **Never hotlink.** Ship the optimised file in the bundle, or in public Emergent Object Store for permanent, non-personal brand assets (D-27).

## 5. Budgets (Expo / React Native)
- **UI sound:**
  - Format and length: OGG/AAC, at most 400 ms, at most 30 KB each, at most 3 moments product-wide. Candidates: message sent, post published (the "stamp"), game result.
  - Playback: `expo-audio` with `setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' })`.
  - Respect the silent switch; give users a setting to switch sounds off; never play on scroll or tap.
  - Haptics stay the primary feedback (`tribe-design` §6).
- **Texture or grain:**
  - Size: at most 256 px tileable WebP, at most 12 KB, at most 4% opacity, large surfaces only, never behind body text.
  - The contrast check (44 pairs, floor unchanged) must still pass, and it is off in high-contrast mode.
- **3D (only if a phase needs it; none does today):**
  - Rendering: `@react-three/fiber/native` + `expo-gl`; `glb` and `ktx2` in Metro `assetExts`.
  - Compression: meshopt, not Draco; Draco and KTX2 workers often fail on native. Test on a real device.
  - Limits: props at most 5k triangles, textures at most 1024 px, scene download at most 2 MB on mobile.
  - Process: `gltf-transform inspect`, then optimise. It ships as its own lazy-loaded chunk and never enters the main bundle.
- **Fixtures (AItools tests):**
  - Kept outside every app bundle, in the AItools test-fixture store.
  - Green only, even though they are never shipped, so fixture sets can be shared freely.

## 6. Where these fit (E3 ruling, 2026-12-03)
- **Use:**
  - **AItools fixtures:**
    - image families L/M: Poly Haven, ambientCG, cgbookcase, including 8K, 16-bit, alpha, EXR/HDR
    - CAD families Q/R: Kenney and Quaternius CC0 GLB/OBJ/FBX, Poly Haven models
    - zip family: real many-file asset-pack zips
  - **Tribe 60–61 Games:** Kenney Interface Sounds; recoloured CC0 2D pieces only after design review.
- **Candidate:** a CC0 paper or cork grain for the notice-board feel (§5 limits, design review).
- **No:**
  - UI icons (Lucide only).
  - Brand, onboarding and empty-state art (it reads as stock).
  - Photoreal or 3D scenes in the social app.
  - Any asset used to train a model.

## 7. Excuses → reality
| Excuse | Reality |
|---|---|
| "The site says free / CC0" | The ruling licence is on each file's page. Quaternius, ShareTextures and Poly Pizza each have exceptions. |
| "It's only embedded in the app" | Web and Expo bundles are extractable. Embedded-only licences need a decision record, and Green comes first. |
| "It's just a test fixture" | Fixtures get shared and exported. Still Green only, still in the manifest. |
| "Credit later" | Credit-required files without `credit_text` fail the licence test now. |
| "A script can grab the whole pack" | Only official APIs on sites that allow it. ShareTextures bans automation, and the account sites need the owner. |
| "It's a cool icon pack" | Tribe has one icon set (Lucide, `icons.ts`). A second set fails design review. |
