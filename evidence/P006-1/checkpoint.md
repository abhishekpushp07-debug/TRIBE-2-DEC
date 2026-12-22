# P006-1 · Local Android shell checkpoint

Run the Gradle command in build.log from apps/android after fetching dependencies.
The versions and SHA-256 checks follow P001-A.I and D-158. The first cold build
refused unlisted transitive versions. The catalog and constraints now select
the versions covered by the original verification file. Verification stayed on.
The local launcher uses Linux, JDK 21 and the pinned wrapper.

- The offline debug build succeeded. The XML reports show PhoneRecordTest
  5 passed and SessionRoutesTest 6 passed, with no failures, errors or skips.
  The first binding regression is in binding-before.log. Removing another
  binding now preserves the current personal login.
- The build and shell contracts in apps/android/test passed all 14 cases
  (shell.log). These are source, resource and contrast checks.
- apksigner verify passed. The APK measured 9,768,675 bytes. The package is
  dev.tribe.local, version 0.1.0, minimum API 26, target API 37. The activity
  is dev.tribe.app.MainActivity. It requests no network or phone permission.
  The AndroidX graphics path library is unstripped on this machine.
- The remaining review includes cold launch, AndroidKeyStore on a real device,
  the language button and fallback, 200% type, TalkBack, the baseline profile,
  LINT v2 and the rest of this unit. No live login or server data is present.
  P007 will supply the account and eligibility responses. External links stay
  disabled until the host and link rules are verified. The store ID is open.
