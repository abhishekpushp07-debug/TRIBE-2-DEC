"""Pytest setup: make `modules.*` and the harness `core`/`checks` importable."""
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[3]
for p in (str(BACKEND), str(BACKEND / "tests" / "harness")):
    if p not in sys.path:
        sys.path.insert(0, p)
