# Tribe 19 · P3b: the Expo moderator console (CS-136; REQ-149-REQ-152; JRN-109, JRN-110; Q-11; D-79)

Every claim here is labelled **measured** (run and seen), **inferred** (from code or results) or **guessed**.

## Order (D-79)
The case read lacked the subject's `profile_rev` and the staff vocab. Root chose option B: first a separate backend
pocket, **P3a-R2** (`f9fd76a`), which adds `subject.profile_rev` and `vocab {reason_codes, actions (role-filtered),
clearable_fields, escalate_lanes}` from `safety/policy.py`. Then this Expo pocket. P3b changes no backend code.

## Built (mobile only)
- **Profile → Moderation** (`src/features/safety/moderation-row.tsx`): shown only when `GET /api/v1/safety/staff/me`
  answers 200, with the role. A 404 hides it with no error UI.
- **Queues** (`app/moderation.tsx` → `queues-screen.tsx`):
  - the server's five lanes, each with its open count, oldest-case age, due-soon (1 h) and past-due counts;
  - Claim next;
  - "Nothing waiting in your queues" when the claim comes back `null`;
  - pull to refresh (`Page` gained an optional `refresh` prop);
  - loading and error states, with Try again.
  - **A 404 on the queues** (grant gone) refreshes Profile, so the row disappears. It also goes back, unless the
    screen is showing "This case is no longer yours".
- **Case** (`app/moderation-case.tsx` → `case-screen.tsx`):
  - severity, and a live countdown to `due_at` that ticks every second and shows "Overdue by …" once past;
  - categories with counts and the reporters' notes;
  - the subject's fields shared beyond the owner, and the avatar from memory only (D-57): the staff read grant from
    the case read goes in an `x-read-grant` header, the bytes become an in-memory data URI shown with
    `cachePolicy="none"`, and the query key carries the account. Sign-out clears the whole query cache (T9-R1), so
    the decoded avatar goes with it;
  - **actions only from `vocab.actions`** (a lead sees hide/unhide, a moderator does not);
  - escalate takes a lane from `vocab.escalate_lanes`, and clear_fields takes fields from `vocab.clearable_fields`;
  - a reason picker from `vocab.reason_codes`, and an optional staff note with a `n/500` counter;
  - Continue, then a confirm step;
  - Release.
  - The claim renews itself halfway to the server's `claim.until` while the screen is open. Leaving without acting
    releases it (a tester finding, see below).
  - Each action sends the case read's `rev` and `subject.profile_rev`.
- **Errors (REQ-151)** (`actionOutcome`):
  - `409 case_changed`, `subject_changed` and `restricted_by_policy` each have their own message, shown next to
    Continue. The case is reloaded, and `keepChoice` keeps the action, reason, lane, fields and note while the server
    still offers them.
  - Any 404 means "This case is no longer yours", and the app returns to the queues.
  - A 422 or any other failure shows a general message.
- **Copy:** 66 new `safety.console.*` keys in English and Hindi, all in `requiredHindi`, with no final `.` or `।`.
  Codes the server sends that have no string show the code itself (`tMaybe`), so the app mirrors no policy list.
- **Contracts:** `api-use.json` unchanged. The 7 staff routes stay `unchecked` until T19-C1, and the media read is
  already declared.

## Checks (measured)
- **Mobile `node:test`:** 81 of 81 pass. That is 70 before, plus 11 in `src/features/safety/__tests__/console.test.mjs`:
  - queue formatting and ages;
  - the countdown, including overdue;
  - the error mapping (each 409, 404, 422, 500);
  - keeping the choice;
  - readiness;
  - the action body, using the server revs;
  - the subject view and renew delay;
  - **no mirrored policy codes in the source**;
  - copy in both languages;
  - testIDs and the silent 404 row;
  - release on leave.
- **`tsc --noEmit`:** clean.
- **eslint on `src` and `app`:** 0 errors. The 2 warnings are in the vendored `src/flags/vendor/noble-ed25519.ts`,
  which existed before.
- **Backend suite (run once at the end):** `960 passed, 6 skipped` (1052 s). I restored the `measure.json` files the suite
  rewrote.

## Shown on the Expo web preview (real screenshots, 390×844, this folder)
| # | File | What (each measured from the DOM text in the run log) |
|---|------|------|
| 1 | `01-en-profile-non-staff.jpg` | A signed-in non-staff Profile: no Moderation row (count 0) |
| 2 | `02-en-profile-staff-row.jpg` | After the documented lead grant: Moderation row, role Lead |
| 3 | `03-en-queues.jpg` | Five queues L–S3; S2 "2 open", "Oldest: 2 min", due soon and past due counts |
| 4 | `04-en-case-countdown.jpg` | S2, "Due in 1d 11:57:48" (ticked 51 → 49 in 2 s), 2 categories, 2 notes, subject fields and avatar |
| 5 | `06-en-reason-picker.jpg` | Hide profile + Harassment picked from the server's 13 codes, a note at 38/500 |
| 6 | `07-en-confirm.jpg` | The confirm step: the action and "Reason: Harassment" |
| 7 | `08-en-409-subject-changed.jpg` | The subject edited their profile, then Confirm: the message shows, and Hide profile, Harassment and the note are kept |
| 8 | `09-en-409-case-changed.jpg` | A third report attached (case rev 2 → 3), then Confirm: the case_changed message |
| 9 | `10-en-409-restricted.jpg` | Unhide profile while the subject is closing: the restricted message |
| 10 | `11-en-queues-after-action.jpg` | Hide confirmed: the case left the queue (S2 2 → 1) |
| 11 | `12-hi-profile-non-staff.jpg` | Hindi, non-staff: no row |
| 12 | `13-hi-profile-staff-row.jpg` | Hindi: मॉडरेशन row |
| 13 | `14-hi-queues.jpg` | Hindi queues ("2 खुले", "सबसे पुराना: 4 मिनट") |
| 14 | `15-hi-case-countdown.jpg` | Hindi case, "1d 11:55:24 में देय", with avatar |
| 15 | `16-hi-reason-picker.jpg` | Hindi reason picker and a Hindi note |
| 16 | `17-hi-confirm.jpg` | Hindi confirm |
| 17 | `18-hi-409-subject-changed.jpg` | सदस्य ने अपनी प्रोफ़ाइल बदली है… |
| 18 | `19-hi-409-case-changed.jpg` | आपके देखते समय यह केस बदल गया… |
| 19 | `20-hi-409-restricted.jpg` | इसे अभी वापस नहीं किया जा सकता… |
| 20 | `21-hi-queues-after-action.jpg` | Hindi queues after the hide |
| 21 | `22-en-nothing-waiting.jpg` | Queues empty, Claim next: "Nothing waiting in your queues" |
| 22 | `23-hi-nothing-waiting.jpg` | आपकी कतारों में कुछ भी इंतज़ार में नहीं है |

- **About screenshots 08–10:** they come from the second run, after I moved the conflict message next to Continue so
  it shows beside the kept reason. The first run had it at the top of the page. Both runs showed all three messages
  and the reload.
- **Screenshot 5 dropped:** `05-…` was a duplicate of 4 (the subject was already visible), so I deleted it.

## Seeding and cleanup (measured)
- **Accounts:** 1 lead account (made with `resolve_or_create`, then signed in through the UI). 3 subjects with a
  profile and a JPEG avatar, all through the real API (PATCH profile, storage reserve, PUT and attach). 5 reporters
  as `devhelp` sessions.
- **Real API actions:**
  - reports, the subject edit, the account-deletion request (closing) and the extra report that bumps the case rev;
  - the staff grant and revoke through `python -m modules.safety.ops staff ...`, as documented.
- **Email codes used: 2**, from the operator sink: one sign-in in English, one in Hindi. The code request itself was
  answered with a fake response in Playwright. No code appears in any log or output.
- **Cleanup** (`/tmp/lean/seed.py cleanup`, after `revoke`):
  - 9 accounts deleted;
  - 9 reports, 3 cases, 9 case versions, 3 decisions, 3 hidden rows, 12 access rows, 4 deletion requests,
    6 storage assets, 3 grants and 3 profiles removed.
  - The testers cleaned up their own 8 + 8 accounts the same way.
- **Preview afterwards:** staff list `[]`, all safety collections 0, open DLQ 0, no worker paused, scopes `{}`.
- **Not removed (inferred):** the avatar bytes in object storage. Only their records are gone.

## Tester
**iteration_23** found 2 issues; both are fixed and passed in **iteration_24**.
- **Issue 1:** revoking the grant mid-case went silently to Profile with no "no longer yours" message.
  - **Fixed:** the queues screen stays and shows the message, and the Profile row disappears.
- **Issue 2:** leaving a case without Release kept the claim for 15 minutes, so Claim next said "Nothing waiting".
  - **Fixed:** leaving the case screen releases the claim (not after an action, a release or a lost case).
  - **Also:** Release now shows in the case error state too.

**Review note, addressed:** the release-on-leave hook now depends only on the case id (account and client held in a
ref), so it can't fire while the screen stays open.

**Not tested live:**
- The 7.5-minute auto-renew. It is covered by the `renewDelay` test only.
- Pull to refresh. Web can't do the gesture, so it was checked in code.

**Server note, out of scope here:** a claim survives its holder's grant revoke until it expires. That is backend
behaviour.
