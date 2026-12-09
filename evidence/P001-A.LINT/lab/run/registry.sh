#!/usr/bin/env bash
# The PyPI and OSV reads behind D-NEW-LINT's lizard and shellcheck-py line, and lizard's packaged licence; reaches
# pypi.org and api.osv.dev only. Needs LIZ (the bin folder of a venv with lizard 1.26.1 installed from PyPI).
set -u
export LIZ
run() { printf '\n$ %s\n' "$1"; bash -c "$1" 2>&1; printf '[exit %s]\n' "$?"; }
export PYPI='import json, sys
d = json.load(sys.stdin); i = d["info"]; v = i["version"]
first = lambda files: min(f["upload_time"] for f in files)
print("latest", v, "uploaded", first(d["releases"][v]))
print("license:", i.get("license"), "| license_expression:", i.get("license_expression"))
print("license classifiers:", [c for c in i["classifiers"] if c.startswith("License")])
for f in d["urls"]: print(f["packagetype"], f["filename"], f["size"])
since = sorted((first(fs), r) for r, fs in d["releases"].items() if fs and first(fs) > "2026-06-12")
print("releases first uploaded after 2026-06-12:", len(since), [r for _, r in since])'

run 'date -u +%Y-%m-%dT%H:%MZ'
for p in lizard shellcheck-py; do run "curl -sS https://pypi.org/pypi/$p/json | python3 -I -c \"\$PYPI\""; done
for pv in lizard:1.26.1 shellcheck-py:0.11.0.1; do
  run "curl -sS -X POST -d '{\"package\": {\"name\": \"${pv%%:*}\", \"ecosystem\": \"PyPI\"}, \"version\": \"${pv#*:}\"}' https://api.osv.dev/v1/query; echo"
done
run '"$LIZ/lizard" --version && cat "$LIZ"/../lib/python3*/site-packages/lizard-1.26.1.dist-info/licenses/LICENSE.txt'
