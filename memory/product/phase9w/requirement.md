# Tribe 9w — Web mirror of Tribe 9

- **Phase version:** phase-9w
- **Overall goal:** The web app (`/app/frontend`) gets the Tribe 9 account features already built and verified in Expo, against the same backend:
  - the web session survives a reload;
  - Devices;
  - Sign-in methods with a backup email;
  - the locked message;
  - a clean sign-out.
- **Decisions:** D-31 (web mirror after each mobile phase), D-35 (functionality first, plain UI), D-36 (Tribe 9 choices).
- **Mirrors:** `phase9/requirement.md` (REQ-1, 2 and 26–29), `phase9/journeys.md`, the Expo screens `mobile/app/devices.tsx` and `mobile/app/sign-in-methods.tsx`, the logic in `mobile/src/features/auth/`, and the T9-R1 sign-out reset.
- **Backend contract for the reload:** `docs/evidence/tribe/phase-009/p0-web-reload.md`. Do not change the backend.

## Functional requirements
- REQ-1 [unwanted] If the access cookie has expired and the refresh cookie is valid when the page loads or reloads, then the system shall restore the session through the documented refresh call, and keep the fresh CSRF token in memory, without showing Welcome.
- REQ-2 [event] When a signed-in person opens Profile, the system shall show "Devices" and "Sign-in methods" rows, each only while its flag (`identity.devices`, `identity.backup_email`) is on.
- REQ-3 [event] When Devices opens, the system shall show "This device" at the top, the other devices with label and activity band, rename, "End" per device, and "Sign out all other devices". The words are the same as in Expo.
- REQ-4 [event] When Sign-in methods opens, the system shall show the methods masked, "Add backup email" (email, then code) and "Remove" where allowed. The words and the error messages are the same as in Expo.
- REQ-5 [event] When a sign-in proves control of a locked account, the system shall show Expo's locked message and create no session.
- REQ-6 [event] When the person signs out, or the session is lost or locked, the system shall return to Welcome with nothing of the previous account left in the DOM or in in-memory caches.
- REQ-7 [always] The system shall keep these unchanged:
  - the 8w shell (tabs, side rail, Create sheet), tokens, a11y (axe 0 serious or critical) and keyboard behaviour;
  - no token in Web Storage;
  - English and Hindi from the generated shared strings.
- REQ-8 [always] The system shall change only `/app/frontend/` (regenerating `frontend/src/generated/` with the existing generator), `docs/evidence/web/phase-9w/` and `/app/memory/web/`.

## Quality requirements
```
Q-1  Tag: Parity.Copy
     Scale: count of user-visible strings on the new web screens that differ from Expo
     Meter: string and DOM compare of web vs Expo screens
     Must: 0
     Plan: 0
Q-2  Tag: Privacy.Storage
     Scale: count of tokens, codes or session values in localStorage, sessionStorage or document.cookie readable by JS
     Meter: storage scan during every journey
     Must: 0
     Plan: 0
Q-3  Tag: A11y
     Scale: axe serious + critical violations on Profile, Devices and Sign-in methods, light and dark
     Meter: axe-core
     Must: 0
     Plan: 0
```
