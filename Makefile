# P002 (REQ-1123) + P003: one command for typecheck, lint, database lints, unit, isolation, contract and migration checks.
SHELL := /bin/bash
.PHONY: verify install build lint lint-tools gate android-contrast testdb migrations dblint test suite numbers scans contract restore-smoke
# P005: the tests-first gate runs before any test; the suite check, number labels and scanners after them.
verify: install build lint gate android-contrast testdb migrations dblint test suite numbers scans contract
	@echo "verify: OK"
install:
	@npm ci --no-audit --no-fund --loglevel=error
	@cd mobile && yarn install --frozen-lockfile --prefer-offline --silent --non-interactive > /dev/null 2>&1  # P006: the Expo app (its core tests and lints run in verify)
build:
	@npm run -s build
# P001-A.LINT 1a (D-200): `lint` and `lint-tools` (once per checkout) run lint.mk, not included, so its variables stay its own.
.PHONY: android-copy
android-copy:
	@python3 apps/android/tools/screen_copy.py
lint: android-copy
	@$(MAKE) -s -f lint.mk lint
lint-tools:
	@$(MAKE) -s -f lint.mk lint-tools
testdb:
	@sudo bash scripts/pg-install.sh >/dev/null && sudo bash scripts/pg-bootstrap.sh >/dev/null && sudo bash scripts/test-db.sh
# P003 D: up, down, up on a seeded disposable database; any non-empty schema diff fails.
migrations:
	@node db/rehearse.mjs | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s);console.log(JSON.stringify({rehearsal_ok:r.ok,non_empty_diffs:r.non_empty_diffs}));process.exit(r.ok?0:1)})'
# P003 B/L/M/N/Q: roles, policy inventory, naming and types, foreign-key indexes, lock order.
dblint:
	@node db/lint.mjs db | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s);console.log(JSON.stringify({db_lint_ok:r.ok,protected:r.inventory.length,problems:r.problems}));process.exit(r.ok?0:1)})'
	@node db/lint.mjs lock-order $$(find apps/*/src db/migrations -name '*.ts' -o -name '*.sql') >/dev/null
# P005 B: one command per layer; the whole output is kept for the suite check and the log scanner. P001-A.B R8: every layer
# runs, even after one failed, and the recipe fails when any layer failed.
test:
	@mkdir -p .run; set -o pipefail; ( rc=0; npm run -s test:harness || rc=1; npm run -s test:api-unit || rc=1; npm run -s test:mobile-unit || rc=1; npm run -s test:worker || rc=1; npm run -s test:api-integration || rc=1; exit $$rc ) 2>&1 | tee .run/test-output.log | grep -E "^ℹ (tests|pass|fail|skipped|todo)|^✖" | tail -n 40
# P005 B/M (REQ-1409, D-145): every production file changed in this phase has an earlier red log.
gate:
	@node scripts/gate.mjs check
# P006-A.2P. Require the gate even under parallel verify. Direct contrast checks stand alone.
android-contrast: $(if $(filter verify,$(or $(MAKECMDGOALS),verify)),gate)
	@cd apps/android && ./gradlew :app:testDebugUnitTest --tests dev.tribe.app.glass.ContrastTest --tests dev.tribe.app.glass.DirectionTest
# P005 N/V: no failing, skipped, todo or focused tests, no warnings; failing tests by name.
suite:
	@node scripts/suite-check.mjs .run/test-output.log apps packages db scripts
# P005 K: every number with a unit in a report from P005 on is labelled measured, inferred or guessed.
numbers:
	@node scripts/numbers-lint.mjs $$(ls memory/product/try/P0*/report.md | awk -F/ '$$4 >= "P005"')
# P005 J, S, T, U: test doubles policy, tester briefings, log redaction, secrets (plus the scanners' own planted self-tests).
scans:
	@mkdir -p .run  # P001-A.SUITE R6: `make scans` alone, in a fresh checkout (`test` makes .run/ too)
	@node scripts/doubles.mjs > /dev/null
	@node scripts/briefing-check.mjs memory/product/try/tools/TESTER-BRIEFING.md $$(ls memory/product/try/P0*/briefing-*.md 2>/dev/null) > /dev/null
	@node scripts/scan-logs.mjs --allowlist scripts/scan-allowlist.json .run $$(ls -d memory/product/try/P0*/) > /dev/null || node scripts/scan-logs.mjs --allowlist scripts/scan-allowlist.json .run $$(ls -d memory/product/try/P0*/)
	@set -o pipefail; bash scripts/secret-scan.sh --selftest && bash scripts/secret-scan.sh 2>/dev/null | tail -n 1
contract:
	@npm run -s contract:check
# P003 V: dump, restore into a spare database, run the isolation suite there.
restore-smoke:
	@bash scripts/restore-smoke.sh
