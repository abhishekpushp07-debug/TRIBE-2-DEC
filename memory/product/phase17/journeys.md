# Tribe 17 — Journeys

## P1 · Policy and audience (backend)
- **JRN-65** (P1)
  - steps: The owner sets display_name with Campus and headline with Owner, then reads their own profile.
  - expected:
    - The values are saved.
    - `profile_rev` goes up.
    - `profile.changed` (IDs only) appears in the outbox.
- **JRN-66** (P1, race)
  - steps: Two edits are sent with the same `profile_rev`.
  - expected:
    - One succeeds.
    - The other gets 409 `profile_conflict`.
- **JRN-67** (P1)
  - steps: Set a field to Public without eligibility, then without assent.
  - expected: Both are refused with a clear problem code.
- **JRN-68** (P1)
  - steps: Run the 13-role actor matrix for each field and audience, using fixture providers.
  - expected:
    - Every decision matches the lattice.
    - There are 0 false allows (Q-1).
    - The CI gate fails on a fixture that compares audiences outside `policy`.

## P2 · Card (backend and Expo)
- **JRN-69** (P2, race)
  - steps: A guest reads a card that has a Public display_name. The owner then narrows it to Owner, and the guest revalidates with the old ETag.
  - expected:
    - The guest gets the narrowed card.
    - The hidden field is never served (Q-2).
- **JRN-70** (P2, race)
  - steps: Request the card of an unknown handle, a fully hidden profile, a muted or blocked user (fixture relationship provider), and a closed account.
  - expected: All return byte-identical "unavailable" answers (Q-3).
- **JRN-71** (P2, Expo)
  - steps: Sign in, then open Profile → Edit profile. Change the name and the headline audience, and save.
  - expected:
    - The change is saved.
    - The audience picker shows Owner, Campus ("after verification") and Public (with a confirm).
    - English and Hindi labels are shown.
- **JRN-72** (P2, Expo)
  - steps: Open Profile → Preview my card.
  - expected: The card is shown as a guest would see it and as a campus member would see it, exactly matching the server answer.
- **JRN-73** (P2, Expo, race)
  - steps: Edit on two devices.
  - expected: The second save shows a reload prompt, and nothing is lost silently.

## P3 · Avatar (backend and Expo)
- **JRN-74** (P3, Expo)
  - steps: Pick an image, upload it, and see the new avatar on Profile and in Preview my card.
  - expected:
    - The served avatar is the sanitised variant, at most 1024 px, with no metadata (Q-4).
    - The old avatar is revoked after the swap.
- **JRN-75** (P3, race)
  - steps: Submit an image that fails validation (corrupt, too large, or a disguised type) after submit.
  - expected:
    - The prior avatar stays readable.
    - Nothing new becomes public.
    - The app shows an error (Q-5).
- **JRN-76** (P3)
  - steps: Narrow the avatar audience to Owner.
  - expected:
    - A guest's read grant is refused.
    - The owner still sees it.
- **JRN-77** (P3, Expo)
  - steps: Sign out, then sign in as another user.
  - expected:
    - No previous user's avatar image is shown, even briefly.
    - The cache is memory-only.

## Regression
- **JRN-78** (regression)
  - steps: Run all suites, both gates, the harness and the Expo smoke test.
  - expected:
    - All pass.
    - Sign-in, Devices, Sign-in methods and the T12 banners are unchanged.
