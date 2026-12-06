# Web iteration 2 (phase-9w): web mirror of Tribe 9 (account features)

## What was built (mobile at f28ff98; backend unchanged)
- **9w-1 `f2d1522`:** `node scripts/gen-shared.mjs` regenerated `src/generated/strings.js` (36 Tribe 9 keys, en + hi). No other generated file changed.
- **9w-2 `94e1d57`:** reload restore (REQ-1, `docs/evidence/tribe/phase-009/p0-web-reload.md`), in `features/auth/session.js`.
  - `/me` 401 on load → one `POST /refresh` (no body, `x-tribe-transport: cookie`; the browser adds Origin; any CSRF still held is sent) → `/me` again.
  - Concurrent 401s share one refresh, and each call refreshes at most once, so there is no loop. If the refresh is refused, Welcome shows.
  - CSRF stays in memory only.
- **9w-3 `2cdc936` + `1a80441`:** Profile rows "Devices" / "Sign-in methods", each shown only while `identity.devices` / `identity.backup_email` is on.
  - Routes `/devices` (`features/auth/devices.jsx`) and `/sign-in-methods` (`features/auth/methods.jsx`).
  - Shared frame `features/auth/manage.jsx` (Page, Group, Small, Loading, TITLE_KEYS, problemKey, useReturnFocus).
  - Behaviour, testIDs and string keys are taken one for one from mobile `devices.tsx`, `methods.tsx`, `manage.tsx` and `account-section.tsx`.
  - Follow-up commit: keyboard focus returns to a control that still exists after End, Sign out others or Remove. Expo has no equivalent, since on native the focus does not drop.
- **9w-4 `caa98b3`:** locked message and clean sign-out (T9-R1).
  - `finish()` maps `problem.locked` to `auth.locked`.
  - A definitive refresh refusal while signed in signs out.
  - `session.onLeave()` resets run when signed-in ends; `flow.js` registers one that clears `flow.email` and `flow.ticket`.
  - Sign-out now relies on the gate alone, as Expo does: the gate unmounts the signed-in tree (hold) and replaces the route with `/welcome`.
- **Test:** `scripts/__tests__/t9.test.mjs` (3 tests; 16 in total). It checks, against Expo:
  - string keys per screen pair;
  - TITLE_KEYS equality;
  - Expo testIDs ⊆ web testIDs.

## Mobile → web decisions
- **CSRF storage:** Expo web keeps CSRF in Web Storage. The web mirror keeps it in memory, since a reload re-issues it via `/me` or `/refresh` (REQ-7, no token in storage).
- **"Reset the router":** a browser cannot drop its history. Instead, signed-out + non-auth route means the gate renders only the hold and replaces the route with `/welcome`. Browser Back therefore lands on Welcome again, with no account values in the DOM (JRN-5 measured).
- **Detecting a lock or lost session:** as Expo, on the next authenticated request, when the refresh is refused. There is no polling or socket.
- **Clearing `flow.email`:** this goes beyond Expo (Expo clears the query cache only). REQ-6 says "nothing in in-memory caches".

## Evidence
- `docs/evidence/web/phase-9w/`: the stepwise harness `run_9w.py <step>`, plus `results/{journeys,a11y,parity}.json` and `screens/`.
- Sessions are shared through `/tmp/tribe9w` (0600; the `cleanup` step deletes it). Hosts come from `../phase-8w/tools/hosts.py` at runtime.
- `ses_`/`acc_` IDs are masked in results.
- Run with `PLAYWRIGHT_BROWSERS_PATH=/pw-browsers /usr/local/bin/python3.11 run_9w.py <step>`.

## Known items / lessons
- **Shared sink:** the operator sink is limited per IP to 20 per hour, shared with the tester. It was full most of the session, so plan code use per step.
- **Refresh rotation:** refresh tokens rotate. Any direct API refresh in a harness must save the storage state afterwards, or the saved session dies on replay.
- **Console noise:** Chromium logs every 4xx `fetch` answer as a console error ("Failed to load resource"). The expected ones are the 401 restore, the 422 invalid rename and the 409 owned address.
