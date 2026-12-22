# P002-A.B · Layout for a single API and a native Android app

22 December 2026 · W0 · Local implementation note for REQ-1101

## Context

The [first layout](../../memory/product/try/P002/layout-adr.md) assumed
a worker service, an Expo consumer and a preview shim. The [register](../../plan/02-decision-register.md)
now assigns one API, a pre-deploy job, one database and a static site
to the preview (D-190, D-229). Android uses Gradle (D-180). The root
development build still includes historical consumers. Shipping all of
them would also ship the wrong application boundary.

## Layout and evidence

| Responsibility | Source | What to check |
|---|---|---|
| Service | [API workspace](../../apps/api/package.json) | The preview compiles the production entry. Test modules stay outside the build. Keep Nest thin and open each book part through its public API (D-183). |
| Traffic | [Preview template](../../.do/app.yaml) | Preserve the API prefix on port 8002. Use the database round trip for readiness. Liveness checks the listening process. |
| Data | [Migration runner](../../db/migrate.mjs) and [migration pairs](../../db/migrations/) | The job alone uses the migration role. The API starts without applying migrations. |
| Static site | [Public root](../../apps/web/public/) | Serve the placeholder at the root. No accounts, files or API traffic belong in that directory. |
| Contract | [OpenAPI](../../packages/contracts/openapi.json) and [Kotlin](../../packages/contracts/src/kotlin/) | Generate from a single schema source. Run the existing contract drift check. Do not serve a runtime schema (D-184). |
| Storage | [Adapter](../../apps/api/src/suppliers/storage.ts) | One supplier boundary per capability. The adjacent part-size helper makes no requests. The phone transfers bytes directly. |
| Android | `apps/android/app` and `apps/android/baselineprofile` in the P006 branch | The shell consumes the generated contract after integration. The comparison launcher stays in debug sources. |

The [preview checks](../../evidence/P002-A.Q/preview.txt) exercise the
template offline. The [Kotlin checks](../../evidence/P002-A.I/readme.md)
cover the initial operation. Neither establishes a live deployment.

## Consequences and recovery

The API still has workspace dependencies on policy and validators.
Move them and the test fixtures under the API as their remaining
consumers retire (D-184). Preserve the current paths until their
replacements compile and the affected tests pass. Do not package the
old worker, issuer, Expo tree or shim with the preview. P002-A.Y owns
the shim cleanup after provider checks. P007 owns the issuer cleanup.
P001-A.S4 owns the archival proof. D-234 limits legacy code reuse.

If a move fails, revert that isolated move, regenerate the contract and
verify its consumers before retrying. Leave applied migrations intact.
Keep deployment manual and the preview template unfilled.
