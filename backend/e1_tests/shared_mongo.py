"""T15-R2: one shared sync MongoClient per process (per tz_aware), instead of a new client per call.

A MongoClient that is never closed keeps its sockets and monitor threads until the process exits; the e1 helpers
used to make one per call, so a long xdist worker accumulated them. These are closed at exit.
"""
import atexit
import os

from pymongo import MongoClient

_clients: dict = {}


def client(tz_aware: bool = False) -> MongoClient:
    if tz_aware not in _clients:
        _clients[tz_aware] = MongoClient(os.environ["MONGO_URL"], tz_aware=tz_aware)
    return _clients[tz_aware]


@atexit.register
def _close() -> None:
    for c in _clients.values():
        c.close()
