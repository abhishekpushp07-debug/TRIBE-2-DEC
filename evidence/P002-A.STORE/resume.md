# P002-A.STORE · Multipart resume

The server must supply the original size from the authorized upload
record and combine every ListParts page from that same upload. Pass
truncated=false only when that list is final. Part numbers start at
one. Use the same plan with an empty final list at startup and at each
resume with the full current list. Never accept the phone's inventory.

The function builds the missing set in ascending order, then removes
the number of each correctly sized part once. A duplicate, an invalid
number or a mismatched length makes the listing unusable. At most
10,000 numbers are tracked. Each part has at least 5 MiB except the
last. Once that size would need over 10,000 parts, use the smallest
whole number of bytes that fits the count. At 5 TB this gives
10,000 parts of 500,000,000 bytes. No file content is allocated.

The tests cover both size boundaries, short and exact final parts,
crossing 10,000 minimum-sized parts, and complete, partial, missing,
duplicate and incorrectly sized entries. They use metadata only.
The fixture simulating 5 TB does not transfer data. Three cases passed
on the compiled module. The API and preview compiled. The refreshed
list exercises all three storage paths because they share one source.

An empty missing list never publishes the upload. Actual ListParts
pagination, signing only missing parts, provider checksum and ETag
checks, idempotent completion, abort and private-bucket lifecycle
enforcement remain open before connecting a client.
