# Dependency approval: @nestjs/common

| Field | Value |
|---|---|
| Version (pinned, exact) | `11.2.12` |
| Licence | MIT (from `npm view @nestjs/common license`) |
| Used by | apps/api (the HTTP framework fixed by the books) |
| Exit path | Stack-fixed (ED03 p036). Controllers are thin; guards, errors and logs live in plain Express middleware (`apps/api/src/http.ts`), so a framework swap touches only the controllers. |
| Approved | P002, mobile_dev under E3 delegation, 2026-12-07 |
