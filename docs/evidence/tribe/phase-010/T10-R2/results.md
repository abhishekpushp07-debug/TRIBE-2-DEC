# Results · T10-R2 · existing accounts confirm 18+ again (D-39 item 7)

## Impact list
- `backend/modules/identity/sessions.py`, `start_session` only. After the ticket, provider and lock checks, an existing account whose `age_state` is not `AGE_DECLARED` is handled like a new account:
  - no answer → **409** `needs_age_confirmation: true`, the same response the apps already handle (mobile `flow.ts:45`, web `flow.js:42`);
  - `age_confirmed: true` → `age_state` is set to `AGE_DECLARED`, a field-level `$set` checked by the enum registry. Only `age_state` moves (no `security_version`, `identities_version` or `schema_v` change). Then the session is issued;
  - `age_confirmed: false` → **403**, the under-18 message, `under_18: true`, and the ticket is spent. **The account is never deleted** and no session is issued.
  - The event is logged as `field=age_state value=<state> confirmed=<answer>`, never with user data.
- This covers an explicit `AGE_UNCONFIRMED` and any unknown value, which the enum registry reads as `AGE_UNCONFIRMED` (REQ-18).
- Email verify and Google exchange only return tickets. Every sign-in completion goes through `start_session`, so neither is changed.
  - Their `needs_age_confirmation` hint still says false for a known account. The 409 at session start then shows the 18+ screen.
- A locked account keeps its lock message first (the lock check runs before the age check), so no age write happens for a locked account.
- Existing sessions are untouched: there is no forced sign-out.
- `backend/tests/test_t10_r2_age_reconfirm.py`.

## Measured
| check | result |
|---|---|
| `tests/test_t10_r2_age_reconfirm.py` (+ P4) | 11 passed |
| Unknown (`TEEN_VERIFIED`) and `AGE_UNCONFIRMED` | 409 `needs_age_confirmation`. The same ticket with `age_confirmed: true` gives a session on the same account. Afterwards `age_state` is AGE_DECLARED, `security_version` stays 2 and `identities_version` stays 3. The log names the field and value only |
| Declining | 403 `under_18`; the ticket is spent; the account still exists with its age unchanged; 0 new sessions; the account's earlier session still authenticates |
| Confirmed accounts | no prompt; a session is issued directly |
| Live on preview (`live_probe.json`, devhelp-style tickets, 0 sink codes) | no answer 409 → declined 403 → account kept → confirmed 200 on the same account → AGE_DECLARED with versions unchanged → next sign-in 200 with no prompt |
| Regressions (`/tmp/t10/r2`) | harness read-only exit 0; identity 37; flags 41; release 47; T8 C2 and C3x 26; T9 25; T10 43 — all passed |
