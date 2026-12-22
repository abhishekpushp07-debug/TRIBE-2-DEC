# P002-A.STORE · Private reads

D-225 and D-186, R54–R55. Each key uses 16 random bytes. Keep the
human name and actor in the database. Construct the reader once per
private bucket on the single API process. Check access to the current
asset revision before requesting a link. A two-minute lifetime allows
an image load and a retry. A link already issued can survive a change
of access until expiry. The actual signer has to enforce this lifetime.

Return a URL only if it survives a round trip on the exact BLR1 origin
and raw object path. Neither key, bucket, link nor provider error goes
to the rate log. The logger receives counts and the interval. Failures
at the extra alert sink get their own event. If writing to the log
throws, the next rate event carries the missed count.

Count completed mints in (now − 1000 ms, now], one slot per millisecond.
Clamp a backward clock step until the clock catches up. Expire old slots
on the next mint. At 400 or more successes emit at most once per second.
Reads continue during an alert. Restarting the process resets the counter.
Revisit the metric before scaling to multiple instances.

The first red log covers the absent module. The compiled module passed
seven local cases, including busy and broken reporting, on Node 24.22.3.
The program calling the logger uses the API logger directly. The preview
build and the paid-double declaration check passed. The mutation command
and the list of bound inputs are in specs/P002/defects/storage.json.

No bucket or endpoint is live. The paid-provider fixture only confirms
the request and response contract. Actual provider signing, bucket and
lifecycle settings, caller authorization, uploads, public processing and
purge, external monitoring and independent review remain open.

On the first run, 12 of 13 planted defects were caught. A different
object had a shorter path, so the length guard alone could reject it.
With a second opaque key of the same length the check caught all 13.
