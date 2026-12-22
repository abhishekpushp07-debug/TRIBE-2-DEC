# P006 · Home launch and local export

Use the pinned SDK with JDK 21. Run the following from apps/android after
dependency verification. Keep the SDK, Gradle home and signing files outside
the checkout. The two benchmark APKs are separate test programs.

    ./gradlew :app:assembleDebug :app:assembleRelease
    ./gradlew :baselineprofile:assembleNonMinifiedRelease :baselineprofile:assembleBenchmarkRelease

The installable debug APK uses a local signing key. R8 trims code not yet
reachable from Home, so release bytes here describe only the current shell.
The AndroidX graphics path library is included without stripping. Neither
benchmark APK belongs in the application download.

## Pending device checks

On a dedicated physical phone with the local package and no personal data,
collect the Home profile and run the cold-launch benchmark. Use a supported
profile installer and the AndroidX benchmark device requirements.

    ./gradlew :app:generateReleaseBaselineProfile
    ./gradlew :baselineprofile:connectedBenchmarkReleaseAndroidTest -Pandroid.testInstrumentationRunnerArguments.class=dev.tribe.app.baselineprofile.HomeStartup

Review the five measurements for time to full display. The test waits for
the public empty Home and cannot pass on a loading frame. Record any failed
launch. Check TalkBack, large type and the offline banner in both languages.
The JVM tests and successful compilation cannot supply these device results.
