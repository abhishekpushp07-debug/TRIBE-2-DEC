# P002-A.K and A.N · Request limits

The public entry builds fresh rolling limits for each listener. It reads
none of the three old RATE_LIMIT settings. Remove them from service
configuration. The excluded fixture executable still accepts the small
budgets needed for the process checks. Only that executable reports counts.

In the [red run](../redlogs/P002-A.K.r4.log) the registry retained the
old setting and the second public request was limited. After rebuilding,
the same two loopback requests returned 404 for the absent fixture route
in both normal and preview builds. The built preview and config JavaScript
contain none of the three old setting names.

The [results](limits.log) include a fixed clock check for the 300 and
1,200 request windows at 59,999 and 60,000 ms and a 10,000-key bound
per map. The two process cases on an isolated local database exercise
custom limits and forwarded IP boundaries. The [nine defect cases](../P002-A.K.mut-entry/mutations.json)
cover the entry and limit changes. The network provider and trust hop
count still need independent verification before deployment.
