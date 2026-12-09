#!/usr/bin/env bash
# Repository and machine facts behind D-NEW-LINT: the lab's base against bab9f46 (tribe at the fold), the draft's lists
# (draft/scripts/lint/), the checkouts' node_modules, the tools on PATH, disk, and lines the entry cites; read-only.
# Needs REPO (the tribe clone), START (the folder a session starts in; never printed) and INSTALL (the lab's verify-ts node_modules).
set -u
H=$(cd "$(dirname "$0")/.." && pwd)
export H REPO START INSTALL
run() { printf '\n$ %s\n' "$1"; bash -c "$1" 2>&1; printf '[exit %s]\n' "$?"; }
export LINTABLE='\.(ts|tsx|mts|cts|js|mjs|cjs|py|sh)$' LISTS="$H/draft/scripts/lint/skip.txt $H/draft/scripts/lint/debt.txt"

echo "== 1. The lab's base and the draft's lists"
run 'cd "$REPO" && git rev-list --count 502ef28..bab9f46 && git merge-base --is-ancestor be7e996 bab9f46 && git log --no-walk --format="%h %s" be7e996 && git show --stat --format= be7e996 -- scripts/p001'
run 'cd "$REPO" && L=$(git ls-tree -r --name-only bab9f46 | grep -E "$LINTABLE" | grep -vxFf <(cut -d" " -f1 $LISTS)) && printf "%s\n" "$L" && printf "%s\n" "$L" | wc -l && printf "%s\n" "$L" | grep -c "^evidence/"'
run 'cd "$REPO" && git ls-tree -r --name-only bab9f46 evidence | grep -cE "\.(ts|tsx|mts|cts|js|mjs|cjs|py|sh|kt|kts)$"'
run 'S="$H/draft/scripts/lint/skip.txt" && wc -l < "$S" && cut -d/ -f1 "$S" | sort | uniq -c && awk -F/ "\$1 ~ /^(apps|db|packages|scripts)\$/ { n++; next } { d[\$1] } END { print length(d) \" folder lines + \" n \" file lines = \" length(d) + n }" "$S"'
run 'cd "$REPO" && git ls-tree -r --name-only bab9f46 backend frontend mobile test_reports | grep -cE "$LINTABLE"'
run 'cd "$H/draft" && find . -type f ! -name skip.txt ! -name debt.txt | sort | xargs wc -l'

echo; echo "== 2. Where sessions and checkouts sit, and what they hold"
run 'test "$(git -C "$START" rev-parse --path-format=absolute --git-common-dir)" = "$(git -C "$REPO" rev-parse --path-format=absolute --git-common-dir)" && echo "start folder: the tribe clone" || echo "start folder: another repository"'
run 'git -C "$REPO" ls-tree --name-only bab9f46 .claude/'
run 'git -C "$REPO" config --get core.hooksPath'
run 'git -C "$REPO" worktree list --porcelain | grep -c "^worktree " && git -C "$REPO" worktree list --porcelain | grep -c "^worktree $REPO/"'
run 'git -C "$REPO" worktree list --porcelain | sed -n "s/^worktree //p" | while read -r d; do [ -L "$d/node_modules" ] && printf "%s -> %s\n" "$d" "$(readlink "$d/node_modules")"; done; true'
run 'T=$(readlink -f "$REPO/node_modules") && node -p "require(\"$T/eslint/package.json\").version" && for p in eslint-plugin-sonarjs eslint-plugin-unicorn eslint-plugin-import-x jscpd prettier; do [ -e "$T/$p" ] && echo "$p: present" || echo "$p: missing"; done'
run 'for t in ruff mypy shellcheck shfmt lizard jscpd; do command -v $t > /dev/null && echo "$t: $($t --version | head -n 1)" || echo "$t: missing"; done'
run 'cat "$INSTALL/../package.json" && du -sh "$INSTALL" | cut -f1 && df -h --output=avail "$REPO" | tail -n 1'
run 'git -C "$REPO" log --first-parent -40 --format=%p bab9f46 | awk "NF == 1" | wc -l'

echo; echo "== 3. Lines the entry cites"
run 'cd "$REPO" && git ls-tree -r --name-only bab9f46 | grep "\.js$" | while read -r f; do d=$(dirname "$f"); while [ "$d" != . ] && ! git cat-file -e "bab9f46:$d/package.json" 2> /dev/null; do d=$(dirname "$d"); done; [ "$d" = . ] && echo "$f"; done'
run 'cd "$REPO" && git grep -c -E "^(import|export) " bab9f46 -- "evidence/paused-2026-12-08/workflows/*.js"; git grep -c "require(" bab9f46 -- "evidence/paused-2026-12-08/workflows/*.js"'
run 'cd "$REPO" && git rev-parse 9520397:scripts/progress.py f9d6da7:scripts/progress.py && git show f9d6da7:scripts/progress.py | sed -n "205p;256p"'
run 'git -C "$REPO" show bab9f46:apps/api/tsconfig.json | grep -n experimentalDecorators'
