# T20 P3b — Expo legal case view and escalation banners (CS-138, REQ-182, REQ-183, JRN-126)

Labels: **[M]** measured, **[I]** inferred, **[G]** guessed.

## What was built (Expo only)
- `mobile/src/features/safety/legal-logic.ts`: pure helpers `legalView`, `escalation`, `queuesBanner`, `legalVocab`, `LEGAL_ACTION`.
- `mobile/src/features/safety/legal-panel.tsx`: inline legal panel on the case screen. It shows the instruction, the authority, the state, the received and due times in IST as the server sends them, a 1 s live countdown, and an inline 50%/80% banner (never an overlay). It also has a "Show the legal reference" button. The button reads evidence with purpose `legal` and keeps the reference in component state only.
- `case-screen.tsx`: renders `LegalPanel` and, for a legal case, passes `legalVocab(data)` to the existing Actions/Confirm flow. Only the instructed action is offered, only while the case is `received`, with no escalation. The existing reason picker and confirm step apply, and 409/404 handling is unchanged.
- `queues-screen.tsx`: an inline `moderation-deadline-banner`, stacked under the existing notice, appears while the server's `queues.L|S0.escalated_p80 > 0`.
- `console-logic.ts`: types only (`escalated_p50/p80`, `due_at_ist`, `legal`).
- `strings.ts`: 15 en+hi keys, all in `requiredHindi`, with no final "." or "।".

## Proofs
- **node:test [M]:** `node --import ./src/flags/__tests__/ts-resolve.mjs --test "src/**/__tests__/*.test.mjs"` gave 98 tests, 98 pass, 0 fail. 6 of them are new in `legal.test.mjs`: legal-field formatting, 50/80 thresholds, the server-flag queues banner, the countdown, legal-lead-only action, and copy/testIDs/in-memory/inline checks.
- **tsc [M]:** `npx tsc --noEmit` gave no output, exit 0. **eslint [M]:** `npx eslint src/features/safety src/i18n` exited 0 with 0 errors.
- **Live preview [M]** (real CLI intake with a received-at in the past, so the real watcher crossed the thresholds):
  - The watcher flags read through the API were L `escalated_p50: 2`, `escalated_p80: 1`.
  - As read by the legal lead, the legal case contained no `reference` field.
  - The non-legal lead's case read gave 404, and its claim-next returned `null` (L is not claimable by it).
  - After the legal-purpose read the reference showed; it was absent from localStorage (keys: flags and csrf only), and after a reload it was gone.
- **Screenshots** (390 px Expo web):
  - `en|hi-01-queues-banner`: the legal lead's queues banner.
  - `en|hi-02-legal-lead-p80-case`: the L case seen by the legal lead, with the 80% banner, instruction, authority, IST received and due times, and countdown.
  - `en|hi-03-legal-lead-instruction-action`: only "Remove photo" is offered [M: 1 action chip].
  - `hi-05-legal-lead-confirm-step`: the confirm step. It was not confirmed, because the synthetic subject has no photo.
  - `en|hi-04-p50-banner`: the 50% banner on the restrict case.
  - `en|hi-06-non-legal-lead-case`: the same case opened by a non-legal lead. The server 404 is handled as on other case screens ("This case is no longer yours") [M: 0 legal panel, 0 actions, 0 reference button]. The 80% queue banner stacks under that notice.
  - `en|hi-07-non-legal-lead-queues-banner`: the non-legal lead's queues banner.

## Seed and cleanup [M]
- **Seed:**
  - 2 staff accounts (legal lead L, non-legal lead N) signed in through the real email API.
  - 2 subjects made with the shared `e1_tests/devhelp` helper, then given a display name through the real `PATCH /api/v1/profile/me`.
  - Grants through `modules.safety.ops staff grant` (L with `--legal`).
  - 2 legal intakes through `modules.safety.ops legal intake`: received 100 min and 150 min before, court/restrict and government/remove_avatar.
  - The legal lead claimed both cases through the API.
- **Email codes:** 3 issued and 2 used. The first request was a probe to a throwaway address that showed the request needs the `x-tribe-app-version` header; that code was never used.
- **Browser session:** the screenshot browser got the real access/refresh tokens as cookies with `SameSite=None`. Host-only Lax cookies were not sent cross-host in the harness. Production cookie code is unchanged.
- **Cleanup:**
  - `legal release` ran on both cases (rc 0) and both grants were revoked (staff list empty).
  - The 4 accounts were deleted with `devhelp.delete_accounts` (0 accounts and 0 profiles left).
  - Every `safety_*` collection is at 0 (2 closed cases and 8 access-audit rows deleted).
  - `storage_holds` 0 (no action was applied, so no legal hold was created), `events_dlq` open 0, pauses untouched.

## Deviations
- **No non-legal-lead case screen:** the server never returns a legal case to a non-legal lead (404), so the "non-legal lead view" is the 404/lost handling, not a case screen without the action [M].
- **Case banners are computed on the device:** the case read carries no escalation flag, so the 50%/80% case banners come from the server's `legal.received_at` → `due_at` (same thresholds as the watcher) [I]. The queues banner uses the server flag [M].
- **Reference is fetched on request:** it is not shown until the legal lead taps "Show the legal reference" (purpose `legal`, memory only).
