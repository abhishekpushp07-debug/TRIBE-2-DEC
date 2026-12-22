# P002-A.STORE · Small private uploads

D-225, R56 and R57. The server allocates the key. The phone supplies a
byte length and the canonical base64 SHA-256 checksum before signing.
Keep the length and both x-amz fields in the signed headers. Use the
private origin only. An upload URL lasts five minutes to allow retries
on a slow connection. The caller must keep the same grant for a retry.
The API receives no file bytes.

The small path accepts 1 through 5,242,879 bytes. See P001-A.N R3 and
its source lines 31, 98 and 120–124. Return invalid on larger, fractional
or empty files or on malformed digests. Return unavailable on provider
failure, another target, unsigned fields or a malformed response. The
client must send the returned headers unchanged, including private ACL.

The three cases first failed in storage.test.mjs before the new export.
The PUT cases now live in storage-put.test.mjs. They use the compiled
module and an offline paid-provider fixture. Both build targets, the
three PUT cases, lint and the double declaration check passed. The shared
storage list caught all 23 defects with both GET and PUT cases.

Pending before use are the SDK and provider proof with these exact
headers, grants after authorization and quotas, final stored object
verification, lifecycle handling, resumable multipart uploads, public
copy processing and purge. There is no live URL, API route or phone
transfer in this change. Review is open.
