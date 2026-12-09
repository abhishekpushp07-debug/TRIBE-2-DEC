#!/usr/bin/env bash
# usage: V=<folder holding gk/, logs/ and runs/> run_detekt.sh <name> [gradle args...]  -> logs/dk-<name>.log and runs/<name>/ (reports)
set -u
V=${V:?}
GR=$(ls -d ~/.gradle/wrapper/dists/gradle-9.9.3-bin/*/gradle-9.9.3/bin/gradle | head -1)
name=$1; shift
cd "$V/gk" || exit 2
rm -rf fixture/build/reports/detekt
"$GR" --offline --console=plain --continue --rerun-tasks :fixture:detekt :fixture:detektMain "$@" > "$V/logs/dk-$name.log" 2>&1
code=$?
sed -i '/^Picked up /d' "$V/logs/dk-$name.log"
rm -rf "$V/runs/$name"; mkdir -p "$V/runs/$name"
cp -r fixture/build/reports/detekt/. "$V/runs/$name/" 2>/dev/null
echo "== $name exit=$code; reports: $(ls "$V/runs/$name" | tr '\n' ' ')"
grep -E "^> Task :fixture:detekt|Analysis failed|BUILD (SUCCESSFUL|FAILED)|led to an exception|Invalid config|Property .* is misspelled|does not exist" "$V/logs/dk-$name.log" | head -20
