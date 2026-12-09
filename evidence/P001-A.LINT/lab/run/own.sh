#!/usr/bin/env bash
# Own code at the lab's base (502ef28's own JS plus S4's two files at d4ed0ff) and at five pinned commits (tips/), under
# the lab's draft ESLint config (draft/) and single rules, prettier, jscpd, lizard, knip and Ruff; writes only to a mktemp -d folder.
# Needs REPO (a tribe clone with the commits below), N24 (Node 24), NM (planted.sh's node_modules, with jscpd 5.4.3 and
# knip 6.53.0), NM9 (the old install, eslint 9.39.5), PRETTIER (prettier 3.10.2's folder), PY (ruff 0.17.6) and LIZ (lizard 1.26.1).
set -u
H=$(cd "$(dirname "$0")/.." && pwd)
W=$(mktemp -d) && cd "$W" || exit 1
PATH="$(dirname "$N24"):$PATH"
export PATH H REPO NM NM9 PRETTIER PY LIZ
run() { printf '\n$ %s\n' "$1"; bash -c "$1" 2>&1; printf '[exit %s]\n' "$?"; }
export BASE="scripts/p001/platform-facts.mjs scripts/verify-steps.mjs scripts/test/p001-android-sdk.test.mjs scripts/test/p001-platform-facts.test.mjs scripts/test/p001-progress.test.mjs scripts/test/p001-repo-map.test.mjs scripts/test/p001-verify-steps.test.mjs"
export S4="scripts/p001/compare-steps.mjs scripts/test/p001-legacy-move.test.mjs"
export TESTS="scripts/test/p001-android-sdk.canaries.mjs scripts/test/p001-android-sdk.integration.mjs scripts/test/p001-android-sdk.test.mjs scripts/test/p001-platform-facts.test.mjs scripts/test/p001-progress.test.mjs scripts/test/p001-verify-steps.test.mjs scripts/test/p001-legacy-move.test.mjs"
export OWN9="scripts/verify-steps.mjs scripts/p001/compare-steps.mjs $TESTS" && export JS="eslint.config.mjs $OWN9"
export E="node node_modules/eslint/bin/eslint.js" X="node node_modules/eslint/bin/eslint.js --no-config-lookup -f json"
export SUM="node $H/run/sum.mjs" PRET="node $PRETTIER/bin/prettier.cjs --no-config --no-editorconfig --print-width 100"

echo "== 0. The sets: base/ (502ef28 and d4ed0ff, with draft/), tips/ (bab9f46, af68284, f75ebc2, f9d6da7 and d4ed0ff, raw) and fmt/ (tips/ after prettier)"
run 'node --version; printf "%s\n" "BASE=$BASE" "S4=$S4" "TESTS=$TESTS" "OWN9=$OWN9" "JS=$JS"; git -C "$REPO" log --no-walk --format="%h %s" 502ef28 bab9f46 af68284 f75ebc2 f9d6da7 d4ed0ff'
run 'mkdir base && cp -r "$H/draft/." base && ln -s "$NM" base/node_modules && git -C "$REPO" archive 502ef28 -- $BASE | tar -x -C base && git -C "$REPO" archive d4ed0ff -- $S4 | tar -x -C base'
run 'mkdir tips && cd tips && git -C "$REPO" archive bab9f46 -- eslint.config.mjs scripts/verify-steps.mjs scripts/test/p001-verify-steps.test.mjs | tar -x && git -C "$REPO" archive af68284 -- scripts/test/p001-platform-facts.test.mjs | tar -x && git -C "$REPO" archive f75ebc2 -- scripts/test/p001-android-sdk.canaries.mjs scripts/test/p001-android-sdk.integration.mjs scripts/test/p001-android-sdk.test.mjs | tar -x && git -C "$REPO" archive f9d6da7 -- scripts/progress.py scripts/test/p001-progress.test.mjs | tar -x && git -C "$REPO" archive d4ed0ff -- $S4 | tar -x && ln -s "$NM" node_modules && wc -l $JS'
run 'cp -r tips fmt && cd fmt && $PRET --write $JS > /dev/null && wc -l $JS'

echo; echo "== 1. The draft config at the base: problems per file, JSDoc casts, unicorn/max-nested-calls"
run 'cd base && $E -f json -o ../base.json $BASE $S4; cd .. && $SUM base.json local/no-jsdoc-cast unicorn/max-nested-calls'
echo; echo "== 2. The draft config on tips/ (its tsconfig include as written), and the hand-configured rules that fire nowhere"
run 'mkdir tipsd && cp -r "$H/draft/." tipsd && ln -s "$NM" tipsd/node_modules && cd tips && cp --parents $OWN9 ../tipsd'
run 'cd tipsd && $E -f json -o ../tips.json $OWN9; cd .. && $SUM tips.json unicorn/max-nested-calls'
run '$SUM --unfired base/eslint.config.mjs base.json tips.json'

echo; echo "== 3. Single rules on own JS, raw: complexity 8 against cognitive complexity 10 and complexity 10, operators, parameters"
run 'cd base && $X -o ../cx-base.json --plugin sonarjs --rule "complexity: [error, {max: 8, variant: modified}]" --rule "sonarjs/cognitive-complexity: [error, 10]" $BASE $S4; cd .. && $SUM cx-base.json complexity sonarjs/cognitive-complexity | grep -v "^0 "'
run 'cd tips && $X -o ../cx-tips.json --plugin sonarjs --rule "complexity: [error, {max: 8, variant: modified}]" --rule "sonarjs/cognitive-complexity: [error, 10]" $JS; cd .. && $SUM cx-tips.json complexity sonarjs/cognitive-complexity | grep -v "^0 "'
run 'cd tips && $X -o ../cx10.json --rule "complexity: [error, {max: 10, variant: modified}]" $JS; cd .. && $SUM cx10.json complexity | grep -v "^0 "'
for n in 3 2; do run "cd tips && \$X -o ../ex$n.json --plugin sonarjs --rule \"sonarjs/expression-complexity: [error, {max: $n}]\" \$JS; cd .. && \$SUM ex$n.json sonarjs/expression-complexity | grep -v '^0 '"; done
for n in 3 2; do run "cd tips && \$X -o ../mp$n.json --rule \"max-params: [error, $n]\" \$JS; cd .. && \$SUM mp$n.json max-params | grep -v '^0 '"; done
run 'cd tips && "$PY/ruff" --version && for n in 3 2; do echo "max-args $n:"; "$PY/ruff" check --isolated --no-cache --select PLR0913 --config "lint.pylint.max-args = $n" --statistics scripts/progress.py; done'

echo; echo "== 4. Format: prettier 3.10.2 at width 100 on own JS in tips/, then size rules on the formatted copy"
run 'cd tips && $PRET --version && $PRET --check $JS'
for n in 40 50 80; do run "cd fmt && \$X -o ../len$n.json --rule \"max-lines-per-function: [error, {max: $n, skipBlankLines: true, skipComments: true}]\" \$JS; cd .. && \$SUM len$n.json max-lines-per-function | grep -v '^0 '"; done
run 'cd fmt && $X -o ../files.json --rule "max-lines: [error, {max: 250, skipBlankLines: true, skipComments: true}]" --rule "max-nested-callbacks: [error, 3]" $TESTS; cd .. && $SUM files.json max-lines max-nested-callbacks'

echo; echo "== 5. The repo config (bab9f46) on own JS in tips/ under ESLint 9.39.5 and 10.16.0"
run 'cd tips && for v in 9 10; do [ $v = 9 ] && ln -sfn "$NM9" node_modules || ln -sfn "$NM" node_modules; $E --version; $E -f json -o ../repo$v.json $JS; done; ln -sfn "$NM" node_modules'
run 'node -e "const k = (p) => require(p).flatMap((f) => f.messages.map((m) => [f.filePath, m.line, m.column, m.ruleId].join(\":\"))).sort(); const a = k(\"./repo9.json\"), b = k(\"./repo10.json\"); console.log(\"problems:\", a.length, b.length, \"same:\", JSON.stringify(a) === JSON.stringify(b));"'

echo; echo "== 6. jscpd 5.4.3 on own JS in tips/"
for s in "-k 50 -l 4" "-k 50 -l 5" "-k 30 -l 3"; do run "cd tips && node \"\$NM/jscpd/run-jscpd.js\" --no-colors $s \$JS"; done

echo; echo "== 7. lizard 1.26.1 -m on the 11 own files in tips/ (time depends on load)"
run 'cat /proc/loadavg; nproc; cd tips && time "$LIZ/lizard" -m $JS scripts/progress.py | sed -n "/file analyzed/,\$p"'

echo; echo "== 8. Own code's imports of own modules; knip 6.53.0 at bab9f46 with the own-file entry and project patterns of run/knip.json and the old install"
run 'cd tips && grep -nE "^import .* from .\.{1,2}/" $JS'
run 'mkdir kn && git -C "$REPO" archive bab9f46 | tar -x -C kn && cp "$H/run/knip.json" kn && ln -s "$NM9" kn/node_modules && cd kn && node "$NM/knip/bin/knip.js"'
