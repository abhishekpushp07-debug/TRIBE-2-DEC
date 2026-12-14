# P001-A.LINT 1a (D-200; specs/P001-A.LINT/spec.md R1-R4): `make lint` runs every check on one own-file list, each
# tool from node_modules/.bin or .venv-lint with its config passed by path (M13); `make lint-tools` installs the pinned
# tools once per checkout and does nothing while both locks' stamps match. 1a1: TS and JS with the shared scope;
# 1a2: the Python and shell tools and budget.sh (M14); 1b: the hooks path and the preflight.
# Only BASE may be set from outside (`make lint BASE=<commit>`): a command-line or MAKEFLAGS value overrides any other
# variable unless it is `override`, SHELL among them (T010). BASE is never HEAD by default: the recipe fails when git
# cannot resolve it.
override SHELL := /bin/bash
# The own list's check reads .SHELLSTATUS, which GNU make has from 4.2 (L10C-7): an older make stops here, by its name.
$(if $(filter 1.% 2.% 3.% 4.0 4.0.% 4.1 4.1.%,$(MAKE_VERSION)),$(error GNU make 4.2 or newer is needed (this is \
  $(MAKE_VERSION)). Fix: install it (on macOS, brew install make) and run gmake lint))
override L := scripts/lint
override BIN := node_modules/.bin
override VENV := .venv-lint/bin
BASE ?= $(shell git merge-base HEAD tribe 2>/dev/null)
# skip.txt must exist, so a missing list never empties the scope (fail closed).
$(if $(wildcard $(L)/skip.txt),,$(error $(L)/skip.txt is missing: run bash $(L)/skip.sh))
# The own-file list, once (M4): tracked files, minus skip.txt's lines, minus the planted folder and dist/; of these, the
# code files and package.json by name, and every file whose first line is a shebang (CRLF or not). A shebang must fit a
# type a linter reads (T010, L10E-4): sh or bash with no extension, .sh or .bash; python with .py; node with .ts. A file
# whose shebang does not fit is printed with a leading "!": it fails below, and the marker grep still reads it.
override OWN_ALL := $(shell set -o pipefail; git ls-files | { grep -v -E '^scripts/test/lint/planted/|(^|/)dist/' || true; } \
  | awk 'FILENAME == ARGV[1] { s[$$1] = 1; next } \
    { for (p in s) if ($$0 == p || (p ~ /\/$$/ && index($$0, p) == 1)) next } \
    { bang = ""; if ((getline bang < $$0) > 0) sub(/\r$$/, "", bang); close($$0) } \
    bang !~ /^#!/ { if (/\.(ts|mts|cts|tsx|js|mjs|cjs|jsx|py|pyi|sh|bash)$$|(^|\/)package\.json$$/) print; next } \
    bang ~ /^#!.*[\/ ](ba)?sh([ \t]|$$)/ && (/\.(sh|bash)$$/ || !/\.[^\/]*$$/) { print; next } \
    bang ~ /^#!.*[\/ ]python[0-9.]*([ \t]|$$)/ && /\.py$$/ { print; next } \
    bang ~ /^#!.*[\/ ]node([ \t]|$$)/ && /\.ts$$/ { print; next } \
    { print "!" $$0 }' \
  $(L)/skip.txt -)
# A failing git ls-files (no repository, one git does not trust) stops make: an empty list would pass everything.
$(if $(filter 0,$(.SHELLSTATUS)),,$(error git ls-files failed, so the own-file list is unknown. Fix: run make lint \
  where git can read this repository (git status shows why it cannot)))
override OWN := $(patsubst !%,%,$(OWN_ALL))
override OWN_SHEBANG := $(patsubst !%,%,$(filter !%,$(OWN_ALL)))
override OWN_PKG := $(filter package.json %/package.json,$(OWN))
override OWN_BANNED := $(filter %.mts %.cts %.cjs %.tsx %.jsx %.pyi,$(OWN))
override OWN_TS_JS := $(filter %.ts %.js %.mjs,$(OWN))
override OWN_PY := $(filter %.py,$(OWN))
override OWN_SH := $(filter-out $(OWN_PKG) $(OWN_BANNED) $(OWN_TS_JS) $(OWN_PY) $(OWN_SHEBANG),$(OWN))
# Own JavaScript added since BASE (choice 6), a moved or renamed file included: only test code (*.test.mjs,
# scripts/test/) and the ESLint config stay JS.
override ADDED_JS := $(shell git diff --cached --name-only --no-renames --diff-filter=A $(BASE) -- '*.js' '*.mjs' '*.cjs')
override NEW_JS := $(filter-out %.test.mjs scripts/test/%.mjs $(L)/eslint.config.mjs,$(filter $(OWN),$(ADDED_JS)))
# Exits 1 unless the package.json it is given has "type": "module" (L8E-1: tsc reads .ts below it as ES modules).
override MODULE_TYPE := import json, sys; sys.exit(json.load(open(sys.argv[1])).get("type") != "module")

.PHONY: lint lint-tools
lint:
	@mkdir -p .lint; rc=0; \
	git rev-parse --verify --quiet "$(BASE)^{commit}" >/dev/null || { rc=1; echo "BASE ($(BASE)) is no commit git" \
	  "can resolve (D-200 choice 8). Fix: make lint BASE=<commit>, or fetch tribe so git merge-base HEAD tribe works."; }; \
	for f in $(NEW_JS); do rc=1; echo "$$f: new own JavaScript (D-200 choice 6). Fix: write it as .ts," \
	  "which Node runs by type stripping; only *.test.mjs tests stay .mjs."; done; \
	for f in $(OWN_BANNED); do rc=1; echo "$$f: a file type D-200 choice 6 does not allow. Fix: write it as .ts" \
	  "(not .mts, .cts or .tsx), as .py with its types inline, or as a *.test.mjs test."; done; \
	for f in $(OWN_SHEBANG); do rc=1; echo "$$f: a shebang no linter here reads for this file's type (D-200 choice 6)." \
	  "Fix: give a python3 script .py and a node script .ts; write a zsh or other shell script for bash."; done; \
	for f in $(OWN_PKG); do $(VENV)/python -c '$(MODULE_TYPE)' "$$f" || { rc=1; echo "$$f: no \"type\": \"module\"" \
	  "(D-200 choice 6), so tsc reads each .ts below it as CommonJS (TS1287). Fix: set \"type\": \"module\" in it."; }; done; \
	for f in $$(git ls-files '*eslint-suppressions.json'); do rc=1; echo "$$f: ESLint bulk suppressions are" \
	  "not read (choice 7). Fix: delete it; a file failing at the base has a skip.txt line instead."; done; \
	bash $(L)/budget.sh $(OWN) || rc=1; \
	if [[ -n "$(strip $(OWN_TS_JS))" ]]; then \
	  { printf '{"extends":"../$(L)/tsconfig.json","files":['; printf '"../%s",' $(OWN_TS_JS) | sed 's/,$$//'; \
	    echo ']}'; } > .lint/tsconfig.json; \
	  echo '{}' > .lint/no-suppressions.json; $(BIN)/tsc -p .lint/tsconfig.json --pretty false || rc=1; \
	  LINT_TSCONFIG=.lint/tsconfig.json $(BIN)/eslint -c $(L)/eslint.config.mjs -f ./$(L)/agent-format.ts \
	    --max-warnings 0 --suppressions-location .lint/no-suppressions.json $(OWN_TS_JS) || rc=1; \
	  $(BIN)/prettier --check --config $(L)/prettier.json --ignore-path $(L)/prettierignore \
	    --no-editorconfig --log-level warn $(OWN_TS_JS) || rc=1; \
	fi; \
	if [[ -n "$(strip $(OWN_PY))" ]]; then \
	  $(VENV)/ruff check --no-cache --ignore-noqa --config $(L)/ruff.toml --output-format concise $(OWN_PY) || rc=1; \
	  $(VENV)/ruff format --no-cache --config $(L)/ruff.toml --check $(OWN_PY) || rc=1; \
	  $(VENV)/mypy --config-file $(L)/mypy.ini $(OWN_PY) || rc=1; \
	fi; \
	if [[ -n "$(strip $(OWN_SH))" ]]; then \
	  $(VENV)/shellcheck --rcfile $(L)/shellcheckrc -f gcc $(OWN_SH) || rc=1; \
	  $(VENV)/shfmt -d -i 2 $(OWN_SH) || rc=1; \
	fi; \
	$(BIN)/jscpd -c $(L)/jscpd.json $(OWN_TS_JS) $(OWN_PY) $(OWN_SH) || rc=1; \
	exit $$rc

lint-tools:
	@mkdir -p .lint
	@if ! cmp -s <(sha256sum package-lock.json) .lint/npm.stamp; then \
	  if [[ -L node_modules ]]; then rm node_modules; fi; \
	  npm ci --no-audit --no-fund --loglevel=error && sha256sum package-lock.json > .lint/npm.stamp; fi
	@if ! cmp -s <(sha256sum $(L)/requirements.txt) .lint/pip.stamp; then \
	  python3 -m venv --clear .venv-lint && $(VENV)/pip install -q --disable-pip-version-check \
	    --require-hashes -r $(L)/requirements.txt && sha256sum $(L)/requirements.txt > .lint/pip.stamp; fi
