"""Close-out (Tribe 6 P6, CS-204, REQ-8/REQ-16/REQ-17).

  python -m modules.platform_release.closeout --id ID --target URL --label preview|production [--manifest FILE]
         [--no-record]

Compares the target with the candidate manifest:
1. **Serving commit.** The commit from `GET /api/v1/release` must equal the manifest commit, or be a descendant whose
   only changes since are documents (`docs/`, `memory/`). Anything else is "drift".
2. **Manifest ID.** The served manifest ID must be this one.
3. **Lockfiles and declarations.** Each lockfile at the serving commit must have the manifest SHA-256. So must the
   route declarations file at the serving commit, which covers the hidden routes. An untracked lockfile can only be
   checked in this working tree, and is listed under `unverified`.
4. **Flags registry.** The version and digest in the signed `/api/v1/flags` payload must match.
5. **Declared routes.** The served OpenAPI paths must equal the manifest's paths. An extra path is "undeclared route".
6. **Negative check.** A guarded feature that is off (`/api/v1/flags/test/guarded`) must answer the RFC 9457 404.

Prints and records "Released" or "Pending: <reason>; …" in `docs/evidence/release/<ID>/closeout-<label>-<time>.json`.
Exit 0 means Released; exit 1 means Pending.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

import httpx

from .candidate import NON_CODE, ROUTES_FILE, STAMP_FILE
from .common import RELEASE_DIR, REPO, git, sha256_bytes, utc_iso

V1 = {"x-tribe-app-version": "1.0.0"}


def _resolve(short: str, repo: Path) -> str | None:
    p = subprocess.run(["git", "rev-parse", "--verify", "--quiet", f"{short}^{{commit}}"], cwd=repo,
                       capture_output=True, text=True)
    return p.stdout.strip() or None if p.returncode == 0 else None


def serving_equivalent(path: str, served_full: str, manifest_commit: str, repo: Path = REPO) -> bool:
    """Decision 0008 "serving-equivalent commits" (root ruling, Tribe 7 P0). A later commit is serving-equivalent
    only if every path it changes is one of these:
    - under `docs/` or `memory/` (documents, never served);
    - exactly `backend/RELEASE_COMMIT`, and its content at the serving commit is the manifest commit.
    Any other path keeps the release Pending."""
    if path.startswith(NON_CODE):
        return True
    if path == STAMP_FILE:
        p = subprocess.run(["git", "show", f"{served_full}:{STAMP_FILE}"], cwd=repo, capture_output=True, text=True)
        return p.returncode == 0 and p.stdout.strip() == manifest_commit
    return False


def commit_reasons(served_short: str, manifest_commit: str, repo: Path = REPO) -> tuple[list[str], str | None]:
    if not served_short or served_short == "unknown":
        return ["drift: serving commit unknown"], None
    full = _resolve(served_short, repo)
    if full is None:
        return [f"drift: serving commit {served_short} is not in this repository"], None
    if full == manifest_commit:
        return [], full
    is_desc = subprocess.run(["git", "merge-base", "--is-ancestor", manifest_commit, full], cwd=repo).returncode == 0
    if not is_desc:
        return [f"drift: serving commit {served_short} is not the manifest commit {manifest_commit[:7]} or after it"], full
    code = [f for f in git("diff", "--name-only", f"{manifest_commit}..{full}", repo=repo).splitlines()
            if f and not serving_equivalent(f, full, manifest_commit, repo)]
    if code:
        return [f"drift: serving commit {served_short} changes code since {manifest_commit[:7]}: {code[:3]}"], full
    return [], full


def routes_file_reasons(manifest: dict, served_full: str | None, repo: Path = REPO) -> list[str]:
    """Hidden routes never show in the target's schema, so the declarations file at the serving commit must be the
    manifest's (the harness proves, per commit, that the route table equals the declarations)."""
    want = manifest["declared_routes"].get("file_sha256")
    if want is None:
        return ["drift: manifest has no declared-routes file hash (candidate made before the check existed)"]
    if served_full is None:
        return []
    p = subprocess.run(["git", "show", f"{served_full}:{ROUTES_FILE}"], cwd=repo, capture_output=True)
    return [] if p.returncode == 0 and sha256_bytes(p.stdout) == want else ["drift: declared routes changed (hidden routes)"]


def lockfile_reasons(manifest: dict, served_full: str | None, repo: Path = REPO, unverified: list | None = None) -> list[str]:
    out = []
    for path, want in manifest["lockfiles"].items():
        if not want["tracked"] and unverified is not None:
            unverified.append(f"{path} is untracked: checked in this working tree only, not provable on the target")
        if want["tracked"]:
            if served_full is None:
                continue  # the commit reason already holds the release
            p = subprocess.run(["git", "show", f"{served_full}:{path}"], cwd=repo, capture_output=True)
            got = sha256_bytes(p.stdout) if p.returncode == 0 else None
        else:
            f = repo / path
            got = sha256_bytes(f.read_bytes()) if f.is_file() else None
        if got != want["sha256"]:
            out.append(f"drift: lockfile {path} changed")
    return out


def evaluate(manifest: dict, target: str, client: httpx.Client | None = None, repo: Path = REPO) -> dict:
    c = client or httpx.Client(base_url=target.rstrip("/"), timeout=20)
    reasons, observed = [], {}
    try:
        rel = c.get("/api/v1/release")
        served = rel.json() if rel.status_code == 200 else {}
    except (httpx.HTTPError, ValueError):
        served = {}
    observed["release"] = served or {"status": "unavailable"}
    if not served:
        reasons.append("drift: /api/v1/release unavailable (serving revision unknown)")
        full = None
    else:
        r, full = commit_reasons(served.get("commit", ""), manifest["source_commit"], repo)
        reasons += r
        if served.get("manifest_id") != manifest["id"]:
            reasons.append(f"manifest: target serves manifest {served.get('manifest_id')!r}, expected {manifest['id']!r}")
    unverified: list[str] = []
    reasons += lockfile_reasons(manifest, full, repo, unverified)
    reasons += routes_file_reasons(manifest, full, repo)
    try:
        payload = json.loads(c.get("/api/v1/flags", headers=V1).json()["payload"])
        got = {"registry_version": payload.get("registry_version"), "registry_digest": payload.get("registry_digest")}
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        got = None
    observed["flags"] = got
    want = {k: manifest["flags"][k] for k in ("registry_version", "registry_digest")}
    if got != want:
        reasons.append(f"drift: flags registry {got} != manifest {want}")
    try:
        paths = sorted(c.get("/api/openapi.json").json()["paths"])
    except (httpx.HTTPError, ValueError, KeyError):
        paths = None
    observed["schema_paths"] = paths
    expected = manifest["declared_routes"]["schema_paths"]
    want_digest = manifest["declared_routes"].get("route_digest")
    got_digest = served.get("routes_digest") if served else None
    observed["routes_digest"] = got_digest
    if paths is not None:  # the schema is visible: compare it, as before
        reasons += [f"drift: undeclared route {p}" for p in paths if p not in expected]
        reasons += [f"drift: missing route {p}" for p in expected if p not in paths]
    if want_digest and got_digest:  # REQ-28: the full table, hidden routes included, whether or not the schema shows
        if got_digest != want_digest:
            reasons.append("drift: route table digest differs from the manifest")
    elif paths is None:
        reasons.append("drift: target schema unavailable and " + (
            "the manifest has no route digest (candidate made before REQ-28)" if not want_digest
            else "the target reports no route digest"))
    try:
        neg = c.get("/api/v1/flags/test/guarded", headers=V1)
        neg_ok = neg.status_code == 404 and neg.headers.get("content-type", "").startswith("application/problem+json")
        observed["negative"] = neg.status_code
    except httpx.HTTPError:
        neg_ok = False
    if not neg_ok:
        reasons.append("negative check: a guarded off feature did not answer the RFC 9457 404")
    status = "Released" if not reasons else "Pending: " + "; ".join(reasons)
    return {"candidate": manifest["id"], "manifest_commit": manifest["source_commit"][:7], "checked_utc": utc_iso(),
            "status": status, "reasons": reasons, "unverified": unverified, "observed": observed}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--id", required=True)
    ap.add_argument("--target", required=True)
    ap.add_argument("--label", required=True, choices=("preview", "production", "drill"))
    ap.add_argument("--manifest", type=Path)
    ap.add_argument("--no-record", action="store_true")
    a = ap.parse_args(argv)
    manifest = json.loads((a.manifest or RELEASE_DIR / a.id / "manifest.json").read_text())
    res = evaluate(manifest, a.target) | {"label": a.label}
    if not a.no_record:
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        out = RELEASE_DIR / a.id / f"closeout-{a.label}-{stamp}.json"
        out.write_text(json.dumps(res, indent=1, sort_keys=True) + "\n")
        res["recorded"] = str(out.relative_to(REPO))
    print(json.dumps(res, indent=1))
    print(res["status"], file=sys.stderr)
    return 0 if res["status"] == "Released" else 1


if __name__ == "__main__":
    sys.exit(main())
