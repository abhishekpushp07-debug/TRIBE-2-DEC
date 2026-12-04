# Emergent Object Storage: proven capabilities (Tribe 16 P0)

Status: **proof of concept, backend only.** No route, UI or product behaviour uses this yet (REQ-58).
Client: `backend/modules/platform_storage/client.py`. Proof: `backend/storage_poc.py` (`--part base`, then `--part extra`).
Evidence: `docs/evidence/tribe/phase-016/P0/` (`results.json`, `results_extra.json`, `list_pagination.json`, `list_cap.json`).
Measured 2026-12-04 from the preview container against `integrations.emergentagent.com`.

## How it is called

- `POST /objstore/api/v1/storage/init` with body `{"emergent_key": EMERGENT_LLM_KEY}` returns a session `storage_key`.
  This took 1.1 s once. The key is minted once per process and kept in memory only.
- Every object call sends the `X-Storage-Key` header to `/objstore/api/v1/storage/objects/<path>`.
- Neither key is printed, logged or written. `client.redact()` removes both from any response text kept as evidence (Q-3).
- Evidence files shorten each 32-hex MD5 etag to `md5:<first 12 hex>…`. That is still enough to tell etags apart, and it keeps them below the evidence-hygiene long-token rule.
- Paths are relative and must start with `tribe/`; the client refuses anything else. All P0 objects are under `tribe/poc/<run>/`.

## Capability table (Q-1: every row is proven; none is unverified)

| Capability | Result | Evidence |
|---|---|---|
| put | **Supported.** `PUT /objects/<path>` returns `200 {"path","size","etag"}`. The etag is a quoted MD5, in the body only, not in a header. | `results.json` → `checks.put_get.put` |
| get | **Supported.** `200`, bytes identical, with `ETag` and `Last-Modified` headers. | `checks.put_get` (`bytes_equal: true`) |
| delete | **Not supported.** `DELETE` returns `405` with an empty body, and the object can still be read afterwards (`200`). Objects cannot be removed by us. | `checks.delete` |
| list | **Supported, limited.** `GET /objects?prefix=<p>` returns `{"objects":[{path,size,content_type,etag,last_modified}],"is_truncated"}`, in lexicographic order. `max_keys` lowers the page size. Each page holds **at most 1000 objects**: `max_keys=1100` and `max_keys=5000` both still return 1000. **There is no continuation**: `start_after`, `continuation_token`, `marker`, `cursor` and `after` are all ignored and return the same first page. So more than 1000 objects under one prefix cannot be listed. The listing's `content_type` is always `""`, even when a type was set. An empty prefix gives `200 {"objects":[],"is_truncated":false}`. A prefix with no trailing slash, `GET /objects/<prefix>/`, returns `404 not_found`. | `results.json` → `checks.list`; `results_extra.json` → `checks.list_shape`, `checks.list_empty_prefix`; `list_pagination.json`; `list_cap.json` (1076 objects written, listing stops at 1000 with `is_truncated: true`) |
| Signed or expiring URLs | **Not supported.** `POST /objects/<p>/sign` returns `405` and `POST /presign` returns `404`. `?signed=1&expires=60` is ignored and returns the object (still authenticated). A request with no key gets `400 bad_request`, `"X-Storage-Key header is required"`. Every read must go through a holder of the storage key, which for us means the backend. | `checks.signed_url`, `checks.unauthenticated_get` |
| Content type | **Stored and returned as sent**, including parameters and custom types (`text/csv; charset=utf-8`, `application/x-tribe-custom`). A PUT with no `Content-Type` is served as `application/octet-stream`. Nothing is sniffed and nothing is validated, so the type is whatever the caller claims. | `checks.content_type` |
| Maximum object size | **No limit reached up to 1 GiB.** Single PUTs of 10, 25, 50, 100 and 200 MB (in memory), and of 500 MB and 1 GiB (streamed from a file with `Content-Length`), all returned `200`. The 500 MB and 1 GiB objects were read back at full size. 1 GiB took a 28.6 s put and a 21.0 s get. **No service size limit exists below 1 GiB, so any cap has to be set by the product.** | `checks.max_size`; `results_extra.json` → `checks.max_size_beyond_200mb` |
| Overwrite of the same path | **Silent last-writer-wins.** A second PUT returns `200` with a new etag, and a GET returns the new bytes. | `checks.overwrite` (`get_after: "two"`, `etag_changed: true`) |
| Conditional write | **Not supported, and the headers are ignored.** `If-None-Match: *` on an existing object and `If-Match: <stale etag>` both return `200` and overwrite (final content `"four"`). No create-only or compare-and-swap write exists. | `checks.conditional` |
| Versioning | **Not supported.** `?versionId=` and `?version=` are ignored and return the current bytes (`200`). Overwritten bytes are gone. | `checks.conditional.get_version_param`; `results_extra.json` → `checks.version_params` |
| Range read | **Not supported.** `Range: bytes=0-4` returns `200` with the full body, not `206`. | `checks.range_get` |
| Multipart or resumable upload | **Not supported.** S3-style `POST ?uploads` returns `405`. A `Transfer-Encoding: chunked` PUT (a body with no length) returns `500 internal_server_error`. Uploads must be one PUT with a known `Content-Length`. A failed upload restarts from zero. | `checks.multipart` |
| Error: oversize object | **None observed.** A 1 GiB PUT was accepted, so no oversize error exists to document (see maximum object size). | `checks.max_size_beyond_200mb` |
| Error: wrong path | `404`, `application/json`, `{"error":"Object not found","message":"Object does not exist at this path","code":"not_found"}`. | `checks.errors.wrong_path_get` |
| Error: bad storage key | `503`, `text/plain`, `Service temporarily unavailable`. This is **indistinguishable from a real outage**. It repeated 5 of 5 times with junk keys and 3 of 3 with well-formed hex keys. | `checks.errors.bad_storage_key`; `results_extra.json` → `checks.bad_storage_key_x5`, `checks.bad_storage_key_wellformed_x3` |
| Error: missing storage key | `400`, `application/json`, `{"error":"Bad request",...,"code":"bad_request"}`. | `checks.errors.missing_storage_key` |
| Error: bad platform key at `/init` | `401`, `application/json`, `{"error":"Invalid emergent key",...,"code":"unauthorized"}`. | `checks.errors.bad_emergent_key_init` |
| Error: concurrent load | Writing 1100 tiny objects with 8 concurrent writers gave 24 client-side `ConnectTimeout`s (30 s timeout, 2.2%). The other 1076 succeeded. | `list_cap.json` → `put_results` |

## Latency (Q-2): 30 runs each, sequential, random bytes, preview container

| Size | put p50 | put p95 | get p50 | get p95 | Source |
|---|---|---|---|---|---|
| 100 KB | 121.8 ms | 200.4 ms | 72.1 ms | 113.8 ms | run 1, `results.json` → `latency` |
| 5 MB | 276.7 ms | 608.8 ms | 145.4 ms | 397.6 ms | run 1 |
| 100 KB | 110.9 ms | 167.0 ms | 73.1 ms | 101.3 ms | run 2, `results_extra.json` → `latency` (every sample kept) |
| 5 MB | 214.1 ms | 549.6 ms | 133.9 ms | 329.3 ms | run 2 |

In run 1 the 5 MB put mean was 2595 ms against a p95 of 609 ms, which means at least one put stalled for tens of seconds.
Run 1 did not keep per-sample times, so the stall is known only from the mean. Run 2 kept every sample; its worst 5 MB put was 630 ms.
Together with the `ConnectTimeout`s under concurrency, this means occasional multi-second stalls happen. P1 should use explicit timeouts and retries.

## Clean-up

Delete is not supported, so **no test object could be removed.** Everything written is left in place under `tribe/poc/`:

- `tribe/poc/a234a924/` (run 1): 73 objects, listed in `results.json` → `cleanup.left_in_place`. They include 10, 25, 50, 100 and 200 MB objects.
- `tribe/poc/0bc6981d/` (run 2): listed in `results_extra.json` → `cleanup.left_in_place`. They include 500 MB and 1 GiB objects.
- `tribe/poc/c91a7a05/cap/00000` to `01099`: 1076 one-byte objects (the 24 timed-out writes were never stored), written by `list_cap.json`.

## Constraints these results set for P1–P6

1. Without delete, writes are permanent. Retention, erasure and "forget" have to be logical (a tombstone in Mongo plus a refusal to serve), not physical.
2. Without conditional writes or versioning, the storage path cannot be the source of truth for concurrency. Use immutable, unique, content-addressed paths that are never overwritten, and keep authority and revision state in Mongo.
3. Without signed URLs, every download is proxied by the backend under its own authorisation check.
4. Without a size limit or multipart upload, the product sets its own maximum size, enforced before the PUT, and uploads are a single PUT with a known length.
5. List cannot page past 1000 objects, so it cannot be an inventory. Mongo is the index.
6. Content type is whatever the caller claims. Allowed types must be checked by the product.
7. A bad key returns `503`, which looks like an outage. Health and alerting must not take "503 from storage" as proof the service is down; check `/init` instead.
