---
name: expo-engineering
description: Use when writing or reviewing Tribe's Expo / React Native code: routing, feeds and lists, images and video, data fetching, optimistic updates, animation, gestures, forms and keyboard, native UI, tests.
---

# Expo engineering for Tribe

Sources: expo/skills (official, 26 skills), callstack react-native-best-practices + RN Testing Library, vercel react-native-skills.
**Measured stack** (/app/mobile/package.json, Dec 2026): expo 58.0.17 · expo-router 58.0.25 · react-native 0.88 · react 19.3 ·
reanimated 4.7.1 · @tanstack/react-query 5.102 · expo-image 58. Re-check versions before relying on an API.

## 0. Environment rulings (Emergent)
- Preview and automated tests run on **Expo web**; people also test in Expo Go. Every screen must work on web, iOS and Android.
  Native-only APIs (Link.Preview, sheet detents, expo-symbols, haptics, glass, secure-store) need a `.web.tsx` file or an
  `process.env.EXPO_OS` branch.
- Only libraries that run in Expo Go and web. Install with `npx expo install <pkg>` for SDK-matched versions. A lib that needs a
  custom dev build is out of scope unless approved.
- Remote push is not available in Expo Go on Android (since SDK 53). Plan push as a later, approved phase with a dev build.

## 1. Structure and routing
- `app/` holds routes only. Screen bodies go in `src/screens/<name>/index.tsx`; components, hooks and utils live outside routes.
  kebab-case files, `@/` alias, platform files `.ios/.android/.web` (default file always present, same props).
- Stacks in `_layout.tsx`. **Ruling, tabs:** NativeTabs only if it renders correctly on the web preview at this SDK, else
  expo-router `Tabs`. Tabs never animate.
- Shared group routes such as `(feed,search)/` let tabs push common screens (post, profile).
- `presentation: 'modal' | 'formSheet'` for compose and filters instead of custom modals. Verify on web.
- Native header: `headerLargeTitleEnabled` (SDK 56+; `headerLargeTitle` is deprecated), a stack title not custom text, `Stack.SearchBar`.
- SDK 56+: import navigation from `expo-router/react-navigation`, never `@react-navigation/*`.
- The root layout holds the splash until auth and onboarding state have loaded. Protected groups redirect.
- Tokens in `src/theme/` (colors light/dark, spacing, type, radius). Components import tokens; screens import components.
  UI dependencies are re-exported from one design-system folder.

## 2. Feeds and lists
- Virtualize every list: FlashList v2 (`@shopify/flash-list`; v2 ignores `estimatedItemSize`) or LegendList. Never ScrollView + map. Verify web.
- `getItemType` for mixed rows (post, event, suggestion, header). Stable `keyExtractor` = id, never the index.
- Light rows: `memo`, primitive props, no queries or heavy work inside. No inline objects or functions in `renderItem`; hoist callbacks;
  never map/filter data inline into the list.
- Never keep scroll position in useState; use a shared value or ref.
- `ListEmptyComponent`, `RefreshControl`, `contentInsetAdjustmentBehavior="automatic"`.
  Cursor pagination: `useInfiniteQuery` + `onEndReached` + an end-of-feed row.
- Hoist `Intl.DateTimeFormat` / `NumberFormat`. Compact counts (1.2k).

## 3. Images and media
- `expo-image` everywhere: cache, `placeholder` (blurhash/thumbhash), `contentFit`, `transition` <= 200. Resized images in feeds; reserve the aspect ratio.
- `expo-video` (`useVideoPlayer` + `VideoView`) and `expo-audio`. Never expo-av.
- **Picking:** expo-image-picker. Ask permission lazily at first use, after an explainer. Resize/compress before upload
  (expo-image-manipulator). Multipart upload to the backend, which stores in Emergent Object Storage. Show progress and retry.

## 4. Data
- **TanStack Query v5.** Keys like `['feed', scope]`, `['post', id]`, `['profile', handle]`. staleTime ~5 min for profiles,
  shorter for feeds; retry 2.
- **States:** `isLoading` = first load only; `isFetching` = subtle indicator; on refetch error keep cached data (tribe-design §7).
- **Mutations:** `onMutate` (cancelQueries, snapshot, setQueryData), then `onError` rollback, then `onSettled` invalidate.
  Disable resubmit; keep drafts on failure.
- Base URL from `EXPO_PUBLIC_BACKEND_URL`. Everything `EXPO_PUBLIC_*` is public and build-time, so never put secrets there.
- **Tokens:** `expo-secure-store` on native, with a web fallback (secure-store doesn't run on web). Never AsyncStorage for tokens on native.
- **Offline:** NetInfo banner; AbortController on unmount and on superseded searches.
- **Real-time DMs:** no skill covers this. Decide in the phase spec (WebSocket, or polling with backoff), and keep it out of render.
- Derive state instead of storing it; one source of truth; functional updaters.

## 5. Animation and gestures
- Reanimated 4 + react-native-worklets + react-native-gesture-handler. No core `Animated`, no PanResponder.
- Animate transform and opacity only; never width, height, margin or top. Never setState in gesture or scroll handlers.
- Shared values via `.get()/.set()` (React Compiler safe) and never read during render. `useDerivedValue` over
  `useAnimatedReaction`; `scheduleOnRN` (not the deprecated runOnJS); `'worklet'` on functions called from worklets.
- `entering`/`exiting` layout animations for mount/unmount; CSS-style transitions for simple state changes.
- Use the numbers in tribe-design §5-6. Honour `useReducedMotion()`. Never animate BlurView intensity or Android elevation;
  crossfade a static layer instead. Judge feel on a real device.

## 6. Native feel
- Try `@expo/ui` first for native controls (needs `Host`). Verify it works in Expo Go and on web at SDK 58 before using it.
- `Pressable`, never TouchableOpacity; every control gives pressed feedback (GestureDetector for animated press).
- `process.env.EXPO_OS` over `Platform.OS`; `React.use` over `useContext`.
- **Ruling, styling:** tokens + inline styles, and don't mix with ad-hoc StyleSheets. Use `borderCurve: 'continuous'`,
  `boxShadow` strings (no legacy shadow*/elevation), `gap`, and `fontVariant: ['tabular-nums']` for counts.
- **Ruling, icons:** one cross-platform set (one of @expo/vector-icons or lucide-react-native) so web matches native. No emoji.
- `<Text selectable>` for copyable content (post text, handles). Fonts via the expo-font config plugin.

## 7. Forms, keyboard, safe areas
- `contentInsetAdjustmentBehavior="automatic"` on root scrollables. `useSafeAreaInsets` for specific edges. Never wrap the whole app in SafeAreaView.
- `keyboardShouldPersistTaps="handled"`. Use react-native-keyboard-controller (check Expo Go + web) or KeyboardAvoidingView for composer and DM input.
- Uncontrolled inputs (`defaultValue` + `onChangeText`) avoid flicker. Set `keyboardType`, `autoComplete`, `textContentType`, `returnKeyType`.
- `useWindowDimensions` + flexbox; never `Dimensions.get`.

## 8. Testing
- A stable `testID` on every interactive element and on each state container (feed, empty, error, skeleton). The tester drives Expo web with them.
- RN Testing Library v14 (React 19, async API): `screen`; `getByRole(role, {name})` first; `findBy*` for async; `queryBy*` only for absence.
  Prefer `userEvent`. No side effects inside `waitFor`, no manual `act()` or `cleanup()`.
- Performance: measure, optimize, re-measure. Feel needs a real device; say which device produced the evidence.

## 9. Anti-patterns
- ScrollView + map feeds; RN `Image`; full-resolution thumbnails; setState in scroll/gesture; animating layout props.
- `{count && <X/>}` (renders "0"); raw strings outside `<Text>`; components living in `app/`; stale route files.
- expo-av; AsyncStorage for tokens; a SafeAreaView wrapper; `Dimensions.get`; axios when fetch does the job.
- Custom JS sheets or menus where a native one works on all three targets.

## Source conflicts resolved
- **Sheets:** Expo Router `formSheet` first, then `@expo/ui` BottomSheet, then @gorhom/bottom-sheet only for custom snap UI
  (with Callstack's tuning). Web must render in every case.
- **Menus:** `Link.Menu` / `@expo/ui` Menu, or zeego for cross-platform context menus on non-link elements.
- **Navigation:** Expo Router over raw React Navigation 7. Use Callstack only for header, safe-area and tab details.
