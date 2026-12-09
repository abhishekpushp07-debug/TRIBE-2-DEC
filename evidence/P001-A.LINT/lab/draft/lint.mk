# Lint is the law (D-NEW-LINT). Own files: tracked files not in scripts/lint/skip.txt (D-179). A file in scripts/lint/debt.txt
# may still fail until its pocket's next version, which must pass `make lint-debt P=<pocket>` and delete its line.
SHELL := /bin/bash
own = $(shell git ls-files $(1) | grep -vxFf scripts/lint/skip.txt)
debt = $(shell awk '$$2 ~ /^$(or $(P),.*)$$/ {print $$1}' scripts/lint/debt.txt)
JS_ALL := $(call own,'*.ts' '*.tsx' '*.mts' '*.cts' '*.js' '*.mjs' '*.cjs')
PY_ALL := $(call own,'*.py')
SH_ALL := $(call own,'*.sh')
DEBT := $(call debt)

lint: FILES = $(filter-out $(DEBT),$(1))
lint-debt: FILES = $(filter $(DEBT),$(1))
lint lint-debt:
	$(if $(call FILES,$(JS_ALL)),npx --no-install eslint --max-warnings 0 --no-warn-ignored -f ./scripts/lint/agent-format.mjs $(call FILES,$(JS_ALL)))
	! npx --no-install tsc -p tsconfig.json --pretty false | grep -v '^ ' | grep $(if $(filter lint-debt,$@),,-v) -F -e '//none' $(addprefix -e ,$(DEBT))
	$(if $(call FILES,$(PY_ALL)),ruff check --output-format concise $(call FILES,$(PY_ALL)) && ruff format --check $(call FILES,$(PY_ALL)) && mypy $(call FILES,$(PY_ALL)))
	$(if $(call FILES,$(SH_ALL)),shellcheck -f gcc $(call FILES,$(SH_ALL)) && shfmt -d $(call FILES,$(SH_ALL)))
	bash scripts/lint/budget.sh $(call FILES,$(PY_ALL) $(SH_ALL))
	$(if $(filter lint,$@),npx --no-install knip && npx --no-install jscpd -k 50 -l 4 --exit-code 1 --reporters ai --no-colors $(call FILES,$(JS_ALL)))

.PHONY: lint lint-debt
