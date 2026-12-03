# Tribe 4 · P0 · Dependency alignment

Labels: **observed** = this pocket's run, 2026-12-03 (UTC), preview pod.

| Item | Before | After | Label |
|---|---|---|---|
| Expo SDK | 58 (`expo` 58.0.17) | 58 (`expo` ~58.1.1, same SDK) | observed |
| `npx expo install --check` | 19 packages out of date | 0 | observed |
| `npx expo-doctor` | exit 1 ("19 packages out of date") | exit 0, 20/20 checks passed | observed |
| `npx expo lint` | exit 0 | exit 0 | observed |
| `npx expo export --platform web` | exit 0 | exit 0 | observed |
| Web JS gzip total (`gzip -9`, all `*.js`) | 535,987 B | 542,111 B (+6,124 B) | observed |
| `npx tsc --noEmit` | exit 2 (`src/theme.ts`, `StyleSheet.NamedStyles`) | exit 2, unchanged; repaired in P1 | observed |

**Command:** `npx expo install --fix`. It changed only the SDK 58 expected versions:
- `@expo/metro-runtime`
- `expo`, `expo-blur`, `expo-constants`, `expo-font`, `expo-haptics`, `expo-image`, `expo-linear-gradient`
- `expo-linking`, `expo-router`, `expo-secure-store`, `expo-splash-screen`, `expo-status-bar`, `expo-symbols`, `expo-system-ui`, `expo-web-browser`
- `react-native` (0.88.0 → 0.88.1), `react-native-safe-area-context`, `react-native-screens`

That is 19 packages. Nothing else was added or removed.

**Files changed:** `mobile/package.json` and `mobile/yarn.lock`.
- The lockfile was untracked at baseline and is committed here, as the brief allows.

**Revert:** `git revert <this commit>`, then `yarn install`.
