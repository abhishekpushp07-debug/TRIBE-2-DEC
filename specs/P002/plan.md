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
