# V3 Step 09 (week 2, CATALOGUE AND RELEASES): Quarantine before processing

Engineering p949 + Mission p949. Verbatim.

## ENGINEERING p949
```
try. STEP 09 / WEEK 2 / CATALOGUE AND RELEASES PLAN / 13
Quarantine before processing
Reject stale workers before activation and
deletion
Start with an adversarial schedule
Queue an encode, withdraw consent during processing and finish the old run
after a replacement is ready. Crash the worker between writing a candidate
package and recording completion. Neither retry nor an old success may
activate the obsolete output.
Contracts and facts
Use POST /v1/internal/media/jobs only for authenticated workloads. Bind
assetVersion, generation, profileSet and correlationKey to a stable recipe. Add
inspection_result, consent_revision, media_job and candidate_package linked
to immutable asset_version. Commit inspection requests and downstream
jobs through the transactional outbox.
Worker sequence
Re-read current inspection, consent, purpose and generation before reading
the master and again before activation. Keep outputs private until validated.
Compare the expected generation under lock. A blocked job records a safe
reason and queues cleanup. Recheck references and retention holds before
deleting an exact object version.
Proof
Reconcile package counts, delivery attempts, generation history and deletion
receipts. Pause dispatch on rollback, keep quarantine enforced and replay
eligible jobs only after fresh checks. Verify that a retained source never loses
its last authorized copy.
V23 / Music permission and attribution + Session rules / 997 +
```
## MISSION p{n}
```
try. STEP 09 / WEEK 2 / CATALOGUE AND RELEASES PLAN / 13
Quarantine before processing
A finished upload still needs a decision
When a take changes
An instructor uploads a demonstration with a volunteer speaking in the
background. While processing runs, the volunteer withdraws permission for
that use. A green progress bar would be misleading if it suggested the
instructor could now release the video.
Status that helps
Separate “Received,” “Checking,” “Preparing playback” and “Ready for review.”
Show a precise action only to an authorized creator. For a consent issue, offer
to replace the affected take and review the new version. Give viewers no
private details about the volunteer.
A second problem
An older processing job finishes after the instructor submits a corrected
recording. Its results should never replace the corrected preview. Obsolete
files stay inaccessible while the service checks for other approved uses and
any retention requirement.
Founder test
Withdraw permission halfway through one job and complete another job
twice. Ask for the visible status, a list of playable versions and evidence of
what was actually deleted.
V23 / Music permission and attribution + Session rules / 997 +
```
