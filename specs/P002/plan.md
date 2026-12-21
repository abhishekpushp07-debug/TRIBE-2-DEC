# P002 · A.E plan

- Use lean-context, the builder checklist and D-233 lane 2. L1, cap $50 per plan 05.
- Sources are memory/product/try/P002/requirement.md, D-183, D-194 and D-229.
- Keep the existing thin Nest controller, pool and problem sender. No new provider.
- Use the built module over loopback with an isolated pool mock for malformed results.
- Keep the existing real database and unavailable-server checks as independent evidence.
- Run targeted tests, mutation checks, full harness and API, lint, scans and gate.
- P001-A must close before the unit merges. Track the remaining P002 work separately.

## A.Q · Ingress
Use the existing registry and Express trust proxy setting (L1, $28 cap). Reject
test identities before session resolution. Preserve the default and check each
boundary in the built API. Defer provider-specific hop counts to live evidence.

## A.Q · API database identity and transport
Check the API binding in the existing pool initializer before listening.
Keep CA_CERT in the configuration registry. Verify the built API against
a disposable local database and inspect remote pool options without connecting.
Use the existing readiness harness with an explicitly initialized test pool.

The installed pg 8.23.1 merges the parsed connection string over explicit
options (lib/connection-parameters.js, lines 57–60). pg-connection-string
2.14.1 creates its own ssl object for sslmode=require (index.js, lines 77–79
and 139–150). With explicit fields, pg keeps host and sets SNI for DNS names
(lib/connection.js, lines 97–126). Live certificate and login verification
belong to A.Y.

## A.Q · Standalone migration connection

Place the dependency-free parser inside the API source tree. A leaf package
declares ES modules for Node 24's direct TypeScript import, while the existing
API build emits CommonJS into dist. Use a test-only preload in separate CLI
processes to inspect pg.Client inputs without network access. Exercise the
existing C runner tests on disposable PostgreSQL databases for the real path.

The migration job must include the source parser and its leaf package manifest.
Use Node 24.22.3 for the direct import. Keep both files in any later image or
source filter, including the test that starts the CLI before compiling the API.
