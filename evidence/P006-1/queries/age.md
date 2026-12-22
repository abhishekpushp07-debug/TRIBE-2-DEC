# P006-A.1J · Summary lifetime at delivery

R38. A public summary on a personal phone used the time sampled
before file access. A slow key lookup or a delay in resuming the
caller could deliver the summary at its deadline. Both cases returned
the stale text at ad01cc5.

Carry the existing monotonic deadline out of the decoded record.
Check it after decoding and again as control returns to the caller.
At the exact deadline the caller receives a miss. A record expiring
during decoding is removed immediately. One that expires after leaving
the disk thread is removed on the next read. A newer request on that
landing takes precedence, including one that ends in denial.

The [query checks](age.log) used a controlled clock, a queued
continuation and a temporary directory. The one-millisecond boundary
remained readable. The nine earlier cases cover shared phones, stale
sessions, cleanup, unreadable input and 200 account-switch timings.
All [six defects](../../P006-A.1J.mut-age/mutations.json) were caught.
No storage format change, network, account, screen or physical device
was involved. AndroidKeyStore timing still needs a device.
