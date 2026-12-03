# Tribe 4 · P5 · Evidence and design review

Labels: **observed** = Playwright on the Expo web preview or a local static serve of `expo export`, 2026-12-03 (UTC). Desktop Chromium, no physical phone. **Unverified** = needs a real device.

## Screenshots (REQ-24) [observed]
`screenshots/` holds 54 files: 9 screens × 6 sets.
- **Screens:** home, colleges, tribes, connections, search, inbox, profile, create-sheet, not-available.
- **Sets:**
  - `light-390`, `dark-390`, `light-1280`, `dark-1280`
  - `hindi-light-390`, `hindi-dark-390` (browser languages `hi-IN, hi`)
- **Naming:** `<set>-<screen>.jpeg`, e.g. `screenshots/dark-1280-create-sheet.jpeg`.

## Bundle and first render (REQ-25, Q-4, Q-5) [observed]
| Measure | Baseline (`4bdc654`) | After P0 | After P5 | Delta vs baseline | Limit |
|---|---|---|---|---|---|
| Web JS, gzip −9, all `*.js` from `expo export --platform web` | 535,987 B | 542,111 B | 593,659 B (after the testing-iteration-4 repair; 593,294 B at `d596d65`) | **+57,672 B (+56.3 KB)** | Must +250 KB · Plan +120 KB |

Non-JS assets new in this phase:
- `Fraunces-Wordmark.ttf`: 4,028 B
- `MaterialSymbols_400Regular.ttf`: 961,912 B. The expo-symbols icon font for web and Android, loaded on first use and then cached.

First render = ms from navigation start to the first DOM appearance of `[data-testid=tab-home]`, 5 cold loads in fresh browser contexts at 390 × 844:

| Target | Runs (ms) | Median | Limit |
|---|---|---|---|
| Expo web preview (Metro **dev** bundle) | 843, 859, 804, 776, 787 | **804 ms** | Must 2500 · Plan 1200 |
| Production `expo export`, served from a local static server | 445, 444, 445, 442, 444 | **444 ms** | not specified (reference) |

Icons paint once the icon font arrives; their boxes are reserved, so nothing shifts.

## Checks at P5 [observed]
| Check | Exit |
|---|---|
| `npx expo-doctor` | 0 (20/20) |
| `npx tsc --noEmit` | 0 |
| `npx eslint app src` (includes the hex ban) | 0 |
| `node --test "src/**/__tests__/*.test.mjs"` | 0 (13/13: contrast 44 pairs, 0 below floor; registry; strings) |
| Backend harness `--profile read-only` | 0 |

## Design review
Per screen, against `skills/tribe-design` and `skills/design-review`: see `design-review.md`. The lowest score is 17/20, with no P0 or P1 findings.

## Repair after independent testing (iteration 4: 11/11 journeys passed, 4 minor notes) [observed]
| Note | Fix | Check |
|---|---|---|
| P2: a focus ring showed after a mouse or tap focus | `src/shell/input-modality.ts` tracks the last input. The ring shows only after keyboard input, and the sheet moves focus to Close only for keyboard users | click → `outline: none`; Tab → `solid`; keyboard open → Close has a ring; pointer open → no ring |
| P3: the sheet overflowed on a 300 px tall viewport | Sheet `maxHeight` is the window height minus the top inset minus 24; the rows scroll (`create-sheet-list`) | at 390 × 300, Close sits at y = 42 and can be tapped |
| P3: the backdrop slid up with the sheet | The Modal fades the scrim; the sheet alone slides in (Reanimated `SlideInDown`, 300 ms, `cubic-bezier(.32,.72,0,1)`); reduced motion skips the slide | screenshot |
| P3: the title bar and content were misaligned at 680–1024 px | The title bar row uses the same 680 px column at every width | at 800 px, the wordmark x and the content x are both 76 |

The six `*-create-sheet.jpeg` screenshots were retaken after the repair.
