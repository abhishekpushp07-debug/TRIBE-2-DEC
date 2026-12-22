# P002-A.STORE · Current authorization on a resumed part

At 1e077ac the authorization that opened an upload could outlive a
change of account, asset revision or quota. Five cases failed before
this change. The caller can now supply its own session-bound access
check, and the adapter requires it on both signing paths. Only an
explicit true decision allows signing and only another true releases
the URL. Exceptions and missing checks return unavailable. An invalid
part or digest stops before either callback.

The page fixture changes the current account on the last page and
replaces the callback on the input object. The original bound check
still runs and the signer receives zero calls. A quota change stops
a retry. A revision change during the wait for a link suppresses the
response. The initial check, signer and final check see the same
immutable request, including its content length and checksum.

The fixture supplies local decisions and links. The feature must bind
the trusted session, current asset and reservation to the callback.
The store cannot recall a link already delivered. Provider behavior,
authorization at completion and durable retry handling remain open.

The API and preview builds and lint passed. After restoration the
scoped command for [access.log](access.log) passed all 37 cases.

    node --test --test-reporter=spec apps/api/test/storage.test.mjs apps/api/test/storage-{put,resume,parts,pages,finish,access}.test.mjs

All [12 access defects](../P002-A.STORE.mut-storage-access/mutations.json)
and [70 storage defects](../P002-A.STORE.mut-storage/mutations.json)
were caught. The second list binds the new signer as an input.
