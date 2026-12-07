# P002 (REQ-1123): one command for typecheck, lint, unit, contract and migration checks.
SHELL := /bin/bash
.PHONY: verify install build lint test contract migrations testdb
verify: install build lint testdb migrations test contract
	@echo "verify: OK"
install:
	@npm ci --no-audit --no-fund --loglevel=error
build:
	@npm run -s build
lint:
	@npm run -s lint
testdb:
	@sudo bash scripts/pg-bootstrap.sh >/dev/null && sudo bash scripts/test-db.sh
migrations:
	@set -a; . /app/.pgdata-app.env; set +a; DATABASE_URL=$${DATABASE_URL%/*}/tribe_test node db/migrate.mjs check
test:
	@set -o pipefail; set -a; . /app/.pgdata-app.env; set +a; DATABASE_URL=$${DATABASE_URL%/*}/tribe_test npm run -s test 2>&1 | tail -n 12
contract:
	@npm run -s contract:check
