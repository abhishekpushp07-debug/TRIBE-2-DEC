# T11-R1 · campus sign-in ceiling: results

## Change
- `identity/email_otp.py`: `MAX_PER_IP` goes from 20 to **300** code requests per hour, with the docstring updated.
- The key is the right-most trusted hop (`platform_api.client_ip`, from T11-P3).
- `MAX_PER_EMAIL` (5/h) and `MAX_WRONG` (5) are unchanged.
- `memory/test_credentials.md` copy now says 300 per network address per hour.
- `modules/identity/tests/test_email_otp.py` uses the constant instead of the literal 20.

## Results
| Check | Result |
|---|---|
| `tests/test_t11_r1_campus_ceiling.py` (fake provider, no mail sent) | 1 passed. 300 distinct addresses behind one trusted hop (with varying spoofed first hops) are **all accepted**. The **301st → 429** + `Retry-After: 3600` (problem). One address 6 times → 5 × 200, then 429 (per-address limit unchanged) |
| T11 + Tribe 8 (identity, one-404, no-oracle) + Tribe 9 suites | 105 passed |

## Ruling 1 (recorded in T11-P2 `results.md`)
The Tribe 9 cursor sunset stays `2027-01-31` UTC, because Tribe 9 cursors exist only on preview.
