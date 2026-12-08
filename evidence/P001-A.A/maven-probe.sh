#!/bin/bash
# 20 sequential GETs of the same Kotlin metadata file from Maven Central and from Google's mirror; counts of HTTP statuses.
# -q comes first, so curl reads no config file. curl's standard error is dropped; a failed request prints 000.
P=maven2/org/jetbrains/kotlin/kotlin-stdlib/maven-metadata.xml
for host in repo.maven.apache.org maven-central.storage-download.googleapis.com; do
  printf '%s:' "$host"
  for i in $(seq 20); do curl -q -s -o /dev/null --max-time 10 -w '%{http_code}\n' "https://$host/$P" 2>/dev/null; done | sort | uniq -c | awk '{printf " %s x %s", $2, $1} END {print ""}'
done
