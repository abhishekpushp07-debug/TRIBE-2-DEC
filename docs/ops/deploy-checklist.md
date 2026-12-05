# Production deploy checklist

Run through this before every production deploy that turns on, or depends on, the items below. Values are entered
only through the platform's secure secrets card (Deployment panel -> Secrets), never in chat or committed files.

## Keys that must exist in production

| Secret | Needed by | Loss means | Procedure |
|---|---|---|---|
| `STORAGE_MASTER_KEY`, `STORAGE_MASTER_KID` (`prod-1`) | `platform.storage_uploads` and every later media feature (Tribe 16, D-56) | **every stored object is lost**: the wrapped data keys can no longer be opened | `docs/storage/key-management.md`: generate on a trusted machine, enter through the secrets card, **back up offline in two places before the first upload** |
| `FLAGS_SIGNING_KEY`, `FLAGS_SIGNING_KID` (`prod-1`) | signed `/api/v1/flags` (decision 0007) | clients stay on built-in defaults until a new key ships | decision 0007, open item |

## Checks

- [ ] **BLOCKING (T16-C1):** The storage master key is set in production and its offline backup is recorded
      (holder and date in the decision register, never the value). A deploy that turns on
      `platform.storage_uploads` or `platform.storage_reads` stops here until this box is ticked.
- [ ] `platform.storage_uploads` and `platform.storage_reads` stay **off** in production until their approval
      sheet says otherwise.
- [ ] No `*.preview.env` key file is relied on in production (they are loaded only in a positively identified
      preview).

## Human checks after deploy (T17-C1)
These need a person and a real device, so no preview run can tick them. Do them once the owner has deployed and
built the app (Publish, then an iOS or Android build). Expo Go and the web preview do not count.

- [ ] **Photo permission flow, on a real phone (Tribe 17 P3, D-60 known gap).** Edit profile → Add photo:
  - the short explanation shows first, then the system photo prompt;
  - allow → pick → "Uploading", "Checking", the photo is set;
  - deny once → asked once more with the reason;
  - deny again → an **Open Settings** button opens the app's settings;
  - with access off, the rest of Edit profile still works.
  - Do it on iOS and Android. The iOS prompt text is the `NSPhotoLibraryUsageDescription` in `mobile/app.json`.
- [ ] **A real Google sign-in on the phone (Tribe 8; HANDOFF step 2).** It must end in the same account as email
      sign-in for the same address.
- [ ] **A real email code arriving in a real inbox (Tribe 8; HANDOFF step 2),** pasted into the app to sign in.

## Human checks after deploy (T18-C1)
These need a person, a real device and a real inbox. Do them once the owner has deployed and built the app. Expo Go
and the web preview do not count.

- [ ] **Account deletion on a real phone (Tribe 18 P3a/P3c).** Use a real account you can afford to lose, never an
      owner or campus account. Profile → Delete account:
  - **What it says:** the screen states what is deleted, what is kept and why (security records, IDs only,
    400 days), and the 14-day wait.
  - **Request:** "Delete my account" leads to the pending state with the date. If the last sign-in is over
    10 minutes old, an emailed deletion code is asked for first. That code must not sign anyone in.
  - **Notice email:** a real "deletion requested" security email arrives in the account's real inbox.
  - **Other devices:** a second signed-in device is signed out.
  - **Grace banner:** sign in again during the grace period. The pending banner shows on the tabs and on Profile,
    with Cancel, and signing in alone cancels nothing.
  - **Cancel:** Cancel leads to "Deletion cancelled", and a real "deletion cancelled" security email arrives.
  - Do it on iOS and Android.
- [ ] **Erasure notices in a real inbox.** Both security emails (the request and the cancellation) arrive in a real
      inbox, not spam. Each has the support line and contains no code or link that signs you in. After an erase
      begins, no further email arrives for that account.
- [ ] **Production stays off:** `identity.erasure` has no production rule, so the runner and the routes are off in
      production until the owner turns them on deliberately. Check it with
      `python -m modules.identity.ops erasure status --operator <name> --reason <text>`, run against production.
