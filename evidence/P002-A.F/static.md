# P002-A.F · Offline contract (D-184)

GET /api/openapi.json returned 200 before this change. It now returns
the ordinary 404 NOT_FOUND problem. The runtime module has no import of
the schema generator. The committed document matches all 11 application
routes reported by the fixture. Test-only routes are excluded from both
the count and contract. The rate-limit and proxy cases use a local test
stats handler without adding a new production endpoint.

Build apps/api, run `npm run contract:gen` and `npm run contract:check`.
The generated TypeScript file is mirrored to the existing mobile client.
Only getOpenApi disappeared. A deep comparison against the previous
contract with that path removed found no other change. A second generation
left no unstaged diff in packages/contracts. Neither Kotlin file changed.

The [focused checks](static.log) used the existing PostgreSQL 18 disposable
template and loopback HTTP. They cover the route comparison, the two cases
that needed a different request target and the app copy of the TypeScript
client. The legacy preview and rollback commands still address the old
platform. The schema-source decision and independent review are open.

The repository gate identified that the database guard receipt was tied
to the previous version of api.test.ts. Replaying just that bound list
with the new file caught all 12 cases. See the refreshed
[receipt](../P002-A.Q.mut-database/mutations.json).
