# Freeze · T10-R2

- **Baseline commit:** `df5ad36a51917ea796ce1b584b549f9a0afab7d1`
- **Frozen:** 2026-12-04T06:33:11Z

## Owned files
- `backend/modules/identity/sessions.py`
- `backend/tests/*`
- `docs/*`

## Dependencies
- (none)

## Shared contracts touched
- `D-39 item 7: at POST /auth/session an existing account whose age_state reads as anything but AGE_DECLARED gets the new-account 409 needs_age_confirmation; age_confirmed true sets AGE_DECLARED (only age_state moves); false gives the 403 under-18 answer, spends the ticket, never deletes the account; existing sessions untouched`
- email verify and Google exchange only return tickets: all completions go through start_session

## Acceptance checks
- `tests/test_t10_r2_age_reconfirm.py`
- identity, T8, T9 suites + harness

## Rulings
- (none)

```json freeze
{
 "baseline": "df5ad36a51917ea796ce1b584b549f9a0afab7d1",
 "checks": [
  "tests/test_t10_r2_age_reconfirm.py",
  "identity, T8, T9 suites + harness"
 ],
 "contracts": [
  "D-39 item 7: at POST /auth/session an existing account whose age_state reads as anything but AGE_DECLARED gets the new-account 409 needs_age_confirmation; age_confirmed true sets AGE_DECLARED (only age_state moves); false gives the 403 under-18 answer, spends the ticket, never deletes the account; existing sessions untouched",
  "email verify and Google exchange only return tickets: all completions go through start_session"
 ],
 "created_utc": "2026-12-04T06:33:11Z",
 "depends": [],
 "owns": [
  "backend/modules/identity/sessions.py",
  "backend/tests/*",
  "docs/*"
 ],
 "pocket": "T10-R2",
 "rulings": []
}
```
