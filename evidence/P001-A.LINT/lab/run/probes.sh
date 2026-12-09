#!/usr/bin/env bash
# Small probes (probes/) of how each tool counts, what turns a check green, and the draft's gates (draft/); writes only to a
# mktemp -d folder. Needs N24 (Node 24), N22 (Node 22), NM (planted.sh's node_modules, with jscpd 5.4.3), PRETTIER (prettier
# 3.10.2's folder), PY (a bin folder with ruff 0.17.6, mypy 2.4.1 and shfmt 3.15.0) and LIZ (a bin folder with lizard 1.26.1).
set -u
H=$(cd "$(dirname "$0")/.." && pwd)
W=$(mktemp -d) && cd "$W" || exit 1
PATH="$(dirname "$N24"):$PATH"
export PATH N22 NM PRETTIER PY LIZ
run() { printf '\n$ %s\n' "$1"; bash -c "$1" 2>&1; printf '[exit %s]\n' "$?"; }
cp -r "$H/probes/." . && cp -r "$H/draft" draft && for d in ts8 tsfmt bnd draft; do ln -s "$NM" "$d/node_modules"; done
export E="node node_modules/eslint/bin/eslint.js" PRET="node $PRETTIER/bin/prettier.cjs" JSCPD="node $NM/jscpd/run-jscpd.js"

echo "== 1. Counting: ESLint complexity 'modified' and sonarjs/expression-complexity (ts8/eslint.config.mjs), Ruff C901, mypy, PLR0916"
run 'cd ts8 && $E t.ts'
run 'cd match && "$PY/ruff" --version && "$PY/ruff" check --no-cache --config "lint.mccabe.max-complexity = 1" --output-format concise full8.py miss7.py m8.py | grep show'
run 'cd match && "$PY/ruff" check --no-cache --output-format concise full8.py miss7.py m8.py'
run 'cd match && "$PY/mypy" --version && "$PY/mypy" --no-incremental full8.py; "$PY/mypy" --no-incremental miss7.py'
run 'cd match && "$PY/ruff" check --no-cache --isolated --preview --select PLR0916 --config "lint.pylint.max-bool-expr = 3" --output-format concise m8.py'

echo; echo "== 2. Escapes: inline markers, stray configs, the draft's budget.sh, a described @ts-expect-error, ESLint suppressions"
run 'cd inline && for f in p1.ts p2.ts; do $PRET --no-config --print-width 100 --check $f; echo "$f: exit $?"; done'
run 'cd inline && for f in f1.py f2.py; do "$PY/ruff" format --isolated --line-length 100 --check $f > /dev/null 2>&1; echo "$f: exit $?"; done'
run 'cd inline && for d in jscpd-plain jscpd-marked; do $JSCPD -k 50 -l 4 --exit-code 1 --silent --no-colors $d; echo "$d: exit $?"; done'
run 'cd match && sed "s/^def show(s: State) -> str:/&\n    # #lizard forgive/" full8.py > forgiven.py && "$LIZ/lizard" --version && for f in full8.py forgiven.py; do "$LIZ/lizard" -C 8 -w $f; echo "$f: exit $?"; done'
run 'cd stray && cat sub/ruff.toml && "$PY/ruff" check --no-cache sub/a.py; echo "discovery: exit $?"; "$PY/ruff" check --no-cache --output-format concise --config lintcfg/ruff.toml sub/a.py; echo "--config: exit $?"'
run 'cd stray && cat .prettierignore && $PRET --config lintcfg/prettier.json --check sub/p.ts; echo "--config: exit $?"; $PRET --config lintcfg/prettier.json --ignore-path lintcfg/none --check sub/p.ts; echo "--ignore-path: exit $?"'
run 'printf "import os  # noqa: F401 D-99999\n" > named.py && printf "import os  # noqa: F401\n" > bare.py && for f in named.py bare.py; do bash draft/scripts/lint/budget.sh $f; echo "$f: exit $?"; done'
run 'cd draft && mkdir zz && cp ../tsexpect.ts zz && printf "{ \"extends\": \"../tsconfig.json\", \"include\": [\"*.ts\"] }\n" > zz/tsconfig.json && cat zz/tsexpect.ts && $E zz/tsexpect.ts'
run 'mkdir sup && cd sup && ln -s "$NM" node_modules && printf "var a = 1;\nvar b = a;\nexport { b };\n" > s.js && R="--no-config-lookup --rule no-var:error" && $E $R s.js; echo "exit $?"; $E $R --suppress-all s.js; echo "exit $?"; ls; $E $R s.js; echo "exit $?"'

echo; echo "== 3. Format and TypeScript: shfmt and EditorConfig, Node 22 on a .ts file, ESLint 10.16.0 loading .ts files, lizard on .mts"
run 'cd shfmt && cat .editorconfig && "$PY/shfmt" --version && "$PY/shfmt" -d long.sh && awk "{ print length }" long.sh | sort -n | tail -n 1'
run 'cd tsrun && "$N22" --version && "$N22" a.ts'
run 'cd tsfmt && $E --version && $E -f ./agent-format.ts t.js'
run 'cp ts8/t.ts t.mts && "$LIZ/lizard" ts8/t.ts t.mts | sed -n "/file analyzed/,\$p"'

echo; echo "== 4. Boundaries: per-pair zones under apps/api/src (bnd/), with and without createNodeResolver"
run 'cd bnd && $E -c eslint.config.noderesolver.mjs apps packages'
run 'cd bnd && $E -c eslint.config.noresolver.mjs apps packages'

echo; echo "== 5. Gates: a linked worktree's failing hook under a shared core.hooksPath; the draft's edit hook in and outside CLAUDE_PROJECT_DIR"
run 'git --version && git init -q -b main r && cd r && G="git -c user.name=lab -c user.email=" && mkdir .githooks && printf "#!/bin/sh\nexit 0\n" > .githooks/pre-commit && chmod +x .githooks/pre-commit && $G add -A && $G commit -qm base && git config core.hooksPath .githooks && git worktree add -q ../wt && cd ../wt && printf "#!/bin/sh\necho the worktree hook ran >&2; exit 1\n" > .githooks/pre-commit && echo b > b && $G add -A && $G commit -qm change; git log --oneline | wc -l'
run 'cd draft && node -p "require(\"./.claude/settings.json\").hooks.PostToolUse[0].hooks[0].command" > ../hook.sh && cd .. && mkdir out && printf "var x = 1;\n" > out/x.mjs && mkdir draft/scripts/p001 && cp out/x.mjs draft/scripts/p001/x.mjs && for f in "$PWD/out/x.mjs" "$PWD/draft/scripts/p001/x.mjs"; do printf "{\"tool_input\": {\"file_path\": \"%s\"}}" "$f" | CLAUDE_PROJECT_DIR="$PWD/draft" bash hook.sh; echo "exit $?"; done'
