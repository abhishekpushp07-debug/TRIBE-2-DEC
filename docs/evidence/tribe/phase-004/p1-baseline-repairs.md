# Tribe 4 · P1 · Baseline repairs

Labels: **observed** = this pocket's run, 2026-12-03 (UTC).

| Item | Before | After | Label |
|---|---|---|---|
| `npx tsc --noEmit` | exit 2. `src/theme.ts` used `StyleSheet.NamedStyles`, which React Native 0.88 no longer exports | exit 0, zero errors | observed |
| Start-screen log (U-21, REQ-3) | `app/index.tsx` printed `EXPO_PUBLIC_BACKEND_URL` on every render | log and constant removed | observed |
| `grep -rn "console.(log\|info\|debug)\|process.env" app src` | 2 hits | 0 hits | observed |
| `npx expo lint` | exit 0 | exit 0 | observed |

**Repair:** `makeStyles` now takes a local `NamedStyles<T>` type built from `ViewStyle | TextStyle | ImageStyle`. No runtime change.
