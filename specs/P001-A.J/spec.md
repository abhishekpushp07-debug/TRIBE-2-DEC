# P001-A.J · App calls the API: retired

The guide's pocket J, "App calls the API" (memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:52): the spike app calls the spike NestJS through the preview URL or the pod's side port, and records which path works.
Retired by D-195 (plan/02-decision-register.md:699, :709, :713): no emulator here (D-157, register :44); the client is generated, never hand-written (CLAUDE.md:227).
Lines are cited at 479408d; "register" is plan/02-decision-register.md, and PNNN.md is memory/product/TRIBE-BUILD-GUIDE/phases/PNNN.md.

## Requirements

- **R1.** The client: P002-A.I generates it from the contract (P002.md:30; the Kotlin client: D-184, register :508), and P006-A.1O makes it the app's typed client (P006.md:34).
- **R2.** Which path works: P001-A.V records the method, and D-195 names who proves it (register :710): the first emulator call is P006-A.1O, in CI, because emulators run on GitHub Actions runners (D-157, register :44); the first live check is P002-A.Y (specs/P001-A.H/spec.md, R1); the first real-phone call is P006-B (CLAUDE.md:77-81; OA-02 and OA-03, OWNER-ACTIONS.md:10-11). Until a server is live, the debug app runs in demo mode (CLAUDE.md:449).
- **R3.** Facts handed to V (the method) and to P006-A.1O and P006-B (the first calls) (documented, read 9 Dec 2026; raw output in evidence/P001-A.J/sources.txt):
  - the emulator reaches the host's loopback at 10.0.2.2 (https://developer.android.com/studio/run/emulator-networking-address, page last updated 2026-11-12);
  - from Android 9 (API level 28), cleartext (plain HTTP) is disabled by default (https://developer.android.com/privacy-and-security/security-config, page last updated 2026-08-28);
  - `adb reverse tcp:DEVICE_PORT tcp:HOST_PORT` lets a phone on USB, or the emulator, reach a port on the host (https://developer.android.com/develop/ui/views/layout/webapps/access-local-server, page last updated 2026-10-23);
  - GitHub-hosted Linux runners support hardware acceleration for Android SDK tools (https://docs.github.com/en/actions/reference/runners/github-hosted-runners, no date shown); to use it, GitHub's changelog of 2 Apr 2024 adds the runner user to the KVM group with a udev rule (https://github.blog/changelog/2024-04-02-github-actions-hardware-accelerated-android-virtualization-now-available/).
- **R4.** Runner billing is not handed on: OA-01 holds it, with its link and read date (OWNER-ACTIONS.md:27).
