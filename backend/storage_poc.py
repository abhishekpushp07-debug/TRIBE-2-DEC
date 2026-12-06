"""Tribe 16 P0 proof (REQ-59, REQ-60, Q-1..Q-3): what Emergent Object Storage really supports.

    cd /app/backend && python storage_poc.py [--runs 30] [--max-mb 100]

Writes docs/evidence/tribe/phase-016/P0/results.json. Every object lives under tribe/poc/<run>/. No key is printed.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import statistics
import time
import uuid
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / ".env")

from modules.platform_storage import client as st  # noqa: E402

OUT = Path(__file__).resolve().parents[1] / "docs" / "evidence" / "tribe" / "phase-016" / "P0" / "results.json"


ETAG_HEX = re.compile(r"(?<![0-9a-f:])([0-9a-f]{12})[0-9a-f]{20}(?![0-9a-f])")


def md5(text):
    """Etags are 32-hex MD5; evidence keeps a 12-hex prefix (`md5:<12 hex>…`), enough to tell etags apart, and
    below the hygiene scanner's long-token length."""
    return ETAG_HEX.sub(r"md5:\1…", text) if text else text


def shape(r) -> dict:
    body = md5(st.redact(r.text[:300])) if r.content else ""
    return {"status": r.status_code, "content_type": r.headers.get("Content-Type"), "body": body,
            "etag": md5(r.headers.get("ETag")), "headers": sorted(k for k in r.headers if k.lower().startswith(("x-", "etag", "last")))}


def timed(fn):
    t0 = time.perf_counter()
    r = fn()
    return r, (time.perf_counter() - t0) * 1000


def pct(xs, q):
    xs = sorted(xs)
    return round(xs[int(q * (len(xs) - 1))], 1)


def extra(a) -> int:
    """Part 2: list pagination, bad-key repeatability, size beyond 200 MB, version param, raw latency samples."""
    import requests  # noqa: PLC0415
    run = uuid.uuid4().hex[:8]
    root = f"tribe/poc/{run}"
    base = st.base_url()
    out: dict = {"run": run, "prefix": root + "/", "checks": {}}
    c = out["checks"]
    written: list[str] = []
    for i in range(5):
        st.put(f"{root}/page/{i}.txt", b"p", "text/plain")
        written.append(f"{root}/page/{i}.txt")
    full = st.request("GET", "", raw_url=f"{base}/objects", params={"prefix": root + "/"}).json()
    c["list_shape"] = {"keys": sorted(full), "count": len(full.get("objects", [])),
                       "item_keys": sorted(full["objects"][0]) if full.get("objects") else []}
    for prm in ({"limit": "2"}, {"max_keys": "2"}, {"page_size": "2"}):
        r = st.request("GET", "", raw_url=f"{base}/objects", params={"prefix": root + "/", **prm})
        j = r.json() if r.status_code == 200 else {}
        c["list_shape"][f"param {next(iter(prm))}=2"] = {"status": r.status_code, "count": len(j.get("objects", [])),
                                                        "other_keys": sorted(k for k in j if k != "objects")}
    r = st.request("GET", "", raw_url=f"{base}/objects", params={"prefix": f"{root}/nothing-here/"})
    c["list_empty_prefix"] = {"status": r.status_code, "body": st.redact(r.text[:120])}
    c["bad_storage_key_x5"] = [shape(st.get(written[0], key=f"bad-{i}"))["status"] for i in range(5)]
    c["bad_storage_key_wellformed_x3"] = [shape(st.get(written[0], key=uuid.uuid4().hex))["status"] for _ in range(3)]
    c["version_params"] = {p: st.get(written[0], params={p: "nope"}).status_code for p in ("versionId", "version")}
    # size beyond 200 MB, streamed from a file with Content-Length
    sizes = {}
    for mb in (500, 1024):
        if mb > a.max_mb:
            break
        f = Path(f"/tmp/poc_{mb}.bin")
        with f.open("wb") as fh:
            for _ in range(mb):
                fh.write(os.urandom(1024 * 1024))
        z = f"{root}/size/{mb}mb.bin"
        with f.open("rb") as fh:
            t0 = time.perf_counter()
            r = requests.put(f"{base}/objects/{z}", data=fh, timeout=900,
                             headers={"X-Storage-Key": st.init(), "Content-Type": "application/octet-stream",
                                      "Content-Length": str(f.stat().st_size)})
            ms = round((time.perf_counter() - t0) * 1000)
        sizes[f"{mb} MB"] = {**shape(r), "ms": ms}
        if r.status_code < 300:
            written.append(z)
            t0 = time.perf_counter()
            g = requests.get(f"{base}/objects/{z}", headers={"X-Storage-Key": st.init()}, timeout=900, stream=True)
            n = sum(len(b) for b in g.iter_content(1 << 20))
            sizes[f"{mb} MB"]["get"] = {"status": g.status_code, "bytes_equal_size": n == f.stat().st_size,
                                        "ms": round((time.perf_counter() - t0) * 1000)}
        f.unlink()
        if r.status_code >= 300:
            break
    c["max_size_beyond_200mb"] = sizes
    # raw latency samples (Q-2 repeat with every sample kept, to evidence outliers)
    lat = {}
    for label, size in (("100KB", 100 * 1024), ("5MB", 5 * 1024 * 1024)):
        puts, gets = [], []
        for i in range(a.runs):
            z = f"{root}/lat/{label}/{i}.bin"
            body = os.urandom(size)
            r, ms = timed(lambda: st.put(z, body, "application/octet-stream"))
            assert r.status_code < 300
            written.append(z)
            puts.append(round(ms, 1))
            r, ms = timed(lambda: st.get(z))
            assert r.status_code == 200 and len(r.content) == size
            gets.append(round(ms, 1))
        lat[label] = {"runs": a.runs, "put_p50_ms": pct(puts, .5), "put_p95_ms": pct(puts, .95), "put_max_ms": max(puts),
                      "get_p50_ms": pct(gets, .5), "get_p95_ms": pct(gets, .95), "get_max_ms": max(gets),
                      "put_samples_ms": puts, "get_samples_ms": gets}
    out["latency"] = lat
    out["cleanup"] = {"delete_supported": False, "left_in_place": sorted(set(written))}
    p = OUT.with_name("results_extra.json")
    p.write_text(json.dumps(out, indent=1, default=str) + "\n")
    print(json.dumps({k: v for k, v in c.items() if k != "list_shape"} | {"lat": {k: {x: y for x, y in v.items() if "samples" not in x} for k, v in lat.items()}})[:2500])
    return 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--runs", type=int, default=30)
    ap.add_argument("--max-mb", type=int, default=100)
    ap.add_argument("--part", choices=("base", "extra"), default="base")
    a = ap.parse_args()
    if a.part == "extra":
        st.init()
        return extra(a)
    run = uuid.uuid4().hex[:8]
    root = f"tribe/poc/{run}"
    out: dict = {"run": run, "prefix": root + "/", "base_host": st.base_url().split("/")[2], "checks": {}}
    c = out["checks"]
    written: list[str] = []

    def put(path, data, ct="application/octet-stream", **kw):
        r = st.put(path, data, ct, **kw)
        if r.status_code < 300:
            written.append(path)
        return r

    t0 = time.perf_counter()
    st.init()
    out["init_ms"] = round((time.perf_counter() - t0) * 1000, 1)

    # put / get round trip
    p = f"{root}/hello.txt"
    r1 = put(p, b"hello tribe 16", "text/plain")
    r2 = st.get(p)
    c["put_get"] = {"put": shape(r1), "get_status": r2.status_code, "bytes_equal": r2.content == b"hello tribe 16",
                    "get_content_type": r2.headers.get("Content-Type")}

    # content-type: what we set is what comes back
    cts = {}
    for ct in ("application/json", "image/png", "text/csv; charset=utf-8", "application/x-tribe-custom"):
        q = f"{root}/ct/{uuid.uuid4().hex[:6]}"
        put(q, b"{}", ct)
        cts[ct] = st.get(q).headers.get("Content-Type")
    q = f"{root}/ct/none"
    rn = st.request("PUT", q, data=b"x")  # no Content-Type header at all
    if rn.status_code < 300:
        written.append(q)
    cts["(none sent)"] = {"put": rn.status_code, "get": st.get(q).headers.get("Content-Type") if rn.status_code < 300 else None}
    c["content_type"] = cts

    # overwrite, conditional write, versioning
    o = f"{root}/over.txt"
    a1, a2 = put(o, b"one", "text/plain"), put(o, b"two", "text/plain")
    g = st.get(o)
    c["overwrite"] = {"first": shape(a1), "second": shape(a2), "get_after": g.content.decode(errors="replace"),
                      "etag_changed": a1.headers.get("ETag") != a2.headers.get("ETag") or a1.json().get("etag") != a2.json().get("etag")}
    stale = a1.json().get("etag") or a1.headers.get("ETag") or '"x"'
    c["conditional"] = {
        "if_none_match_star_on_existing": shape(st.put(o, b"three", "text/plain", headers={"If-None-Match": "*"})),
        "if_match_stale_etag": shape(st.put(o, b"four", "text/plain", headers={"If-Match": stale})),
        "content_after": st.get(o).content.decode(errors="replace"),
        "get_version_param": shape(st.get(o, params={"versionId": "1"})),
    }

    # delete and list (probe, documented by status)
    d = f"{root}/del.txt"
    put(d, b"bye", "text/plain")
    rd = st.request("DELETE", d)
    c["delete"] = {"delete": shape(rd), "get_after": st.get(d).status_code}
    base = st.base_url()
    c["list"] = {name: shape(st.request("GET", "", raw_url=url, params=prm)) for name, url, prm in (
        ("GET /objects?prefix=", f"{base}/objects", {"prefix": root + "/"}),
        ("GET /objects/<prefix>/", f"{base}/objects/{root}/", None),
        ("GET /list?prefix=", f"{base}/list", {"prefix": root + "/"}),
    )}

    # signed / expiring URLs (probe the likely shapes) and unauthenticated access
    c["signed_url"] = {name: shape(st.request(m, "", raw_url=url, params=prm)) for name, m, url, prm in (
        ("POST /objects/<p>/sign", "POST", f"{base}/objects/{p}/sign", None),
        ("GET /objects/<p>?signed=1&expires=60", "GET", f"{base}/objects/{p}", {"signed": "1", "expires": "60"}),
        ("POST /presign", "POST", f"{base}/presign", {"path": p}),
    )}
    import requests  # noqa: PLC0415
    c["unauthenticated_get"] = shape(requests.get(f"{base}/objects/{p}", timeout=30))

    # range read and multipart / resumable upload probes
    c["range_get"] = shape(st.get(p, headers={"Range": "bytes=0-4"}))
    c["range_get"]["body"] = c["range_get"]["body"][:20]
    mp = f"{root}/multipart.bin"
    c["multipart"] = {
        "POST ?uploads (S3 style)": shape(st.request("POST", mp, params={"uploads": ""})),
        "PUT chunked (generator body)": None,
    }
    chunks = (os.urandom(256 * 1024) for _ in range(8))  # 2 MB as Transfer-Encoding: chunked
    rc = st.request("PUT", mp, headers={"Content-Type": "application/octet-stream"}, data=chunks)
    if rc.status_code < 300:
        written.append(mp)
    c["multipart"]["PUT chunked (generator body)"] = {**shape(rc), "get_size": len(st.get(mp).content) if rc.status_code < 300 else None}

    # maximum size: step up until refused (each size once)
    sizes = {}
    for mb in (10, 25, 50, 100, 200):
        if mb > a.max_mb:
            break
        z = f"{root}/size/{mb}mb.bin"
        r, ms = timed(lambda: put(z, os.urandom(mb * 1024 * 1024), "application/octet-stream", timeout=600))
        sizes[f"{mb} MB"] = {**shape(r), "ms": round(ms)}
        if r.status_code >= 300:
            break
    c["max_size"] = sizes

    # error shapes
    c["errors"] = {
        "wrong_path_get": shape(st.get(f"{root}/does-not-exist-{uuid.uuid4().hex[:6]}")),
        "bad_storage_key": shape(st.get(p, key="not-a-real-storage-key")),
        "missing_storage_key": shape(st.request("GET", p, key="")),
        "bad_emergent_key_init": None,
    }
    try:
        st.init(emergent_key="sk-emergent-not-a-real-key")
        c["errors"]["bad_emergent_key_init"] = {"status": "accepted (unexpected)"}
    except requests.HTTPError as e:
        c["errors"]["bad_emergent_key_init"] = shape(e.response)

    # Q-2 latency: put and get at 100 KB and 5 MB
    lat = {}
    for label, size in (("100KB", 100 * 1024), ("5MB", 5 * 1024 * 1024)):
        puts, gets = [], []
        for i in range(a.runs):
            z = f"{root}/lat/{label}/{i}.bin"
            body = os.urandom(size)
            r, ms = timed(lambda: put(z, body))
            assert r.status_code < 300, r.status_code
            puts.append(ms)
            r, ms = timed(lambda: st.get(z))
            assert r.status_code == 200 and len(r.content) == size
            gets.append(ms)
        lat[label] = {"runs": a.runs, "put_p50_ms": pct(puts, .5), "put_p95_ms": pct(puts, .95),
                      "get_p50_ms": pct(gets, .5), "get_p95_ms": pct(gets, .95),
                      "put_mean_ms": round(statistics.mean(puts), 1)}
    out["latency"] = lat

    # clean-up: delete what we wrote if delete works, else list it
    deleted = rd.status_code < 300
    out["cleanup"] = {"delete_supported": deleted, "objects_written": len(set(written))}
    if deleted:
        out["cleanup"]["delete_failures"] = sum(st.request("DELETE", w).status_code >= 300 for w in set(written))
    else:
        out["cleanup"]["left_in_place"] = sorted(set(written))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, indent=1, default=str) + "\n")
    print(json.dumps({"latency": lat, "cleanup": {k: v for k, v in out["cleanup"].items() if k != "left_in_place"}}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
