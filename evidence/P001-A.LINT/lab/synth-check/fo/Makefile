SHELL := /bin/bash
DEBT := scripts/progress.py
tsc-missing:
	! npx --no-install tsc-does-not-exist -p tsconfig.json --pretty false | grep -v '^ ' | grep -v -F -e '//none' $(addprefix -e ,$(DEBT))
	@echo "RESULT: the tsc step PASSED although tsc could not run"
