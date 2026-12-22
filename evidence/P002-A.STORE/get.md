# P002-A.STORE · Returned private read grant

R62. At 5456bd9 the request asked for two minutes, but the API could
return a grant with a different lifetime. The new regression failed
with private-read where the caller should receive unavailable.

Check the exact origin and key before parsing the operation fields.
Require one 120-second expiry, a host-only signed header list, one
nonempty signature field and no multipart coordinates. Keep additional
SDK fields and the original URL. Count the mint only after validation.
A rejected grant just below the threshold cannot raise a false alert.

Eight read checks passed. The API and its preview build passed. The
shared storage checks caught all 44 planted defects across 18 cases.
This is a local supplier double. The SDK and provider remain responsible
for signing and enforcement. Authorization, the real provider round trip
and the independent review are still pending.
