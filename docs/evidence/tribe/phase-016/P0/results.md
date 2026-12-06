# Tribe 16 P0: Emergent Object Storage proof of concept

Scope: REQ-58 to REQ-61 (proof only), Q-1 to Q-3. A backend client and a proof script. No route, no UI, no product
behaviour.

## What was added
- `backend/modules/platform_storage/{__init__,client}.py`: `init`, `put`, `get`, `request` and `redact`. Paths are
  refused unless they start with `tribe/`. The platform key comes from `EMERGENT_LLM_KEY` in the environment, and the
  session storage key is held in memory only.
- `backend/storage_poc.py`: `--part base` writes `results.json`, and `--part extra` writes `results_extra.json`.
  Two inline probes for list paging and the page cap wrote `list_pagination.json` and `list_cap.json`.
- `docs/storage/emergent-object-storage.md`: the capability table, latency and clean-up, plus the constraints these
  results set for P1 to P6.

## Findings (full table and evidence pointers in the doc)
- put, get, list (prefix) and content type (stored exactly as sent) are supported.
- Delete is not supported (`405`).
- Signed or expiring URLs are not supported.
- Conditional writes and versioning are not supported; overwrite is silent last-writer-wins.
- Range reads and multipart/resumable uploads are not supported (a chunked PUT returns `500`).
- No size limit was reached up to 1 GiB (put 28.6 s, get 21.0 s).
- List pages hold at most 1000 objects, with no continuation.
- Error shapes: a wrong path gives `404 not_found` JSON. A bad storage key gives `503` plain text, which looks like an
  outage. A missing key gives `400`. A bad platform key at `/init` gives `401`.
- Q-2, 30 runs each (run 1 / run 2):
  - 100 KB: put p50 121.8 / 110.9 ms, p95 200.4 / 167.0 ms; get p50 72.1 / 73.1 ms, p95 113.8 / 101.3 ms.
  - 5 MB: put p50 276.7 / 214.1 ms, p95 608.8 / 549.6 ms; get p50 145.4 / 133.9 ms, p95 397.6 / 329.3 ms.
  - Run 1's 5 MB put mean (2595 ms) shows at least one long stall. Under concurrency, 24 of 1100 puts hit a
    `ConnectTimeout`.

## Clean-up
Delete is not supported, so every test object is left in place and listed. They are under `tribe/poc/a234a924/`,
`tribe/poc/0bc6981d/` and `tribe/poc/c91a7a05/cap/`.

## Q-3: no key anywhere
- Neither key is printed or logged; response text kept as evidence goes through `client.redact`.
- A fixed-string search for the platform key value and a minted storage key value found 0 files. It covered
  `backend/`, `docs/`, `memory/`, `tests/` and the proof and test logs, excluding `.env`.
- Etags in evidence are cut to `md5:<12 hex>…`.
- Hygiene: `clean: files_scanned=446 binary_skipped=200 hits=0`.

## Gates
- `python -m modules.platform_api.contract check`: `"findings": []`.
- `python -m modules.platform_contracts.gate`: `"findings": []`, `"ok": true`.
- `tests/harness/run.py --profile read-only`: exit 0.
- `/api/v1/release`: `T15-C1` at `a2615ac`, with `routes_digest`
  `sha256:640c1631ad46403a5286fa2ad18d12454fca8f30c339d104c1f35fe4b6787fed`, unchanged.
- `ops status`: `paused` is all `false` (relay, security_notice, replay, security_state), and `scopes` is `{}`.
- The full suite is in `full_suite.md`.
