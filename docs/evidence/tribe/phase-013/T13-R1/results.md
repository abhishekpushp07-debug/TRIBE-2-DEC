# T13-R1 results

## Change
- `identity/email_otp.py`: the provider-failure warning is now
  `code email not sent: attempt=<identity_otp_requests ObjectId> error=<outcome>`, for example
  `error=error:RuntimeError`. There is no address fragment, no first letter and no domain.
- The sweep checked every log call in `modules/identity`, `modules/integrations` and `modules/platform_events`.
  - One more hit: `identity/google.py` logged `mask_email(email)` when an exchange finished. It now logs
    `google exchange finished: ticket=<12 hex of the ticket's stored HMAC id>`.
  - Every other call logs outcomes, provider keys, stats or error classes only. `mask_email` is unchanged, as are
    the two API fields that show the holder's own masked address (`display`, `email_masked`).

## Tests: `tests/test_t13_r1_no_address_in_logs.py`, 3 / 3
| Test | What it checks |
|---|---|
| Failed code email | A real request through the app with the fake provider down: every log line at INFO has no `@`. There is exactly one warning (`attempt=…`, `error=error:RuntimeError`), and neither the local part nor the domain appears. |
| Google exchange | A finished exchange: no `@`, name or domain in the logs |
| Static | No log call in those modules passes an email, a masked email, or a format string with `@` |

On the previous code all 3 fail: the code was stashed, the tests run, then the code restored.

## Freeze check
| Check | Result |
|---|---|
| Full backend suite | **628 passed**, 4 skipped, 0 failed |
| Mobile tests / `tsc` / eslint (`app`, `src` without vendor) | 40 / 40, exit 0, exit 0 |
| Contract `gate()` | 0 findings |
| `harness --profile read-only` | exit 0 |
| `routes_digest` | unchanged, `sha256:640c1631…787fed` |
