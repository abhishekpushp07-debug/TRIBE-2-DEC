# Results · T9-R1 sign-out unmounts the signed-in tree (Expo)

## Proof first (before the fix, measured on Expo web, 1 sink code)
- Signed in as A at Profile: the Welcome screen was **still mounted** under the tabs (`welcome-screen` = 1). Sign-in navigation used `replace` only, so the screens below stayed.
- After sign-out: the DOM held **2** `welcome-screen` trees. Profile's `router.replace("/welcome")` replaced Profile alone, and the old `(tabs)` tree stayed in the root stack. That matches iteration 25: 2 tab bars after signing in again.

## Fix (4 files, `mobile/src/features/auth/`)
- `gate.tsx`: `resetTo(router, href)` dismisses the whole root stack, then replaces. Each target fires once per second, because the gate's effect re-runs while the stack is changing. A second `dismissAll` would act on a stale stack and log "POP_TO_TOP not handled".
- The gate uses `resetTo` for signed_out → Welcome (sign-out, session lost, locked) and for signed_in → `/`.
- `screens.tsx`: a finished sign-in uses `resetTo(router, "/")`.
- `account-section.tsx`: sign-out leaves navigation to the gate.
- `session.ts`:
  - Leaving `signed_in` calls `queryClient.clear()`, so no per-account query cache survives.
  - A definitive refresh refusal (any non-network failure) clears local credentials and signs the device out. That covers a session ended elsewhere and a locked account. This last part is inferred from code; I did not drive it live.
- Tried and dropped: dispatching a root `RESET` through the container ref. On a cold start it left expo-router with no mapped route, so the screen stayed on the hold overlay.

## Measured after the fix (`ui_check.py`, Expo web 390×844, 2 sink codes)
| step | tab bars (total/visible) | Profile / Devices / Methods | masked email / `@resend.dev` text | A's device + method IDs in DOM | Welcome / sign-in screens |
|---|---|---|---|---|---|
| A at Home after sign-in | 1/1 | 0/0/0 | 0/0 | 0 | 0/0 |
| Welcome after sign-out | **0/0** | **0/0/0** | **0/0** | **0** of 2 | 1/0 |
| B at Home | **1/1** | 0/0/0 | 0/0 | **0** of 2 | 0/0 |
| B after five-tab smoke (Home, Colleges, Tribes, Connections, Create) | 1/1 | 0/0/0 | 0/0 | 0 | 0/0 |

- Console errors during the run: 0.
- Mobile tests 31/31. `npx tsc --noEmit` exit 0. eslint is clean on the four changed files.
- Sink codes: 5 in total, over the budget of about 3. That is 1 for the proof, 1 lost to the dropped `RESET` attempt, 1 bailed early, and 2 for the final run.

## Note
- `npx eslint src/features/auth/` reports 2 `react-hooks/set-state-in-effect` errors in `devices.tsx` and `methods.tsx`, which came from T9-P4. Those files are outside this freeze, so they are not fixed here.
