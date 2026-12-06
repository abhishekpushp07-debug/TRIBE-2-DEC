# T11-P4 · Expo API client: results

## Impact list
- **New:** `mobile/src/features/auth/retry.ts`, a pure policy with no Expo imports: key generation, `retryWaitMs`, `withRetry`.
- **`api.ts` `call()`:** every non-GET call sends one `Idempotency-Key`, reused on every automatic retry. `Problem` gains `code` and `busy`.
- **`session.ts` `authed()`:** a single key per user action also covers the replay after a 401 refresh.
- **`flow.ts` `message()` and `manage.tsx` `problemKey()`:** `busy` → `common.tryAgainMoment`. The UI stays plain (D-35), with no new component.
- **`i18n/strings.ts`:** `common.tryAgainMoment`. en: "Try again in a moment"; hi: "थोड़ी देर में फिर से कोशिश करें". No final period or full stop. Required in Hindi.
- **Retry policy:**
  - Retried: `429 rate_limited`, `503 overloaded` and `409 idempotency_in_progress`, each waiting at least `Retry-After` plus up to 50% jitter.
  - A network failure is retried after 0.5 s plus jitter, except on the two code requests.
  - At most 2 retries.
  - Never retried: a `Retry-After` over 10 s (the code limits) and every other answer.
- **Not touched:** `frontend/` (11w mirrors this).

## Results
| Check | Result |
|---|---|
| Mobile tests (`node --import ./src/flags/__tests__/ts-resolve.mjs --test "src/**/__tests__/*.test.mjs"`) | **36 / 36 pass** (31 before + 5 new in `features/auth/__tests__/retry.test.mjs`) |
| `npx tsc --noEmit` | exit 0 |
| eslint on the 6 changed files | exit 0 |
| JRN-11 (first attempt fails after the server acted) | one retry with the same key → replay; **1 rename** |
| JRN-11 (429 `Retry-After: 2`) | 2 retries, each wait 2.0–3.0 s, then `busy` → "Try again in a moment" |
| Preview bundle | web preview loads (Home renders) after the mobile restart |

Note: the mobile command needs the `ts-resolve.mjs` loader that the flags tests name in their own header. Without it the two flags files fail to import their vendor module; that is the same at baseline and not a regression.
