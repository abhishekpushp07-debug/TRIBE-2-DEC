# Dependency approval: zod

| Field | Value |
|---|---|
| Version (pinned, exact) | `4.6.7` |
| Licence | MIT (from `npm view zod license`) |
| Used by | packages/validators (shared with the Expo app; proven to bundle with Metro) |
| Exit path | Validators are wrapped by `validate()` returning `{path, code}` issues; another schema library only changes packages/validators. |
| Approved | P002, mobile_dev under E3 delegation, 2026-12-07 |
