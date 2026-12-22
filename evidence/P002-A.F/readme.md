# Readiness contract

P002-A.F ran against the compiled Nest controller and the committed document
on Node 24. The public path is GET /api/health. The host's TCP check covers
liveness. A 200 confirms database readiness. A 503 asks for a retry in five
seconds. The Kotlin decoder already required true in both positions. Neither
client changed on regeneration.

    node_modules/.bin/tsc -b apps/api
    npm run -s contract:gen
    git diff --exit-code -- packages/contracts/openapi.json packages/contracts/src
    npm run -s contract:check
    node scripts/suite.mjs --dir packages/contracts/test --no-build
    node --test --test-reporter=spec packages/contracts/scripts/check.test.mjs scripts/test/p002-health.test.mjs

The staged contract regenerated without a diff and the drift list was empty.
drift.log records the seven client and readiness cases. replies.log covers
the existing three contract checks and five HTTP cases with controlled
PostgreSQL results. No live app or production database was contacted.

The drift guard inspects the built method and controller metadata. It does
not verify the entire module graph or deployed ingress. The D1 comparison,
legacy runtime endpoint removal, stage mutations and review remain open.
