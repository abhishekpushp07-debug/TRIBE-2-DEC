# P006-1 · Native Android shell

D-180 supersedes the old Expo titles. Use Kotlin, Compose and a profile test module.
D-218 keeps one dark theme. Start on an empty public Home without private data,
credentials or a network dependency. Keep the store identity open for OA-04.

- R1 (1A, 1B). Build a local app on the pinned toolchain (D-158, D-161, D-162).
  Launch Home. Disable backups and cleartext. Register no external link until its
  host, route fixtures and eligibility service are available.
- R2 (1C, 1I). Take only allowlisted route IDs. Defer private navigation until
  the account is known. Accept a fresh decision once, for the latest request
  in that account generation. Invalidate pending work on logout or switch.
  See engineering book G pages 11 and 126–130 (S18).
- R3 (1D). Keep provisional Galaxy Glass §4 tokens in one place. Static first,
  with no frame loop. Check text contrast at the brightest panel.
- R4 (1E, 1U). Show words for loading, empty, ready, failed and access changed.
  Only ready carries data. Empty Home contains no invented user activity.
- R5 (1F, 1G). Default to the device locale. Resolve Hindi through values-hi
  and fall back to English. Support an explicit language change, readable labels,
  touch targets at least 48 dp and a scrollable layout for large type.

## 1H · Device storage

R6. On first launch, create 32 random bytes. Keep them,
the personal login and the locally bound numbers encrypted under AndroidKeyStore.
The storage API accepts personal sessions only. A shared session stays in memory.
Signing out forgets the personal token while retaining the phone binding.
Losing a binding removes only that number and its own login. A damaged record must fail closed.
See docs/design/sign-in.md sections 1, 2.8, 2.9 and 8.
