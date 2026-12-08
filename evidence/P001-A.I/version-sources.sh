#!/usr/bin/env bash
# P001-A.I, anti-hallucination check 6: each toolchain version of the spike, against the newest stable version its own
# repository lists today. Read-only: fetches public metadata files, writes nothing.
#   bash evidence/P001-A.I/version-sources.sh > evidence/P001-A.I/version-sources.txt
# Google Maven serves AndroidX and the Android Gradle Plugin; Maven Central is read through Google's mirror (D-158);
# Gradle's own version service gives the current Gradle release.
set -euo pipefail
GOOGLE=https://dl.google.com/dl/android/maven2
CENTRAL=https://maven-central.storage-download.googleapis.com/maven2
# used version | repository | group path | artifact
ROWS="9.5.3|$GOOGLE|com/android/tools/build|gradle
2.5.0|$CENTRAL|org/jetbrains/kotlin|kotlin-gradle-plugin
2026.12.00|$GOOGLE|androidx/compose|compose-bom
1.11.1|$GOOGLE|androidx/media3|media3-exoplayer
1.13.0|$GOOGLE|androidx/activity|activity-compose
2.11.1|$GOOGLE|androidx/lifecycle|lifecycle-runtime-compose
1.11.0|$CENTRAL|org/jetbrains/kotlinx|kotlinx-coroutines-core
1.4.1|$GOOGLE|androidx/profileinstaller|profileinstaller
1.5.0|$GOOGLE|androidx/benchmark|benchmark-macro-junit4
1.5.0|$GOOGLE|androidx/baselineprofile|androidx.baselineprofile.gradle.plugin
1.3.0|$GOOGLE|androidx/test/ext|junit
2.4.1|$GOOGLE|androidx/test/uiautomator|uiautomator"
echo "# checked $(date -u +%Y-%m-%dT%H:%MZ); stable = digits and dots only (no alpha, beta, rc, dev, eap or milestone)"
echo "artifact | used | newest stable listed | same? | source"
while IFS='|' read -r used repo group artifact; do
  url="$repo/$group/$artifact/maven-metadata.xml"
  newest=$(curl -sS -L --max-time 30 "$url" | python3 -c '
import re, sys
versions = re.findall(r"<version>([^<]+)</version>", sys.stdin.read())
stable = [v for v in versions if re.fullmatch(r"\d+(\.\d+)*", v)]
print(max(stable, key=lambda v: tuple(map(int, v.split(".")))) if stable else "none listed")')
  echo "${group//\//.}:$artifact | $used | $newest | $([ "$used" = "$newest" ] && echo yes || echo no) | $url"
done <<< "$ROWS"
gradle=$(curl -sS -L --max-time 30 https://services.gradle.org/versions/current |
  python3 -c 'import json, sys; print(json.load(sys.stdin)["version"])')
echo "gradle (distribution) | 9.9.3 | $gradle | $([ "$gradle" = 9.9.3 ] && echo yes || echo no) | https://services.gradle.org/versions/current"
# The Android SDK pins of scripts/p001/android-sdk.sh, against Google's SDK manifest (stable channel only).
MANIFEST=https://dl.google.com/android/repository/repository2-3.xml
curl -sS -L --max-time 60 "$MANIFEST" | python3 "$(dirname "$0")/sdk-manifest.py" "$MANIFEST"
