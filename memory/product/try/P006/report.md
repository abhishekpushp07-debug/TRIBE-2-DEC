# P006 close report: Android app shell and the Expo preview switch (2026-12-08)

**A. Scope.**
- The legacy Expo app is archived at `/app/legacy/mobile`, byte-identical to tag `legacy/tribe-21-final`.
- A new Expo SDK 58 app shell now serves the Expo preview from `/app/mobile`:
  - the package `com.emergent.tribecampus.iqrp7l` is unchanged;
  - there is no `eas.json`;
  - the supervisor program `mobile` and the `.env` URLs are untouched.
- There is no sign-in yet. Fixture accounts A and B prove the account and session layer.
- P007 has not started.

Labels: [measured] means run here; [inferred] means derived from measured numbers; [guessed] means an estimate. All timings were measured under the **4-CPU quota (cgroup cpu.max 400000/100000)**.

**Expo preview URL:** https://tribe-campus-1--8mnnzfpi.expo.preview.emergentagent.com. Inside the pod it is served on port 3001.

**Tests first.**
- The first commit set the gate's phase to P006 and its base to `39656e9` (V-39).
- The ledger holds 25 red logs [measured] in `P006/evidence/redlogs/`.
- I built the app in a scratch folder first (`apps/mobile-next`, served on port 3002 inside the pod). Its red logs came before its files.
- The switch pocket recorded its red log for every file it would write into `/app/mobile` before the move.
- **The gate caught me three times:**
  - `app.json`;
  - `package.json`;
  - a core `tsconfig.json` and `storage.ts` (`evidence/gate-caught-p006*.json`).
- Each was reverted or moved, red-logged and redone (V-51).
- A fresh-clone `make verify` passes in 100 seconds [measured], including the Expo app's install, its core tests and its lints (`clone-verify.log`).

| Pocket | Status | Evidence |
|---|---|---|
| A archive and restore | ✅ `legacy/mobile` byte-identical (test). `scripts/mobile-switch.sh rollback\|forward` rehearsed | `rollback-rehearsal.log`, `forward-rehearsal.log` |
| B fresh Expo app | ✅ SDK 58; adds only i18next 27.2.11, react-i18next 18.0.3 and NetInfo (tested) | `mobile/package.json` |
| C navigation | ✅ expo-router stack; deep links held until the account is known, route ids only (`tribe://item/<id>`) | core tests, e2e JRN-1507 |
| D design tokens | ✅ one file `src/ui/theme.ts` with colour (light and dark), type, spacing and radius. Warm ivory and ink with one peacock-teal accent; Noto Sans and Noto Sans Devanagari | screenshots |
| E five-state kit | ✅ `StateView`; Demo forces all five states; `scripts/mobile-lint.mjs` runs in verify | `screens/demo-*-{en,hi}.png` |
| F i18n | ✅ en and hi, hi-IN → hi → en; a missing key renders empty, never its name | core test, e2e JRN-1502 |
| G accessibility | ✅ labelled Buttons of at least 48 dp only [measured] by lint and e2e; focus follows reading order (e2e); 200 % text has no clipping [measured] by e2e | `screens/fontscale-200-*.png` |
| H secure storage | ✅ the session lives in expo-secure-store (sessionStorage on web, V-46); sign-out survives a reload; lint keeps session material out of plain storage | e2e H, V |
| I generation counter | ✅ every callback tagged with (account, generation); stale callbacks dropped | core test |
| J query cache | ✅ partitioned by account and generation, persisted with a version | core test |
| K drafts and upload queue | ✅ the same partitions; private fields are never persisted (V-47) | core test, e2e V |
| L notifications | ✅ open only for the current account and by route id; otherwise a neutral screen | core test, e2e JRN-1506 |
| M sign-out and switch | ✅ cancel → clear → revalidate → render, in that order | core test |
| N late-response test | ✅ 0 accepted of 200 (Q-1501); the browser check also passes | core test, e2e JRN-1505 |
| O typed client | ✅ `src/api/client.gen.ts` is the generated contract client, byte-identical (test). RFC 9457 codes map to failed-state copy | core test |
| P network | ✅ offline banner, automatic recovery; only the same authorised intent resumes | e2e JRN-1504, core test |
| Q performance | ✅ Q-1502 and Q-1503 below; the Demo list is a virtualised FlatList | `q1502-q1503.json` |
| R crash-free start | ✅ low-end profile: 0 page errors | `q1502-q1503.json` |
| S preview switch | ✅ done last; rollback rehearsed both ways | rehearsal logs |
| T Android export | ✅ `expo export --platform android --no-bytecode` succeeds | `android-export.log` |
| U empty Home | ✅ Tribe wordmark, tagline, empty state, subtle real `/api/health` pill | `screens/home-*.png` |
| V second-account sweep | ✅ after switching A → B, storage holds nothing of A and no draft text | e2e V |
| W converge | ✅ health and legacy checks unchanged; `make verify` passes | `make-verify.log`, `health.json`, `legacy-counts.json` |
| X evidence pack | ✅ the six files | `memory/product/try/evidence/P006/` |
| Y tester | ✅ iteration 35: all 11 criteria passed; its 2 medium and 3 minor findings were fixed test-first. Iteration 36: all retests and the 11/11 external-URL regression passed. Its 2 low items (wording for a malformed item id; allowlist path normalisation) were fixed test-first (`P006-H4`, `P006-W-allowlist2`) | `/app/test_reports/` |
| Z close | commit plus STATUS | `git log -1` |

**Screenshots** (`P006/evidence/screens/`):
- Home: `home-en-light`, `home-en-dark`, `home-hi-light`, `home-hi-dark`;
- the five demo states in en and hi;
- `offline-en`, `isolation-b`, `notify-neutral`;
- `fontscale-200-{home,settings,demo}`;
- `ui/P006/screens/rollback-legacy-home.png` and `forward-new-home.png`.

## Quality requirements (measured)
| Q | Must | Result |
|---|---|---|
| Q-1501 late responses accepted after a switch | 0 | **0 of 200** [measured]; the browser check also passes |
| Q-1502 first screen, Android runner, 4G throttle | ≤ 2.5 s | **1.16 s** median of 5 on the DevTools 4G preset [measured]. On Lighthouse Slow 4G: 2.68 s [measured] (V-45). Low-end profile (CPU 4× slower, 4G): 1.51 s [measured], JS heap 9.5 MiB [measured], 0 page errors |
| Q-1503 Android JS bundle without bytecode | ≤ 2.5 MB | **1.73 MiB** [measured] (1,812,748 bytes [measured]; Plan 1.5 MB missed, V-50) |
| Q-1504 screens with missing state copy, and Hindi keys missing | 0 | **0 and 0** [measured] (`scripts/mobile-lint.mjs`, in verify) |
| Q-1505 seconds to serve legacy again | ≤ 120 | **23.9 s** to the legacy screen, the script's own part 4.9 s [measured]; forward took 9.2 s [measured] |

## Decisions and visit items
- Applied: D-147 (rulings on V-37 to V-44).
- New visit items: V-45 to V-51 in `VISIT-LIST.md`:
  - V-45: which 4G profile counts;
  - V-46: no keystore on web;
  - V-47: draft text in memory only;
  - V-48: the owner's real-phone checklist for this shell;
  - V-49: deep-link scheme `tribe`;
  - V-50: bundle Plan missed;
  - V-51: gate catches and rule refinements.
