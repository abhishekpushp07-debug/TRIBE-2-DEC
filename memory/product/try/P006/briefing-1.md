# Tester briefing: P006, run 1 of 2

## Criteria
1. JRN-1501: open https://tribe-campus-1--8mnnzfpi.expo.preview.emergentagent.com in an Android-profile browser (390×844, touch, Android UA): the new Tribe Home (wordmark "Tribe", "Learn and make, together.", a small connection pill) loads; no legacy screens (no "Colleges", "Connections", "Nothing from your campus yet").
2. JRN-1502: Settings → Language हिन्दी: every visible string on Settings, Home and Demo changes to Hindi; no raw key names (like `home.title`); back to English.
3. JRN-1503: Demo screen (`/demo`): force each state chip (loading, empty, ready, failed, access_changed); each shows its own title and body, in English and in Hindi.
4. JRN-1504: turn the network off (browser offline): "You are offline" appears; turn it on: it disappears by itself and the pill returns to Connected.
5. JRN-1505: on `/demo` choose Account A, Add draft (Drafts: 1), Slow request, then at once Account B: Drafts: 0 and no "Result for acct-a" after 3 s; `node --test mobile/src/core/dist/core/core.test.js` prints Q-1501 with 0 accepted of 200.
6. JRN-1506: with Account B current, open `/notify?account=acct-a&route=item&id=n-41`: a neutral "Nothing to show here" screen, no "n-41"; `/notify?account=acct-b&route=item&id=n-42` opens the item n-42.
7. JRN-1507: open `/open?link=tribe%3A%2F%2Fitem%2Fn-7` on a fresh tab: it waits, then opens `/item/n-7` ("Opened from a link: n-7"); a link with a query (`tribe://item/n-7?email=a@b.c`) shows "This link cannot be opened".
8. JRN-1508: add `?fontScale=2` to `/`, `/settings`, `/demo` (web stand-in for the OS 200 % font scale): nothing clipped; every `role=button` has an aria-label and is at least 48×48 px.

## Seed facts
- The automated version of all eight is `MOBILE_URL=<url> node --test --test-concurrency=1 scripts/test/e2e/mobile.e2e.mjs` (also G focus order and V storage sweep); run it, and also check by hand.
- Fixture accounts only (sign-in arrives in P007): Account A = acct-a, Account B = acct-b. No real data.
- The web preview has no keystore: the fixture session sits in sessionStorage there; Android uses expo-secure-store (V-46).

## Deviations
- The runner is Expo web in Chromium with an Android profile (V-37/D-147); TalkBack, OS font scale, hardware back and NetInfo on a phone are on the owner's real-phone checklist.
