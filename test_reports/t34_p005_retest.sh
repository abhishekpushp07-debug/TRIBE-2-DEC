#!/usr/bin/env bash
# Iteration 34: retest of the P005 fixes from iteration 33 (scan-logs .md, evidence-pack mixed green, gate src/testing,
# founder-check columns, ops sweep-keys --batch validation). Works in /tmp only; any planted file in /app is removed.
cd /app
pass=0; fail=0
ok() { echo "PASS: $1"; pass=$((pass+1)); }
ko() { echo "FAIL: $1"; fail=$((fail+1)); }
T=$(mktemp -d)

# --- HIGH 1 (JRN-1406): scan-logs reads .md and flags planted secrets; numbers-lint flags an unlabelled number
cp memory/product/try/P005/report.md "$T/report.md"
node scripts/scan-logs.mjs "$T/report.md" >/dev/null && ok "committed report copy is clean" || ko "committed report copy not clean"
for kind in email bearer ghp xoxb sk apitoken; do
  cp memory/product/try/P005/report.md "$T/r-$kind.md"
  case $kind in
    email) echo "contact: person.name@example.org" >> "$T/r-$kind.md"; want=email;;
    bearer) echo "Authorization: Bearer abcdefABCDEF123456" >> "$T/r-$kind.md"; want=bearer;;
    ghp) echo "token ghp_$(printf 'A%.0s' {1..36})" >> "$T/r-$kind.md"; want=provider_token;;
    xoxb) echo "slack xox""b-1234567890-abcdefghij" >> "$T/r-$kind.md"; want=provider_token;;
    sk) echo "key sk-$(printf 'b%.0s' {1..32})" >> "$T/r-$kind.md"; want=provider_token;;
    apitoken) echo "api_token=Zx9QwErTyUiOp1234" >> "$T/r-$kind.md"; want=key_value_secret;;
  esac
  out=$(node scripts/scan-logs.mjs "$T/r-$kind.md"); rc=$?
  [ $rc -ne 0 ] && echo "$out" | grep -q "$want" && ok "scan-logs flags $kind ($want) in .md" || ko "scan-logs missed $kind: rc=$rc $out"
done
cp memory/product/try/P005/report.md "$T/num.md"; echo "The p95 was 230 ms on the pod." >> "$T/num.md"
out=$(node scripts/numbers-lint.mjs "$T/num.md"); [ $? -ne 0 ] && echo "$out" | grep -q "unlabelled" && ok "numbers-lint flags unlabelled number" || ko "numbers-lint: $out"
node scripts/numbers-lint.mjs memory/product/try/P005/report.md >/dev/null && ok "committed report passes numbers-lint" || ko "committed report fails numbers-lint"
node scripts/scan-logs.mjs memory/product/try/P005/report.md >/dev/null && ok "committed report passes scan-logs" || ko "committed report fails scan-logs"

# --- HIGH 2 (JRN-1409): evidence-pack refuses mixed green, valid pack has 6 non-empty files incl. untracked migration
RED="$T/red.log"; printf 'not ok 1 - x\n  AssertionError [ERR_ASSERTION]: boom\nℹ tests 1\nℹ pass 0\nℹ fail 1\n' > "$RED"
GOOD="$T/green.log"; printf 'ℹ tests 3\nℹ pass 3\nℹ fail 0\nℹ skipped 0\nℹ todo 0\nℹ tests 2\nℹ pass 2\nℹ fail 0\nℹ skipped 0\nℹ todo 0\n' > "$GOOD"
MIX="$T/mix.log"; printf 'ℹ tests 3\nℹ pass 3\nℹ fail 0\nℹ skipped 0\nℹ todo 0\nℹ tests 2\nℹ pass 1\nℹ fail 1\nℹ skipped 0\nℹ todo 0\n' > "$MIX"
MIXSK="$T/mixsk.log"; printf 'ℹ tests 3\nℹ pass 3\nℹ fail 0\nℹ skipped 0\nℹ tests 2\nℹ pass 1\nℹ fail 0\nℹ skipped 1\n' > "$MIXSK"
BASE=$(node -e 'console.log(require("/app/gate.config.json").base)')
for g in "$MIX" "$MIXSK" "$RED"; do
  E="$T/ev-$(basename $g .log)"
  EVIDENCE_DIR="$E" node scripts/evidence-pack.mjs Z99 --base "$BASE" --red "$RED" --green "$g" --device "web" >/dev/null 2>&1; rc=$?
  [ $rc -ne 0 ] && [ ! -e "$E" ] && ok "evidence-pack refuses $(basename $g), nothing written" || ko "evidence-pack accepted $(basename $g) rc=$rc"
done
E="$T/ev-good"
EVIDENCE_DIR="$E" node scripts/evidence-pack.mjs Z99 --base "$BASE" --red "$RED" --green "$GOOD" --device "Expo web, Chromium arm64" >/dev/null 2>&1 && ok "valid pack written" || ko "valid pack refused"
n=$(find "$E/Z99" -type f -size +0 | wc -l); [ "$n" = 6 ] && ok "six non-empty files" || ko "files=$n"
grep -q "db/migrations/0004_key_sweep.sql" "$E/Z99/restore.md" && ok "restore.md lists 0004_key_sweep" || ko "restore.md missing 0004"
grep -q "db/migrations/0004_key_sweep.sql" "$E/Z99/scope.md" && grep -q "packages/fixtures/src/concurrency.ts" "$E/Z99/scope.md" && ok "scope.md lists untracked files" || ko "scope.md missing untracked files"

# --- minor: ops.js sweep-keys --batch validation (exit 2 before any DB work; worker URL only to pass config load)
set -a; . /app/.pgdata-app.env; set +a; export DATABASE_URL="$PG_APP_WORKER_URL"
for b in -1 0 abc 2.5 10001; do
  node apps/worker/dist/src/ops.js sweep-keys --batch "$b" >/dev/null 2>"$T/ops.err"; rc=$?
  [ $rc -eq 2 ] && ok "sweep-keys --batch $b exit 2" || ko "sweep-keys --batch $b exit $rc $(head -c 200 $T/ops.err)"
done

# --- minor: founder-check A01 has separate columns
out=$(node scripts/founder-check.mjs A01); echo "$out" > "$T/fc.md"
echo "$out" | grep -q "| # | Do this | You should see | Pass? |" && ok "founder-check header" || ko "founder-check header"
rows=$(echo "$out" | grep -cE '^\| [1-6] \| [^|]+ \| [^|]+ \| \[ \] pass \|$'); [ "$rows" = 6 ] && ok "6 rows with both columns non-empty" || ko "rows ok=$rows"

# --- minor: gate treats src/testing as production
mkdir -p apps/worker/src/testing; echo "export const planted = 1;" > apps/worker/src/testing/planted.ts
out=$(node scripts/gate.mjs check); rc=$?
rm -f apps/worker/src/testing/planted.ts
[ $rc -ne 0 ] && echo "$out" | grep -q "apps/worker/src/testing/planted.ts" && ok "gate fails naming src/testing/planted.ts" || ko "gate: rc=$rc $out"
node scripts/gate.mjs check >/dev/null && ok "gate green after cleanup" || ko "gate still red after cleanup"

echo "TOTAL pass=$pass fail=$fail (tmp $T)"
[ $fail -eq 0 ]
