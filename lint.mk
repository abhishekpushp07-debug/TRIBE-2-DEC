# P001-A.LINT 1a (D-200; specs/P001-A.LINT/spec.md R1-R4): `make lint` runs every check on one own-file list, each
# tool from node_modules/.bin or .venv-lint with its config passed by path (M13); `make lint-tools` installs the pinned
# tools and does nothing while the pinned versions are there, linked or not. 1a1: TS and JS with the shared scope;
# 1a2: the Python and shell tools and budget.sh (M14); 1b: the preflight. VD-103 (D-239): `lint-staged` is the hook's part.
# Only BASE may be set from outside (`make lint BASE=<commit>`): a command-line or MAKEFLAGS value overrides any other
# variable unless it is `override`, SHELL among them (T010). BASE is never HEAD by default: the recipe fails when git
# cannot resolve it.
override SHELL := /bin/bash
override .SHELLFLAGS := -c
# The own list's check reads .SHELLSTATUS, which GNU make has from 4.2 (L10C-7): an older make stops here, by its name.
$(if $(filter 1.% 2.% 3.% 4.0 4.0.% 4.1 4.1.%,$(MAKE_VERSION)),$(error GNU make 4.2 or newer is needed (this is \
  $(MAKE_VERSION)). Fix: install it (on macOS, brew install make) and run gmake lint))
override L := scripts/lint
override BIN := node_modules/.bin
override VENV := .venv-lint/bin
override EXPLICIT := $(filter command line,$(origin BASE))
BASE ?= $(shell git merge-base HEAD tribe 2>/dev/null)
# skip.txt must exist, so a missing list never empties the scope (fail closed).
$(if $(wildcard $(L)/skip.txt),,$(error $(L)/skip.txt is missing: run bash $(L)/skip.sh))
# The own-file list, once (M4): tracked files, minus skip.txt's lines, minus the planted folder and dist/; of these, the
# code files and package.json by name, and every file whose first line is a shebang (CRLF or not). A shebang must fit a
# type a linter reads (T010, L10E-4): sh or bash with no extension, .sh or .bash; python with .py; node with .ts. A file
# whose shebang does not fit is printed with a leading "!": it fails below, and the marker grep still reads it.
override CODE := \.(ts|mts|cts|tsx|js|mjs|cjs|jsx|py|pyi|sh|bash)$$|(^|\/)package\.json$$
override OWN_ALL := $(shell set -o pipefail; git ls-files | { grep -v -E '^scripts/test/lint/planted/|(^|/)dist/' || true; } \
  | awk 'FILENAME == ARGV[1] { s[$$1] = 1; next } \
    { for (p in s) if ($$0 == p || (p ~ /\/$$/ && index($$0, p) == 1)) next } \
    { bang = ""; if ((getline bang < $$0) > 0) sub(/\r$$/, "", bang); close($$0) } \
    bang !~ /^#!/ { if (/$(CODE)/) print; next } \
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

# D-200 choices 16, 18-20: each tool is there, in the version its lock pins.
override NPM_PINS := @eslint/js eslint eslint-plugin-import-x eslint-plugin-sonarjs eslint-plugin-unicorn \
  globals jscpd prettier typescript typescript-eslint
override NPM_OK = test -x $(BIN)/tsc && test -x $(BIN)/eslint && test -x $(BIN)/prettier && test -x $(BIN)/jscpd && \
  node -e 'const pins = require("./package.json").devDependencies, lock = require("./package-lock.json").packages; \
    for (const p of process.argv.slice(1)) { const path = "node_modules/" + p; \
      if (!pins[p] || lock[path]?.version !== pins[p] || require("./" + path + "/package.json").version !== pins[p]) \
        process.exit(1); }' $(NPM_PINS)
override PY_OK = test -x $(VENV)/ruff && test -x $(VENV)/mypy && test -x $(VENV)/shellcheck && test -x $(VENV)/shfmt && \
  $(VENV)/python -c 'import importlib.metadata as m, re, sys; \
    pins = dict(re.findall(r"^([\w-]+)==([\d.]+)", open("$(L)/requirements.txt").read(), re.M)); \
    sys.exit(not all(p in pins and m.version(p) == pins[p] for p in ("ruff","mypy","shellcheck-py","shfmt-py")))'

# Compare the index to BASE so a merge is checked before it has a commit. A spike's tool may stay on its
# own branch, but it may not enter tribe. CI gives BASE explicitly and checks every pushed range.
override define POLICY
from collections import Counter
from subprocess import check_output
import re, sys
base, explicit, *tools = sys.argv[1:]
def git(*args):
    return check_output(["git", *args], text=True)
def diff(*args):
    return git("diff", "--cached", *args, base, "--")
def lines(rev):
    return git("show", rev + ":" + skip).splitlines()
def code(path):
    return re.search(r"$(CODE)", path) or \
        check_output(["git", "show", ":" + path]).startswith(b"#!")
skip = "scripts/lint/skip.txt"
config = "scripts/lint/eslint.config.mjs"
guarded = ("scripts/lint/", ".githooks/")
paths = ("lint.mk", ".github/workflows/lint.yml")
changed = set(diff("--name-only", "-z", "--no-renames").split("\0"))
staged = set(git("diff", "--cached", "--name-only", "--diff-filter=ACMRT", "-z").split("\0"))
unstaged = set(git("diff", "--name-only", "-z").split("\0"))
for path in sorted((staged & unstaged) - {""}):
    if path.startswith(guarded) or path in paths or code(path):
        sys.exit(path + ": staged code differs from the working copy. Fix: stage the tested version before committing.")
weakened = "Lint gate weakened (D-200). Fix: restore noInlineConfig and remove gate switches."
for path in git("ls-files", "-z", "--", *guarded, *paths).split("\0"):
    if path:
        data = git("show", ":" + path)
        if re.search(r"noInlineConfig\s*:\s*false|continue-on-[e]rror|ignore[F]ailures|abort[O]nError\s*[:=]?\s*false|[b]aseline\b", data, re.I):
            sys.exit(weakened)
if not re.search(r"^\s*\{\s*linterOptions:\s*\{\s*noInlineConfig:\s*true\b", git("show", ":" + config), re.M):
    sys.exit(weakened)
before, after = lines(base), lines("")
growth = Counter(after) - Counter(before)
if git("ls-tree", base, "--", ".githooks"):
    if growth:
        sys.exit("scripts/lint/skip.txt gained a line (D-200). Fix: remove the new line and lint the file.")
    if explicit or git("rev-parse", base) == git("rev-parse", "HEAD"):
        folders = tuple(line for line in after if line.endswith("/"))
        added = diff("--name-only", "-z", "--find-renames", "--diff-filter=A").split("\0")
        blocked = [p for p in added if p.startswith(folders) and code(p)]
        for path in blocked:
            print(path + ": new code under a listed folder (D-170, D-195). Fix: commit the outputs, then delete the one-off tool or move it to scripts/ for a second real user.")
        if blocked:
            sys.exit(1)
if "plan/02-decision-register.md" not in changed:
    pkg = git("diff", "--cached", "-U0", base, "--", "package.json")
    pins = any(re.search(r'^[+-].*"' + re.escape(p) + r'"\s*:', pkg, re.M) for p in tools)
    if not growth:
        changed.discard(skip)
    if pins or any(p.startswith(guarded) or p in paths for p in changed):
        sys.exit("Lint policy changed (D-200). Fix: record the decision in plan/02-decision-register.md.")
endef
export POLICY

# The tsc project .lint/$(2) that names the files $(1), and ESLint and prettier on them; a failure sets rc.
override TS_PROJECT = mkdir -p .lint; { printf '{"extends":"../$(L)/tsconfig.json","files":['; \
  printf '"../%s",' $(1) | sed 's/,$$//'; echo ']}'; } > .lint/$(2); echo '{}' > .lint/no-suppressions.json
override TS_LINT = NODE_COMPILE_CACHE=.lint/node LINT_TSCONFIG=.lint/$(2) $(BIN)/eslint -c $(L)/eslint.config.mjs \
  -f ./$(L)/agent-format.ts --max-warnings 0 --suppressions-location .lint/no-suppressions.json $(1) || rc=1; \
  $(BIN)/prettier --check --config $(L)/prettier.json --ignore-path $(L)/prettierignore \
  --no-editorconfig --log-level warn $(1) || rc=1

# D-244: the services and packages compile to CommonJS (tsconfig.base.json), where verbatimModuleSyntax refuses every
# import and export; tsc checks them with that one option off, and all other own files with it on.
override CJS := apps/% packages/%
override TS_CHECK = { printf '{"extends":"../$(L)/tsconfig.json","compilerOptions":{"verbatimModuleSyntax":$(3)},"files":['; \
  printf '"../%s",' $(1) | sed 's/,$$//'; echo ']}'; } > $(2); $(BIN)/tsc -p $(2) --pretty false || rc=1
override OWN_CJS := $(filter $(CJS),$(OWN_TS_JS))
override OWN_ESM := $(filter-out $(CJS),$(OWN_TS_JS))

# One argument of a program ends at 128 KiB, and a recipe is one argument of bash: the lists of a large tree do not fit into
# it. So make writes each list to a file, and the recipe reads it into an array of the same name.
override LIST_own = $(OWN)
override LIST_ts = $(OWN_TS_JS)
override LIST_esm = $(OWN_ESM)
override LIST_cjs = $(OWN_CJS)
override LIST_py = $(OWN_PY)
override LIST_sh = $(OWN_SH)
override LIST_staged = $(STAGED)
override READ_LISTS = $(shell mkdir -p .lint)$(foreach l,$(1),$(file >.lint/$(l).txt,$(LIST_$(l)))read -r -a $(l) <.lint/$(l).txt;)

# VD-103: the staged own TS and JS files. ESLint reads the working copy, so a file staged in part is refused.
override STAGED := $(filter $(OWN_TS_JS),$(shell git diff --cached --name-only --no-renames --diff-filter=ACMT))
.PHONY: lint-staged
lint-staged:
	@$(call READ_LISTS,staged) if (( $${#staged[@]} )); then rc=0; \
	  for f in $$(git diff --name-only -- "$${staged[@]}"); do rc=1; \
	    echo "$$f: the staged version differs from the working copy. Fix: stage the rest of it, or stash it."; done; \
	  $(call TS_PROJECT,"$${staged[@]}",staged.json); $(call TS_LINT,"$${staged[@]}",staged.json); exit $$rc; fi

.PHONY: lint-policy
lint-policy:
	@{ $(NPM_OK) && $(PY_OK); } || { echo 'Lint tools out of date. Fix: run `make lint-tools`.'; exit 1; }
	@if git rev-parse --verify --quiet "$(BASE)^{commit}" >/dev/null; then \
	  $(VENV)/python -c "$$POLICY" "$(BASE)" "$(EXPLICIT)" $(NPM_PINS); fi

.PHONY: lint lint-tools
lint: lint-policy
	@$(call READ_LISTS,own ts esm cjs py sh) rc=0; \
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
	bash $(L)/budget.sh "$${own[@]}" || rc=1; \
	if (( $${#ts[@]} )); then \
	  $(call TS_PROJECT,"$${ts[@]}",tsconfig.json); \
	  if (( $${#esm[@]} )); then $(call TS_CHECK,"$${esm[@]}",.lint/esm.json,true); fi; \
	  if (( $${#cjs[@]} )); then $(call TS_CHECK,"$${cjs[@]}",.lint/cjs.json,false); fi; \
	  $(call TS_LINT,"$${ts[@]}",tsconfig.json); \
	fi; \
	if (( $${#py[@]} )); then \
	  $(VENV)/ruff check --no-cache --ignore-noqa --config $(L)/ruff.toml --output-format concise "$${py[@]}" || rc=1; \
	  $(VENV)/ruff format --no-cache --config $(L)/ruff.toml --check "$${py[@]}" || rc=1; \
	  $(VENV)/mypy --config-file $(L)/mypy.ini "$${py[@]}" || rc=1; \
	fi; \
	if (( $${#sh[@]} )); then \
	  $(VENV)/shellcheck --rcfile $(L)/shellcheckrc -f gcc "$${sh[@]}" || rc=1; \
	  $(VENV)/shfmt -d -i 2 "$${sh[@]}" || rc=1; \
	fi; \
	$(BIN)/jscpd -c $(L)/jscpd.json "$${ts[@]}" "$${py[@]}" "$${sh[@]}" || rc=1; \
	exit $$rc

# VD-103: a linked folder belongs to another checkout, so it is never deleted or installed into. No git config is written.
override LINKED = if [[ -L $(1) ]]; then echo "$(1) is a link and its tools are not the pinned versions." \
  "Fix: run make lint-tools where it points, or replace the link with a copy and run it here."; exit 1; fi
lint-tools:
	@if ! { $(NPM_OK); }; then $(call LINKED,node_modules); npm ci --no-audit --no-fund --loglevel=error; fi
	@if ! { $(PY_OK); }; then $(call LINKED,.venv-lint); \
	  python3 -m venv --clear .venv-lint && $(VENV)/pip install -q --disable-pip-version-check \
	    --require-hashes -r $(L)/requirements.txt; fi
