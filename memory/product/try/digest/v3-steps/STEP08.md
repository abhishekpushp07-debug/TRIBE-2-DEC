# V3 Step 08 (week 2, CATALOGUE AND RELEASES): One interruption-safe upload

Engineering p948 + Mission p948. Verbatim.

## ENGINEERING p948
```
try. STEP 08 / WEEK 2 / CATALOGUE AND RELEASES PLAN / 13
One interruption-safe upload
Reserve once and send bytes directly to the
private edge
API boundary
POST /v1/uploads accepts draftId, expectedBytes, sourceDigest and purpose
under an idempotency key. Return uploadId, authenticated transfer location
and expiry. Propose POST /v1/uploads/{id}/complete for a separately keyed
finalization. NestJS handles metadata only. Use an offset-based resumable
protocol at the private edge.
First failures
Drop the acknowledgement after an accepted chunk. Resume using the
server’s offset. Try a different file, changed purpose, expired session and
second account. Reject stale writes and prevent any other account from
learning the original offset. Race two completion calls after the last byte.
Persistence
Bind upload_intent to owner, session family, draft, fingerprint, quota
reservation and expiry. Confirm actual length and independently computed
digest through trusted edge evidence. Commit a single private asset_version,
reservation settlement and inspection outbox record together. Return the
original receipt on a matching retry.
Evidence
Show edge byte counts, API body sizes, direct transfer requests and one
completion row. Pause new transfers on rollback and reconcile existing
reservations before cleanup.
V08 / From finished upload to dependable release + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 08 / WEEK 2 / CATALOGUE AND RELEASES PLAN / 13
One interruption-safe upload
A train tunnel should cost seconds of
upload
On the train
Arjun records a vertical lesson and starts sending the file before the train
reaches a long tunnel. His progress screen shows how much the service has
received, which draft will receive it and whether he may safely leave the
screen. The original stays on his phone.
Back online
The progress indicator restores the last confirmed position. If the server
received more than the phone remembers, continue from the confirmed
offset. If the file has changed, ask Arjun to start a separate transfer. Keep the
existing draft intact.
What completion means
At the end show “Upload received. Checking the recording.” There is still no
public link. When the last acknowledgement is lost, show “Checking upload
status” and retrieve the existing result.
Founder demonstration
Interrupt the same upload twice. Switch to another account before
reconnecting. Only the original authorized creator may resume. Compare
transferred bytes and show a single received recording after repeated taps.
V08 / From finished upload to dependable release + Session rules / 997 +
```
