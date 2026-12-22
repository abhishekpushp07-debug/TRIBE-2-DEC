# P002-A.K · Command and session lifetimes

The [first](../redlogs/P002-A.K.r5.log) and [database](../redlogs/P002-A.K.r6.log)
runs exposed configurable lifetimes. Remove the five old settings. The API
now recognises twelve keys, including legacy issuer settings. The worker
cleanup under D-181 and retirement of the issuer are separate work.

The [focused results](lifetimes.log) cover the 10-second shutdown budget,
a 10-minute transaction, 30-day personal and 12-hour shared sessions via a
local test issuer and disposable PostgreSQL 18.7. The checks compare stored
timestamps. No external login or deployment was exercised.

A first command records exactly 24 hours from transaction start. Retrying
does not slide the expiry. After moving the stored timestamps into the
past, two callers with the new body both received 201. Only one ran the
effect and the other replayed the outcome. The actor, conflicting body,
outbox and rollback cases also passed. The meter script was adapted and
syntax checked. This run makes no throughput claim.

All [eight lifetime defects](../P002-A.K.mut-lifetimes/mutations.json) and
[nine entry defects](../P002-A.K.mut-entry/mutations.json) were caught.
The results omit the transient identifiers from the concurrency trace.
