# P006-A.1K · Keep the latest draft within the phone's storage budget

The old writer requested the key and copied the whole encoded draft before
checking the size. The writer now subtracts the serialized header from the
1,048,576-byte plaintext limit. It rejects impossible lengths first, then
encodes into at most the remaining space. It requests a key only when the
entire text fits. The format, retry identity and read limit stay the same.

The [JVM checks](android.log) start with an empty queued draft, measure its
file overhead, then fill the record with Hindi text, an emoji and ASCII.
The exact fit reloads with the same operation ID. Its file includes 12
bytes for the IV and 16 for the authentication tag. One more byte keeps
the new revision and its queued operation in memory. A fresh store cannot
restore the superseded revision. Memory-only edits can still be lost if the
app process ends before the next successful save or upload.

The [six mutations](../../P006-A.1K.mut-budget/mutations.json) target the
record limit in both directions, partial encoding, malformed text, early
key access and the space needed for Hindi. These checks use temporary files
and a generated JVM key. Device keystore and network behavior remain outside
this check.
