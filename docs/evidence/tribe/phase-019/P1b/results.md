# Tribe 19 · P1b: report a profile, Expo (CS-133; REQ-119, REQ-126, REQ-131; JRN-97; D-63)

## Built
- **Report sheet** (`src/features/safety/report-sheet.tsx`):
  - the nine member categories, as one selectable list;
  - an optional note with a live counter `n/500`, counted like the server (NFC, trimmed, code points);
  - Submit is disabled until a category is picked, and while the note is over 500;
  - Submit sends `POST /api/v1/reports` through the existing auth client (one Idempotency-Key per Submit);
  - on success it shows "Thanks. We got your report" and "Reference" with the receipt's last 8 characters;
  - refusals show neutral copy: yourself, the limit, the note, or a retryable failure.
- **Entry points:**
  - **Member card** `/u/[handle]`: More → Report. More now always shows, because reporting is always on (D-63),
    and it is hidden while the sheet is open.
  - **Blocked accounts:** a Report button on each row opens the sheet under that row (REQ-131).
- **Profile → My reports** (`app/my-reports.tsx`, row `profile-my-reports-row`):
  - each receipt shows its status (Received, In review or Reviewed), its reference and the date, and nothing about
    who was reported or the outcome;
  - it has loading, empty, error (with Try again) and Show more states, and pages through the signed cursor.
- **Strings:** 29 keys in English and Hindi, all in `requiredHindi`, with no final `.` or `।`.
- **Contract:** the two T19 routes are in mobile `api-use.json` under `unchecked`, because N-1 is T18-C1.

## Shown on the Expo web preview (real screenshots, 390×844)
| # | File | What |
|---|------|------|
| 1 | `1-en-report-sheet-categories.jpg` | More → Report: the nine categories, the note and `0/500` |
| 2 | `2-en-category-note-counter.jpg` | harassment picked, a note typed, the counter at `52/500` |
| 3 | `3-en-thanks-receipt.jpg` | "Thanks. We got your report" and Reference (DOM-asserted) |
| 4 | `4-en-blocked-row-report.jpg` | Blocked accounts → Report on a row, spam picked |
| 5 | `5-en-blocked-row-thanks.jpg` | the thanks from the blocked row |
| 6 | `6-en-my-reports.jpg` | My reports: both receipts, Received, with the date |
| 7 | `7-hi-report-sheet-counter.jpg` | Hindi sheet, impersonation picked, a Hindi note at `29/500` |
| 8 | `8-hi-thanks-receipt.jpg` | "धन्यवाद। हमें आपकी रिपोर्ट मिल गई है" and संदर्भ |
| 9 | `9-hi-blocked-row-report.jpg` | Hindi blocked-row report sheet |
| 10 | `10-hi-my-reports.jpg` | Hindi My reports: three receipts, मिल गई |

- **Demo accounts:**
  - Reporter A: a synthetic sink address, signed in twice, once in English and once in Hindi.
  - B and C: made with `e1_tests/devhelp` and no codes. A blocked C through the API.
  - Preview has no campus membership, so B's card shows "This card isn't available". That is the neutral state,
    and More → Report still works (the report is stored unresolved).
- **Sink codes used: 2.** The code request was answered with a fake response in Playwright.
- **Cleanup:** all 3 accounts were deleted with `devhelp.delete_accounts`. The tester's 3 accounts were deleted the
  same way. The reports those synthetic accounts filed were removed from `safety_reports`, which now holds 0.
- **Tester** (`test_reports/iteration_17.json`) used 1 code and passed everything: the empty and error states, Show
  more over 3 pages, the self refusal, the 501-character limit, dedupe returning the same receipt, Hindi, and the
  testIDs. It noted two small issues:
  - the More menu could show alongside an open sheet (fixed: More is hidden while the sheet is open);
  - the handle is cut off on a blocked row at 390 px (kept: the row now holds two buttons).

## Checks
- **Mobile:** tests **70/70** (63 before, plus 7 new in `src/features/safety/__tests__/logic.test.mjs`); `tsc`
  clean; `eslint` 0 errors (2 warnings, both in the vendored `noble-ed25519.ts`).
- **Backend:** unchanged since P1a. See `../P1a/results.md`.
