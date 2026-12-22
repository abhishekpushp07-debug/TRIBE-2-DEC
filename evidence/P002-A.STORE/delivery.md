# P002-A.STORE · One authorized completion attempt

At 8f56488 the adapter could prepare a manifest. Six new cases failed
before it could send it. The server now binds a valid command key,
object, upload and expected bytes to a frozen record for the claim.
Only a dispatch reservation can start listing. A simultaneous second
caller gets pending. A completed command replays without trying to
list a consumed upload. A reused key with changed input conflicts.

The owner changes during one listing. The original permission check
runs after validation and prevents delivery. On success it sees the
same frozen manifest and receipts as the completion callback. Only a
confirmed reply for that bucket and object returns success. Missing,
foreign and lost replies each return reconcile after one attempt.

The local fixture supplies the trusted actor and operation decisions
and normalized storage replies. The caller still owns durable claims,
outbox recovery and reconciliation. No remote storage or SDK was used.

The API and preview builds and lint passed. After restoration the
scoped command for [delivery.log](delivery.log) passed all 43 cases.

    node --test --test-reporter=spec apps/api/test/storage.test.mjs apps/api/test/storage-{put,resume,parts,pages,finish,access,delivery}.test.mjs

All [20 completion defects](../P002-A.STORE.mut-storage-delivery/mutations.json),
[12 access defects](../P002-A.STORE.mut-storage-access/mutations.json)
and [70 storage defects](../P002-A.STORE.mut-storage/mutations.json)
were caught. Each list binds the command key check and completion code.
