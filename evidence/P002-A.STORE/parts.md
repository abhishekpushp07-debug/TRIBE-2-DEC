# P002-A.STORE · Part grants

R60 and R61. The caller supplies a private object record from the
authorized session and the complete provider listing for this upload.
Only the part number and canonical SHA-256 digest come from the phone.
Bind the key and upload ID before the first grant. Use one missing set
for this reconciliation. Its lifetime ends when the listing changes,
the user loses access or the request ends. Reload the provider list on
resume. A previously granted part may be retried within this snapshot.

The signed UploadPart URL must use the private origin, that key and
exactly one matching upload ID and part number. Bind the server-derived
byte length and checksum for five minutes. A small, standalone PUT
cannot include either multipart coordinate. Set the private ACL when
initiating the upload. The part request only takes length and checksum
headers.

All four cases failed before implementation. The compiled API and
preview built locally and all four passed. The refreshed shared list
caught 40 of 40 planted defects across 17 storage tests. The synthetic
upload ID includes reserved characters. There were no remote calls.

Before connecting a phone, verify the approved SDK with the actual
origin. Creation with private ACL, provider ListParts pagination, the
access check, idempotent completion with ETags, content checks and
abort/lifecycle handling still need integration and review.

Two appearances of the synthetic PUT URL were redacted in the initial
failure log before publication. The original log SHA-256 is
1e0dd7e933e1078b1666b32213141c2c6769d69767af086496fbb40bc13b359c.
