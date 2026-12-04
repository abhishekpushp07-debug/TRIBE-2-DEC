#!/bin/sh
# Tribe 10 saved checks (copied from phase-009), one after another (REQ-30: never two suites at once). Usage: regress.sh <out-dir> [extra pytest paths]
cd /app/backend || exit 1
OUT=$1; shift; mkdir -p "$OUT"; : > "$OUT/summary.txt"
timeout 120 python tests/harness/run.py --profile read-only --runs-dir /tmp/t10_harness > "$OUT/harness.txt" 2>&1
echo "harness read-only exit=$? $(grep -E '^hygiene' "$OUT/harness.txt")" >> "$OUT/summary.txt"
for s in modules/identity/tests modules/platform_flags/tests modules/platform_release/tests \
         "tests/test_t8c2_one_404.py tests/test_t8c3x_no_oracle.py" "$@"; do
  n=$(echo "$s" | cut -d' ' -f1 | tr '/' '_')
  timeout 600 python -m pytest $s -q -p no:cacheprovider > "$OUT/$n.txt" 2>&1
  echo "$s exit=$? $(tail -1 "$OUT/$n.txt")" >> "$OUT/summary.txt"
  sleep 10
done
echo DONE >> "$OUT/summary.txt"
