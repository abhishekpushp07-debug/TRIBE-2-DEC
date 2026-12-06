# Tribe 1 · Unknowns (REQ-15)

Each unknown names the Tribe phase that resolves it. Labels: **[observed]** · **[reported]** · **[inferred]**.

| ID | Unknown | What we saw | Resolved by | Label |
|---|---|---|---|---|
| U-01 | Database transactions (commit + rollback) supported? | MongoDB 7.0.48 standalone, no replica set, so multi-document transactions are probably unavailable as configured | **Tribe 3** (feeds D-01) | [observed] topology · [inferred] outcome |
| U-02 | Is the deployed database the same version and topology as preview? | only preview inspected | **Tribe 3** | [inferred] |
| U-03 | Unique and partial unique indexes behave under concurrent inserts? | only one unique index exists (`status_checks.id`) | **Tribe 3** | [observed] |
| U-04 | Can a separate background worker process run in preview **and** in deploy? | supervisor runs fixed programs; no worker program exists | **Tribe 3** | [observed] |
| U-05 | Scheduled jobs available? | a platform `webhook-crond` program and `.emergent/cron/` scripts exist; their contract is unknown | **Tribe 3** | [observed] |
| U-06 | WebSocket through the ingress? | not probed | **Tribe 3** | [inferred] |
| U-07 | Is the `TIGRIS_*` S3 client the Emergent Object Storage, and does it support private objects, expiring grants and deletion? | unused boto3 S3 client in `server.py` | **Tribe 3** (contract built at Tribe 16) | [observed] client · [inferred] identity |
| U-08 | Secrets flow from preview to deploy (copy-once, no overwrite) | only reported by the platform brief | **Tribe 3** | [reported] |
| U-09 | Managed email (college OTP) and managed push available, and at what limits? | not probed | **Tribe 3** (D-15) | [inferred] |
| U-10 | OAuth callback URLs on preview vs deploy hosts | not probed; no auth exists | **Tribe 3** | [observed] no auth |
| U-11 | GitHub export from a reproducible commit | not probed | **Tribe 3** | [inferred] |
| U-12 | Region and data residency of database and storage | not visible from the pod | **Tribe 3** (D-22) | [inferred] |
| U-13 | Can "one commit per pocket" hold when the platform makes its own "Auto-generated changes" commits? | two such commits exist after `46c17d0`, author `emergent-agent-e1` | **Tribe 2** (ledger rule), freeze proof at **Tribe 6** (CS-199) | [observed] |
| U-14 | Upgrade the 19 Expo packages flagged by `expo-doctor` (e.g. `expo` 58.0.17 → ~58.1.1, `react-native` 0.88.0 → 0.88.1)? | `expo-doctor` exit 1 | owner ruling, then **Tribe 6** (clean candidate build) | [observed] |
| U-15 | Fix the mobile type-check baseline failure (`StyleSheet.NamedStyles` missing in `src/theme.ts`)? | `tsc --noEmit` exit 2, 3 errors | **Tribe 4** (design tokens own the theme; shared contract) | [observed] |
| U-16 | Does the only existing write path (`POST /api/status`) work end to end? | not called (read-only phase) | **Tribe 2** (synthetic-write profile) | [observed] |
| U-17 | Does native behaviour (Expo Go / device) match the web preview start screen? | only the web preview was captured | human device check at **Tribe 4** | [inferred] |
| U-18 | Staging environment and spend ceiling | none exists | **Tribe 6** (D-17) | [reported] |
| U-19 | Is the React web port served from the same backend host in deploy, with `/` going to the web app? | in preview, non-`/api` paths on the backend host are served by the web dev server | **Tribe 6** (serving revision from outside) | [observed] preview · [inferred] deploy |
| U-20 | Sign-in method and minimum age (roles for the permission matrix) | no auth or roles exist | **Tribe 8** (D-02, D-03) | [observed] |
| U-21 | Should the start screen's console log of `EXPO_PUBLIC_BACKEND_URL` stay? (public value, log-hygiene question) | `mobile/app/index.tsx:6` | **Tribe 4** (the shell replaces `index.tsx`) | [observed] |
