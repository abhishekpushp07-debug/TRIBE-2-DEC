# Phase 17w evidence: Tribe 17 profile features on the web mirror

The run was on the main preview web app (written `<preview>`), in Chromium at 390 px, using `run_17w.py`. Results are in `results.json` and screenshots in `screens/`.

- **Sign-in:** the email-code UI with two synthetic resend.dev addresses, one operator-sink code each, and each session reused. The re-checks below used a devhelp product ticket instead, with 0 codes; that account was deleted afterwards.
- **Real photo uploads:** 2, a 256 px JPEG made in the page (a few KB) and a corrupt file (under 100 bytes), both far below 200 KB.

| Journey | Result |
|---|---|
| JRN-1 rows, edit, save | pass. Rows show (profile.cards on). PATCH sends `expected_rev` + only changed fields. Values persist after reload. Public is disabled with its reason. A link in the headline gives a code-mapped message that doesn't echo the value. axe 0 serious/critical |
| JRN-2 two tabs, 409 | pass, 5/5 runs. Typed text kept; Reload takes the other tab's field; both edits on the server |
| JRN-3 preview | pass. Guest and campus requests are made, and the card renders the server's answer. The account is not campus-verified, so the server previews no fields for either viewer and the card shows its empty state |
| JRN-4 photo (real backend) | recorded pass=false; see `review` in results.json. Real-backend parts pass: blob URL revoked on unmount, X-Upload-Grant / X-Read-Grant headers, both error messages say the current photo stays, no IndexedDB or Cache API use. The failing criteria were harness or policy issues |
| JRN-4 photo, client side (MOCKED storage) | pass. "Uploading" then "Checking"; the grant only in a header (0 URLs carry it); blob URL revoked on unmount |
| JRN-5 sign-out, switch account | pass. No previous name or blob image after sign-out; account B sees no trace of A |
| JRN-6 regression | pass. Devices and Sign-in methods open; Tools row follows its flag (off on preview); tab bar present |

Console errors seen are the expected answers: 401 (signed-out probes), 409 (conflict), 422 (the invalid headline), 415 (the corrupt file) and 404. Synthetic accounts A and B (sink sign-ins) were left in place, like earlier phases' sink accounts.
