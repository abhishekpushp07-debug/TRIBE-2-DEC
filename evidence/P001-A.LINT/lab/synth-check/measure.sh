#!/usr/bin/env bash
# Ruff numbers, ruff format, the merge hooks, the draft's tsc step, expectFailure, a .ts test and ShellCheck, behind D-NEW-LINT.
# Reads the repository with git; writes only to a mktemp -d folder. Needs REPO (a tribe clone with the commits below), N24
# (Node 24), NMT (a node_modules with typescript 5.9.3 and @types/node) and PY (ruff 0.17.6 and shellcheck 0.11.0).
set -u
H=$(cd "$(dirname "$0")/.." && pwd)
W=$(mktemp -d) && cd "$W" || exit 1
export H REPO N24 NMT PY npm_config_cache="$W/npm" npm_config_update_notifier=false
run() { printf '\n$ %s\n' "$1"; bash -c "$1" 2>&1; printf '[exit %s]\n' "$?"; }
CODE='grep -cvE "^[[:space:]]*(#|$)"'

echo "== 1. A 6-variant match ending in assert_never (m.py): the draft's Ruff config, then C901 8, then C901 8 with PLR0912 and PLR0911 off"
run 'cp "$H/draft/pyproject.lint.toml" pyproject.toml && cp "$H/synth-check/m.py" . && "$PY/ruff" --version'
run '"$PY/ruff" check --no-cache --config pyproject.toml --output-format concise m.py'
run '"$PY/ruff" check --no-cache --config pyproject.toml --config "lint.mccabe.max-complexity = 8" --output-format concise m.py'
run '"$PY/ruff" check --no-cache --config pyproject.toml --config "lint.mccabe.max-complexity = 8" --ignore PLR0912,PLR0911 --output-format concise m.py'

echo; echo "== 2. PROG v4's progress.py (f9d6da7): the draft's Ruff config, then the aligned one (C901 8, max-args 3, PLR0912, PLR0911 and PLR0917 off)"
run 'git -C "$REPO" show f9d6da7:scripts/progress.py > progress.py && "$PY/ruff" check --no-cache --config pyproject.toml --statistics progress.py'
run '"$PY/ruff" check --no-cache --config pyproject.toml --config "lint.mccabe.max-complexity = 8" --config "lint.pylint.max-args = 3" --ignore PLR0912,PLR0911,PLR0917 --statistics progress.py'

echo; echo "== 3. Code lines (budget.sh's count: neither blank nor a comment) of D-166's sketch and PROG v4's progress.py, raw and after ruff format at 100"
run "for f in bab9f46:evidence/simplicity-audit/cut-tooling/sketch/progress.py f9d6da7:scripts/progress.py; do echo \"\$f raw: \$(git -C \"\$REPO\" show \$f | $CODE), formatted: \$(git -C \"\$REPO\" show \$f | \"\$PY/ruff\" format --isolated --line-length 100 - | $CODE)\"; done"

echo; echo "== 4. git merge --no-ff with a failing pre-commit hook only, then with a pre-merge-commit hook"
mkdir r && cd r && git init -q -b main && git config user.email '' && git config user.name x
mkdir .githooks && printf '#!/bin/sh\necho pre-commit-ran >&2; exit 1\n' > .githooks/pre-commit && chmod +x .githooks/pre-commit
echo a > a && git add -A && git -c core.hooksPath=/dev/null commit -qm base && git config core.hooksPath .githooks
git checkout -qb feat && echo b > b && git add b && git -c core.hooksPath=/dev/null commit -qm feat && git checkout -q main
run 'git merge --no-ff -m merge feat'
git reset -q --hard HEAD~1; printf '#!/bin/sh\nexec .githooks/pre-commit\n' > .githooks/pre-merge-commit; chmod +x .githooks/pre-merge-commit
run 'git merge --no-ff -m merge2 feat'
run 'git --version'
cd "$W" || exit 1

echo; echo "== 5. The draft's tsc step (synth-check/fo/Makefile) when tsc cannot run"
run 'cat "$H/synth-check/fo/Makefile" && npx --version && make -s -f "$H/synth-check/fo/Makefile"'

echo; echo "== 6. node:test expectFailure under Node 24"
run '"$N24" --version && "$N24" --test "$H/synth-check/xf/x.test.mjs"'

echo; echo "== 7. A .ts test under Node 24's type stripping; tsc 5.9.3 with and without a root type: module; an enum under erasableSyntaxOnly"
run 'cp -r "$H/synth-check/ts24" ts && cd ts && ln -s "$NMT" node_modules && printf "{ \"type\": \"module\", \"private\": true }\n" > package.json && "$N24" --test --test-reporter=junit --test-reporter-destination=out.xml scripts/test/kinds.test.ts && grep -c "<testcase" out.xml'
run 'cd ts && "$N24" "$NMT/typescript/bin/tsc" --version && "$N24" "$NMT/typescript/bin/tsc" -p tsconfig.json'
run 'cd ts && printf "{ \"private\": true }\n" > package.json && "$N24" "$NMT/typescript/bin/tsc" -p tsconfig.json'
run 'cd ts && printf "{ \"type\": \"module\", \"private\": true }\n" > package.json && printf "export enum E { A }\n" > scripts/e.ts && "$N24" "$NMT/typescript/bin/tsc" -p tsconfig.json'

echo; echo "== 8. ShellCheck 0.11.0 with the draft's rc file on bab9f46's own shell; then SC2312"
run 'git -C "$REPO" show bab9f46:scripts/p001/android-sdk.sh > android-sdk.sh && git -C "$REPO" show bab9f46:scripts/p001/platform-facts.sh > platform-facts.sh && "$PY/shellcheck" --version'
run '"$PY/shellcheck" --rcfile "$H/draft/.shellcheckrc" -f gcc android-sdk.sh platform-facts.sh'
run '"$PY/shellcheck" --rcfile "$H/draft/.shellcheckrc" -f gcc -o check-extra-masked-returns -i SC2312 android-sdk.sh platform-facts.sh'
