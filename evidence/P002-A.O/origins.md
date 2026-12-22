# P002-A.O · Credentialed browser access

CORS_ALLOWLIST takes comma-separated, serialized HTTP and HTTPS origins
with their exact ports. Surrounding spaces are ignored. Use a bare origin,
without a slash, path, wildcard, account information, query or fragment.
A malformed entry grants nothing. Other valid entries still work. The
listener parses its list once and looks up each request in the resulting set.

The [initial failures](../redlogs/P002-A.O.r2.log) showed that listing a
wildcard could produce a credentialed wildcard response. A disallowed
preflight received 204 and the response without a grant lacked Origin in
Vary. The [three loopback cases](origins.log) now confirm the configured
origins, denials, existing Vary values and no-store. A refused preflight
returns the existing 403 problem. Ordinary requests without a browser
grant can still reach the route. Session and account checks remain separate.

The [entry defects](../P002-A.K.mut-entry/mutations.json) include five
changes to origin handling. All fourteen were caught. These checks used
local synthetic headers and no live deployment.
