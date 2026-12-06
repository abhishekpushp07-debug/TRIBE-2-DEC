# Utility U-01 · Owner download page: evidence

Date (UTC): 2026-12-03. Labels: **[observed]** seen in this run · **[reported]** from the brief · **[inferred]** concluded.
The host is written as `$REACT_APP_BACKEND_URL` (`frontend/.env`), which is identical to `$EXPO_PUBLIC_BACKEND_URL` [observed]. Values are never written here.

## Scope and boundary
| Path | Change | Label |
|---|---|---|
| `backend/modules/platform_export/__init__.py`, `router.py` | new | [observed] |
| `backend/modules/platform_export/tests/conftest.py`, `test_export.py` | new | [observed] |
| `backend/server.py` | +1 line: import plus `app.include_router(export_router, include_in_schema=False)` | [observed] |
| `backend/tests/harness/checks.py` | +1 line: `ADDED_PATHS` gains the two export paths, citing 0003 (boundary extension by owner ruling "Option A") | [observed] |
| `docs/decisions/0003-owner-download-page.md` | new | [observed] |
| `docs/evidence/utility/U-01/` | this file, plus 3 harness run files in `runs/` | [observed] |

- Not touched: `mobile/`, `frontend/`, `memory/`, and `docs/decisions/README.md`. The README index row for 0003 is therefore still missing; it needs its own approval [observed].
- The ruling allowed "a 2-line edit" to `ADDED_PATHS`. The edit uses **1 line**: an `|=` with the comment on the same line [observed].

## Public page
- URL: `$REACT_APP_BACKEND_URL/api/v1/export/` (keep the trailing slash). The form without the slash returns 307 to the slashed URL over http; the edge then upgrades it to https, so a browser ends on 200 after 2 redirects [observed].
- `GET` returns 200 `text/html; charset=utf-8`. It lists all 5 entries with size and SHA-256 and has the instruction sentence [observed].
- The backend response (`localhost:8001`) is 2,755 bytes with **0** `<script>`, link or font references [observed].
- Publicly the response is 3,869 bytes, because the CDN in front of the preview injects one inline script and replaces `Cache-Control`. Our code does not do this and cannot prevent it [observed]. Setting `Cache-Control: no-transform` was tried and did not stop it, so it was reverted [observed].

## Downloads: served bytes vs disk (public URL, `sha256sum` on both sides)
| Name | HTTP | Content-Type | Content-Disposition | SHA-256 served = disk | Label |
|---|---|---|---|---|---|
| `tribe-skills-bundle.zip` | 200 | `application/zip` | `attachment; filename="tribe-skills-bundle.zip"` | sha256 `fda5503150d0a0ef5ddc44b00ce542a364623a56e7d4ccd14dce2af32fb8d90c` MATCH | [observed] |
| `START-HERE.md` | 200 | `text/markdown; charset=utf-8` | attachment | sha256 `c96fc11c1d5d9bbe4d9c14833ff460fc6fc43ab25845d1adb4ed153925c46957` MATCH | [observed] |
| `PASTE-PROMPT.md` | 200 | `text/markdown; charset=utf-8` | attachment | sha256 `100d9d3b03b86aab49d645b96a58bc25c36da5977ad8734ef4d2c2d3a68d6f36` MATCH | [observed] |
| `MANIFEST.md` | 200 | `text/markdown; charset=utf-8` | attachment | sha256 `7dff5d9bbf230d15e92896620adf9f75ab0ff8c45f81b712d856b6b0f020a5a2` MATCH | [observed] |
| `ALL-SKILLS-ONE-FILE.md` | 200 | `text/markdown; charset=utf-8` | attachment | sha256 `8b3ca093a0b811668687c5b459257c390ac9039c90b653d1eb7fc2d9597c4184` MATCH | [observed] |

## Refused names (raw requests with `curl --path-as-is`)
| Path after `/api/v1/export/` | Backend (`localhost:8001`) | Public edge | Label |
|---|---|---|---|
| `files/unknown.md` | 404 | 404 | [observed] |
| `files/../MANIFEST.md` | 404 | 404 | [observed] |
| `files/..%2FMANIFEST.md` | 404 | 404 | [observed] |
| `files/%2e%2e%2f%2e%2e%2fbackend%2f.env` | 404 | 404 | [observed] |
| `files/%252e%252e%252fMANIFEST.md` | 404 | 404 | [observed] |
| `files/` | 404 | 404 | [observed] |
| `files/..` and `files/%2e%2e` | 404 | 200 **page** (the edge normalises the path to the page URL; no file is served) | [observed] |
| `files/MANIFEST.md%00` | 404 | 400 (rejected by the edge) | [observed] |

Unit tests also call the handler directly with 9 raw names, such as `..`, `../../backend/.env`, `/etc/passwd`, wrong case and a leading space. Every one returns 404 [observed].

## Tests and harness
| Command (cwd `backend/`) | Exit | Result | Label |
|---|---|---|---|
| `pytest` (full suite, 2 xdist workers) | 0 | 53 passed: 22 Tribe 2 + 31 U-01 | [observed] |
| `python tests/harness/run.py --profile read-only --runs-dir ../docs/evidence/utility/U-01/runs` | 0 | `run_20261203t080841z_b88600.json`; route table and schema checks passed | [observed] |
| same with `--self-test-break-control` | 2 | `run_20261203t080843z_53c82a.json`; "harness self-test failed: control not detected" | [observed] |
| `python tests/harness/run.py --profile synthetic-write --runs-dir …` | 0 | `run_20261203t080844z_67519d.json` | [observed] |
| Probe: `api.baseline_route_table_preserved` with the pre-U-01 `ADDED_PATHS` | — | test failure, "unexpected added routes: /api/v1/export/, /api/v1/export/files/{name}". This proves the `ADDED_PATHS` line is needed | [observed] |
| Public `GET /api/openapi.json` | — | 200; paths are still exactly `/api/` and `/api/status` | [observed] |

## Content check of the exposed files
Our hygiene scan was run over the 4 Markdown files and all 109 unzipped entries. It found no URL, email, phone number, key or `.env` value. All 108 hits were `long_token` on the SHA-256 digest rows of `MANIFEST.md` (lines 9–116), which are false positives. U-01b fixes this [observed].
