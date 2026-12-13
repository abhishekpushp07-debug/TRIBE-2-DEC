# P001-A.LINT 1a (D-200; specs/P001-A.LINT/spec.md R1-R4): `make lint` runs every check on one own-file list, each
# tool from node_modules/.bin or .venv-lint with its config passed by path (M13); `make lint-tools` installs the pinned
# tools once per checkout and does nothing while both locks' stamps match. 1a1: TS and JS with the shared scope;
# 1a2: the Python and shell tools and budget.sh (M14); 1b: the hooks path and the preflight.
SHELL := /bin/bash
L := scripts/lint
BIN := node_modules/.bin
PY := .venv-lint/bin
BASE ?= $(shell git merge-base HEAD tribe 2>/dev/null || echo HEAD)
# skip.txt must exist, so a missing list never empties the scope (fail closed).
$(if $(wildcard $(L)/skip.txt),,$(error $(L)/skip.txt is missing: run bash $(L)/skip.sh))
# The own-file list, once (M4): lintable tracked files, minus skip.txt's lines, minus the planted folder and dist/.
OWN := $(shell git ls-files -- '*.ts' '*.mts' '*.cts' '*.js' '*.mjs' '*.cjs' '*.py' '*.sh' \
  | grep -v -E '^scripts/test/lint/planted/|(^|/)dist/' \
  | awk 'FILENAME == ARGV[1] { s[$$1] = 1; next } \
    { for (p in s) if ($$0 == p || (p ~ /\/$$/ && index($$0, p) == 1)) next; print }' $(L)/skip.txt -)
TSJS := $(filter %.ts %.mts %.cts %.js %.mjs %.cjs,$(OWN))
PYF := $(filter %.py,$(OWN))
SHF := $(filter %.sh,$(OWN))
# Own JavaScript added since BASE (choice 6): only test code (*.test.mjs, scripts/test/) and the ESLint config stay JS.
ADDED := $(shell git diff --cached --name-only --diff-filter=A $(BASE) -- '*.js' '*.mjs' '*.cjs')
NEWJS := $(filter-out %.test.mjs scripts/test/%.mjs $(L)/eslint.config.mjs,$(filter $(OWN),$(ADDED)))

.PHONY: lint lint-tools
lint:
	@mkdir -p .lint; rc=0; \
	for f in $(NEWJS); do rc=1; echo "$$f: new own JavaScript (D-200 choice 6). Fix: write it as .ts," \
	  "which Node runs by type stripping; only *.test.mjs tests stay .mjs."; done; \
	for f in $$(git ls-files '*eslint-suppressions.json'); do rc=1; echo "$$f: ESLint bulk suppressions are" \
	  "not read (choice 7). Fix: delete it; a file failing at the base has a skip.txt line instead."; done; \
	bash $(L)/budget.sh $(OWN) || rc=1; \
	if [[ -n "$(strip $(TSJS))" ]]; then \
	  { printf '{"extends":"../$(L)/tsconfig.json","files":['; printf '"../%s",' $(TSJS) | sed 's/,$$//'; \
	    echo ']}'; } > .lint/tsconfig.json; \
	  echo '{}' > .lint/none.json; $(BIN)/tsc -p .lint/tsconfig.json --pretty false || rc=1; \
	  LINT_TSCONFIG=.lint/tsconfig.json $(BIN)/eslint -c $(L)/eslint.config.mjs -f ./$(L)/agent-format.ts \
	    --max-warnings 0 --no-warn-ignored --suppressions-location .lint/none.json $(TSJS) || rc=1; \
	  $(BIN)/prettier --check --config $(L)/prettier.json --ignore-path $(L)/prettierignore \
	    --no-editorconfig --log-level warn $(TSJS) || rc=1; \
	fi; \
	if [[ -n "$(strip $(PYF))" ]]; then \
	  $(PY)/ruff check --no-cache --ignore-noqa --config $(L)/ruff.toml --output-format concise $(PYF) || rc=1; \
	  $(PY)/ruff format --no-cache --config $(L)/ruff.toml --check $(PYF) || rc=1; \
	  $(PY)/mypy --config-file $(L)/mypy.ini $(PYF) || rc=1; \
	fi; \
	if [[ -n "$(strip $(SHF))" ]]; then \
	  $(PY)/shellcheck --rcfile $(L)/shellcheckrc -f gcc $(SHF) || rc=1; \
	  $(PY)/shfmt -d -i 2 $(SHF) || rc=1; \
	fi; \
	$(BIN)/jscpd -c $(L)/jscpd.json $(OWN) || rc=1; \
	exit $$rc

lint-tools:
	@mkdir -p .lint
	@if ! cmp -s <(sha256sum package-lock.json) .lint/npm.stamp; then \
	  if [[ -L node_modules ]]; then rm node_modules; fi; \
	  npm ci --no-audit --no-fund --loglevel=error && sha256sum package-lock.json > .lint/npm.stamp; fi
	@if ! cmp -s <(sha256sum $(L)/requirements.txt) .lint/pip.stamp; then \
	  python3 -m venv --clear .venv-lint && $(PY)/pip install -q --disable-pip-version-check \
	    --require-hashes -r $(L)/requirements.txt && sha256sum $(L)/requirements.txt > .lint/pip.stamp; fi
