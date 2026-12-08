# P006 Requirement: Android app shell (account partitions, five screen states, Hindi and English, accessibility) and the Expo preview switch

- **Phase version:** try-P006
- **Overall goal:** replace the legacy Expo app at `/app/mobile` with a fresh Expo React Native **Android-first** app shell. The shell has privacy built in:
  - cache, drafts, the upload queue, notifications and deep links are partitioned by account and session generation;
  - the five-state screen kit;
  - Hindi and English;
  - accessibility;
  - a typed API client;
  - offline handling.
- Then the Expo preview serves it, and the legacy app remains restorable with one command (rehearsed).
- **Sources:**
  - ED03 Engineering p032–035 (the React and React Native skill, client rules);
  - V3 Engineering p011 (client sessions, the generation model), S18 (navigation, p151–155) and S22 (languages and accessibility, p171–175);
  - `../../skills/vercel-react-best-practices/` (client performance rules that apply to RN).
- **Context:** pockets `../phases/P006.md`; ADR `../P001/switch-over-adr.md` (decision b); rules `../README.md`; harness `../P005/usage-contract.md`.
- **No sign-in yet** (that is A02, P007). The shell shows a public Home placeholder and a Settings screen with a language switch. The account and session layer is built against fixture sessions so that the partition rules are proven now.

## Functional requirements
- REQ-1501 [event] When P006 starts, the system shall copy the legacy `/app/mobile` to `/app/legacy/mobile` (git-tracked) and record the one-command restore.
- REQ-1502 [always] The system shall serve the new app from `/app/mobile`, on the same Expo SDK line (~58), with `eas.json` untouched or absent and the Android package unchanged (V-21 pending).
- REQ-1503 [event] When the Expo preview URL is opened, the system shall show the new Tribe Home placeholder.
- REQ-1504 [event] When the rollback command runs, the system shall serve the legacy app again, verified in the browser runner. The switch back is then re-done.
- REQ-1505 [always] The system shall give every screen five designed states (loading, empty, ready, failed, access_changed), each with words. A lint fails a screen missing any state's copy.
- REQ-1506 [always] The system shall resolve a deep link only after the account is known, and carry route ids only, never URLs or private data.
- REQ-1507 [always] The system shall keep session material only in platform secure storage, and no private fact in plain storage.
- REQ-1508 [always] The system shall tag every async callback with (account, generation) and drop it when stale.
- REQ-1509 [always] The system shall partition the query cache, drafts and upload queue by account and generation, persisted with a schema version.
- REQ-1510 [event] When the account is switched or the user signs out, the system shall cancel in-flight requests, clear that account's cache, drafts, queue and signed links, revalidate, and only then render.
- REQ-1511 [unwanted] If a late response for account A arrives after switching to B, then the system shall reject it in both the reducer and the persisted cache.
- REQ-1512 [event] When a notification is opened, the system shall resolve it against the current account only. One for another account opens nothing private.
- REQ-1513 [event] When the language is set to Hindi, the system shall show Hindi strings with fallback hi-IN to hi to en. A missing key shall fall back, never show a key name.
- REQ-1514 [always] The system shall meet accessibility basics:
  - TalkBack labels on every control;
  - 48dp minimum touch targets;
  - a logical focus order;
  - layouts usable at 200% font scale.
- REQ-1515 [always] The system shall call the API only through the typed client from `packages/contracts`, and map RFC 9457 errors to failed-state copy.
- REQ-1516 [event] When the network drops, the system shall show an offline state. On reconnect, it shall resume only the same authorised intent.
- REQ-1517 [always] The system shall keep the first screen light: heavy modules are lazy, lists are virtualised, and the bundle size is recorded.
- REQ-1518 [event] When `expo export --platform android --no-bytecode` runs, the system shall succeed (V-19).
- REQ-1519 [always] The system shall show the Tribe brand:
  - dark and light themes;
  - a Devanagari-safe font stack (for example Noto Sans plus Noto Sans Devanagari);
  - tokens for colour, type and spacing in one place.
- REQ-1520 [always] The system shall keep the P002–P005 behaviour, and the legacy data unchanged. The legacy diff may now include `backend/server.py` and the `mobile/` replacement, with the archived copy in `legacy/mobile` byte-identical to the tag.

## Quality requirements
```
Q-1501  Tag: Client.Isolation
        Scale: items of account A visible/accepted after switch to B (cache, drafts, queue, late responses, notifications)
        Meter: P005 device harness, 200 randomized timings + browser runner sweep
        Must: 0   Plan: 0
Q-1502  Tag: Client.FirstScreen
        Scale: ms to first meaningful paint of Home in the runner (Android profile, 4G throttle)
        Meter: 5 runs median
        Must: <= 2500 ms   Plan: <= 1500 ms (estimate)
Q-1503  Tag: Client.Bundle
        Scale: Android JS bundle bytes (no-bytecode export)
        Meter: export output
        Must: <= 2.5 MB   Plan: <= 1.5 MB (estimate)
Q-1504  Tag: Client.Copy
        Scale: screens missing a state's copy, or missing hi strings
        Meter: lint
        Must: 0   Plan: 0
Q-1505  Tag: Rollback.App
        Scale: seconds to serve legacy app again via rollback
        Meter: rehearsal
        Must: <= 120 s   Plan: <= 30 s
```
