# P006-1 tasks

- [x] T001 [overview] Record the native scope and local defaults in `specs/P006-1/spec.md`.
- [x] T002 [head-band] Create the Gradle build and manifest in `apps/android/`.
- [x] T003 [head-band] Add the Home screen, palette and bilingual resources in `apps/android/app/src/main/`.
- [x] T004 [head] Implement the shared states in `apps/android/app/src/main/kotlin/dev/tribe/app/shell/ScreenState.kt`.
- [x] T005 [head] Bind navigation requests to in-memory sessions in `apps/android/app/src/main/kotlin/dev/tribe/app/shell/SessionRoutes.kt`.
- [ ] T006 [overview] Check device startup, type at 200%, Hindi and English, and TalkBack before review.
- [x] T007 [head] Protect the local device record in `apps/android/app/src/main/kotlin/dev/tribe/app/shell/PhoneRecord.kt` and `apps/android/app/src/main/kotlin/dev/tribe/app/shell/PhoneStore.kt`.
- [x] T008 [head] Cover the cache and interrupted writes in `apps/android/app/src/test/kotlin/dev/tribe/app/shell/QueryCacheTest.kt`.
- [x] T009 [head] Bind `apps/android/app/src/main/kotlin/dev/tribe/app/shell/QueryCache.kt` to `apps/android/app/src/main/kotlin/dev/tribe/app/shell/SessionRoutes.kt`.
- [x] T010 [head] Connect `apps/android/app/src/main/kotlin/dev/tribe/app/shell/QueryFiles.kt` to `apps/android/app/src/main/kotlin/dev/tribe/app/shell/PhoneStore.kt`.
- [x] T011 [head] Keep a single session owner in `apps/android/app/src/main/kotlin/dev/tribe/app/TribeApplication.kt` and `apps/android/app/src/main/AndroidManifest.xml`.
- [x] T012 [head] Specify the draft outbox in `apps/android/app/src/test/kotlin/dev/tribe/app/shell/DraftStoreTest.kt` and `apps/android/test/drafts.test.mjs`.
- [x] T013 [head] Store one encrypted revision in `apps/android/app/src/main/kotlin/dev/tribe/app/shell/DraftFiles.kt` with `apps/android/app/src/main/kotlin/dev/tribe/app/shell/PhoneStore.kt`.
- [x] T014 [head] Fence pending writes in `apps/android/app/src/main/kotlin/dev/tribe/app/shell/DraftStore.kt` and `apps/android/app/src/main/kotlin/dev/tribe/app/shell/SessionRoutes.kt`.
- [x] T015 [head] Install the store in `apps/android/app/src/main/kotlin/dev/tribe/app/TribeApplication.kt`.
- [x] T016 [head] Handle notification taps in `apps/android/app/src/main/kotlin/dev/tribe/app/shell/SessionRoutes.kt` with `apps/android/app/src/test/kotlin/dev/tribe/app/shell/NotificationTest.kt`.
- [x] T017 [head] Extend the seeded sweep in `apps/android/app/src/test/kotlin/dev/tribe/app/shell/QueryCacheTest.kt` and verify `apps/android/test/notifications.test.mjs`.
