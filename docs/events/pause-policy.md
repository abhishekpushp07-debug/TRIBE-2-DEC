# Scoped pause: `hold` and `drain` (T14 P3, CS-168; REQ-27..REQ-31)

## What is paused
- One consumer at one version: `security_notice@v1`. This build's version is `consumer.VERSION`.
- A scoped pause stops **new claims for that scope only**.
  - The relay keeps moving events to the outbox.
  - Replay dry runs, inspection and other consumers keep running. Pausing `security_notice@v2` leaves v1 running.
- Each claim records the version and the scope's epoch.
- The T13 whole-kind pause (`ops pause --kind relay|security_notice|replay|all`) is unchanged and independent.

## Commands
```
ops pause  --consumer security_notice@v1 --policy hold|drain --operator NAME --reason TEXT
ops resume --consumer security_notice@v1 --operator NAME --reason TEXT
ops status        # "scopes": {"security_notice@v1": {paused, policy, epoch, state, in_flight, held_outputs}}
```
- `--operator` and `--reason` are required, and `@` is refused in either.
- Every pause and resume is audited on the scope's `events_control` document.
- `state` is one of `running`, `held`, `draining` or `drained`.

## `hold`: stop at once
1. The scope's control document is set to paused, and its **epoch** goes up by one.
2. **Fence:** the fence of every lease that runs this consumer goes up (its own slots and replay's).
   - An attempt in flight now fails every liveness check.
   - It can't commit to a provider call, and its publish is rejected (REQ-28, "by fence").
   - A pass can only continue under a new grant. Each pass reads the pause after its grant, and each claim reads it
     before claiming, so nothing new runs while held.
3. **Epoch:** receipts in flight under that version are marked with the new epoch and `stranded`.

What happens to work that was in flight:
- **Before any call**, the attempt gives its receipt back as due again (`retry`, due now). No call was made, so
  nothing is lost or duplicated.
- **After the call:** the publish is rejected, and the attempt's output is kept as **held work** in `events_staged`
  (`kind: security_notice:held`). It holds IDs, the receipt state it expected, and the result (status, reason code,
  times). It contains no address or content.

## `drain`: finish claimed work, take nothing new
- The scope is set to paused with `policy: drain`. There is no epoch change and no fence change.
- Attempts already past their claim finish and publish normally.
- Every new claim reads the pause first and takes nothing (`paused`).
- `ops status` shows `draining` while receipts are `claimed` or `sending`, then `drained`.

## Resume: reconcile once (REQ-29)
- `ops resume --consumer …` clears the pause and runs `consumer.reconcile`. Any later unpaused pass runs it as well,
  so a held output from an attempt that was still slow at resume time is picked up too.
- **Held outputs:** each one is applied by one compare-and-set on the receipt exactly as the hold left it (status,
  lease, claim, epoch).
  - A second application matches nothing, so each is applied **once**.
  - The held record is then removed.
- **Stranded claims** (claimed, marked, no call made) go back to `retry`, due now.
- Nothing is re-sent:
  - A held output records a call that already happened.
  - A re-claimed row passes every check again: the restriction watermark (REQ-17), the schema (REQ-18) and the final
    receipt (REQ-20).
- **Restricted effects are never reissued.** A restriction set during the pause is written into the receipts at once
  (below), so a released row is closed as `skipped restricted`, never sent.

## Release rollback (REQ-31)
An older build reading the state must reopen nothing.
- **Restrictions** are written into the receipts when they are set (`restrictions.settle`).
  - Every covered event of the entity gets a final `skipped restricted` receipt and leaves the consumer's todo. This
    applies to events open in the outbox and to events still pending on the owner (not yet relayed).
  - A waiting or dead-lettered receipt is closed the same way.
  - Every build, including T13-C1, treats a final receipt as done.
  - Watermarks only rise (`$max`), and nothing removes one.
- **A discarded dead-letter entry** has a final `skipped discarded` receipt, so no build re-runs it.
- **Open dead-letter entries** have left the todo, and older builds only scan the todo.
- **Held records** use their own kind (`security_notice:held`), so an older build's stage sweep doesn't touch them.
- **Limit:** an older build does not know scoped pauses. A rollback during a scoped pause behaves as resumed. Use the
  T13 whole-kind pause, which every build since T13 honours, for any pause that must survive a rollback.
- **Proof:** `test_jrn27_rollback_…` runs the T13-C1 relay and consumer source (taken from git) against the state.
  Only the unrestricted, never-handled event is sent.
