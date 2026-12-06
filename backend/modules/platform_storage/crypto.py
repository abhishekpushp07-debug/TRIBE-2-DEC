"""Envelope encryption for stored objects (Tribe 16 P1, REQ-63, Q-4; D-56; docs/storage/key-management.md).

- **Per object:** a fresh 256-bit data key and a fresh 96-bit nonce. AES-256-GCM over the bytes, with the asset id
  and revision as associated data. The provider only ever receives the ciphertext.
- **Wrapping:** the data key is encrypted with the storage master key under AES-256-GCM (its own nonce, associated
  data `asset|rev|kid`). The wrapped key, the object nonce and the key id are stored in `storage_assets`. Destroying
  the wrapped key is the erasure (crypto-shredding, P6).
- **Master key source:** `STORAGE_MASTER_KEY` (base64 of 32 bytes) and `STORAGE_MASTER_KID` from the environment
  always win. The gitignored `backend/storage_master.preview.env` (mode 0600) is read only when the backend is
  positively preview (`platform_flags.guard.environment()`), the same rule as the flags signing key (REQ-27):
  production and unknown never load it. No key: uploads are refused (`storage_unavailable`), never stored in clear.
- **Never** printed, logged, returned or written to evidence. `generate` writes a new key file and prints only the
  path and the kid.

    python -m modules.platform_storage.crypto generate --out <file> --kid <kid>   # mode 0600; refuses to overwrite
"""
from __future__ import annotations

import argparse
import base64
import os
import secrets
import sys
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from dotenv import dotenv_values

KEY_NAME, KID_NAME = "STORAGE_MASTER_KEY", "STORAGE_MASTER_KID"
PREVIEW_FILE = Path(__file__).resolve().parents[2] / "storage_master.preview.env"
NONCE = 12


class NoMasterKey(RuntimeError):
    pass


@dataclass(frozen=True)
class Sealed:
    ciphertext: bytes
    nonce: bytes       # the object's nonce
    wrapped_key: bytes  # wrap nonce + AES-GCM(master, data key)
    kid: str


def _positively_preview() -> bool:
    from modules.platform_flags.guard import environment  # noqa: PLC0415 - the one canonical detection
    return environment() == "preview"


@lru_cache(maxsize=1)
def _master() -> tuple[str, bytes] | None:
    src = {KEY_NAME: os.environ.get(KEY_NAME), KID_NAME: os.environ.get(KID_NAME)}
    if not src[KEY_NAME] and _positively_preview() and PREVIEW_FILE.exists():
        src = dotenv_values(PREVIEW_FILE)
    raw = src.get(KEY_NAME)
    if not raw:
        return None
    try:
        key = base64.b64decode(raw, validate=True)
    except Exception:  # noqa: BLE001 - malformed means no key (uploads refused), never a crash or a log of it
        return None
    return ((src.get(KID_NAME) or "preview-1"), key) if len(key) == 32 else None


def reset() -> None:
    """Tests: forget the cached master key."""
    _master.cache_clear()


def kid() -> str | None:
    m = _master()
    return m[0] if m else None


def _aad(asset_id: str, rev: int, k: str = "") -> bytes:
    return f"{asset_id}|{rev}|{k}".encode()


def seal(plaintext: bytes, asset_id: str, rev: int) -> Sealed:
    m = _master()
    if m is None:
        raise NoMasterKey("storage master key unavailable")
    k, master = m
    dek, nonce, wnonce = AESGCM.generate_key(256), secrets.token_bytes(NONCE), secrets.token_bytes(NONCE)
    ct = AESGCM(dek).encrypt(nonce, plaintext, _aad(asset_id, rev))
    wrapped = wnonce + AESGCM(master).encrypt(wnonce, dek, _aad(asset_id, rev, k))
    return Sealed(ct, nonce, wrapped, k)


def open_(ciphertext: bytes, nonce: bytes, wrapped_key: bytes, k: str, asset_id: str, rev: int) -> bytes:
    """Decrypt a stored object (P2 reads; P1 tests). Raises on a wrong kid, key, nonce, asset or revision."""
    m = _master()
    if m is None or m[0] != k:
        raise NoMasterKey("master key for this kid unavailable")
    dek = AESGCM(m[1]).decrypt(wrapped_key[:NONCE], wrapped_key[NONCE:], _aad(asset_id, rev, k))
    return AESGCM(dek).decrypt(nonce, ciphertext, _aad(asset_id, rev))


def generate(out: Path, k: str) -> None:
    if out.exists():
        raise FileExistsError(f"refused: {out} exists (a master key is never overwritten)")
    fd = os.open(out, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w") as f:
        f.write(f"{KEY_NAME}={base64.b64encode(secrets.token_bytes(32)).decode()}\n{KID_NAME}={k}\n")


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="storage-crypto")
    sub = ap.add_subparsers(dest="cmd", required=True)
    g = sub.add_parser("generate")
    g.add_argument("--out", type=Path, default=PREVIEW_FILE)
    g.add_argument("--kid", required=True)
    a = ap.parse_args(argv)
    try:
        generate(a.out, a.kid)
    except FileExistsError as e:
        print(e, file=sys.stderr)
        return 2
    print(f"wrote {a.out} (mode 0600) kid={a.kid}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
