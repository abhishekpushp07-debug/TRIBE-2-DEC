#!/usr/bin/env bash
# P001-A.I, anti-hallucination check 6: every version and pin that the spike and the installer use, against what its own
# source publishes today. Nothing is copied here: catalog-versions.py reads the spike's gradle/libs.versions.toml and
# gradle-wrapper.properties, sdk-manifest.py reads the pins of scripts/p001/android-sdk.sh. Read-only: it fetches public
# files and writes only into a temporary folder that it removes.
#   bash evidence/P001-A.I/version-sources.sh > evidence/P001-A.I/version-sources.txt
# Google Maven serves AndroidX, the Android Gradle Plugin and its plugin markers; Maven Central is read through Google's
# mirror (D-158); Gradle's version service gives the current Gradle; Google's SDK manifest lists the SDK packages.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/../.." && pwd)"
MANIFEST=https://dl.google.com/android/repository/repository2-3.xml
echo "# checked $(date -u +%Y-%m-%dT%H:%M:%SZ). Stable: in Maven, digits and dots only (no alpha, beta, rc, dev, eap or"
echo "# milestone); in the SDK manifest, on its stable channel with no preview and no codename (sdk-manifest.py)."
echo "kind | item | used | at source | same? | source"
rows="$(python3 "$here/catalog-versions.py" "$here/spike-project"
  curl -fsSL --max-time 60 "$MANIFEST" |
    python3 "$here/sdk-manifest.py" "$MANIFEST" "$root/scripts/p001/android-sdk.sh" "$here/spike-project/gradle/libs.versions.toml")"
echo "$rows"
# The counts the report quotes, computed from the rows above
echo "$rows" | awk -F' [|] ' '/^#/ { skipped++; next }
  { rows++; kind[$1]++; same[$5]++ }
  END { printf "# %d rows: %d libraries, %d plugins, %d Gradle, %d SDK, %d AGP, %d CLI; same: %d yes, %d no, %d n/a;",
          rows, kind["library"], kind["plugin"], kind["gradle"], kind["sdk"], kind["agp"], kind["cli"],
          same["yes"], same["no"], same["n/a"]
        printf " %d catalogue libraries without a version of their own\n", skipped }'
