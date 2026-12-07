# P002 (REQ-1123) + P003: one command for typecheck, lint, database lints, unit, isolation, contract and migration checks.
SHELL := /bin/bash
.PHONY: verify install build lint testdb migrations dblint test contract restore-smoke
verify: install build lint testdb migrations dblint test contract
	@echo "verify: OK"
install:
	@npm ci --no-audit --no-fund --loglevel=error
build:
	@npm run -s build
lint:
	@npm run -s lint
testdb:
	@sudo bash scripts/pg-bootstrap.sh >/dev/null && sudo bash scripts/test-db.sh
# P003 D: up, down, up on a seeded disposable database; any non-empty schema diff fails.
migrations:
	@node db/rehearse.mjs | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s);console.log(JSON.stringify({rehearsal_ok:r.ok,non_empty_diffs:r.non_empty_diffs}));process.exit(r.ok?0:1)})'
# P003 B/L/M/N/Q: roles, policy inventory, naming and types, foreign-key indexes, lock order.
dblint:
	@node db/lint.mjs db | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s);console.log(JSON.stringify({db_lint_ok:r.ok,protected:r.inventory.length,problems:r.problems}));process.exit(r.ok?0:1)})'
	@node db/lint.mjs lock-order $$(find apps/*/src db/migrations -name '*.ts' -o -name '*.sql') >/dev/null
test:
	@set -o pipefail; npm run -s test 2>&1 | tail -n 12
contract:
	@npm run -s contract:check
# P003 V: dump, restore into a spare database, run the isolation suite there.
restore-smoke:
	@bash scripts/restore-smoke.sh
