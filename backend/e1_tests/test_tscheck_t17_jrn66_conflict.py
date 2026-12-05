"""T17-A row 2 · JRN-66: two PATCHes with the same profile_rev -> exactly one 200 and one 409 profile_conflict,
including the first-ever upsert, across >= 10 rounds (live :8001, concurrent threads)."""
import sys
import threading

import pytest

sys.path.insert(0, "/app/backend/e1_tests")
import t17  # noqa: E402

ROUNDS = 12


@pytest.fixture(scope="module")
def accts():
    us = t17.users("e66", 3)  # 3 fresh accounts: 3 first-ever-upsert races
    yield us
    t17.cleanup([u[0] for u in us])


def race(h, rev, tag):
    out = [None, None]
    bar = threading.Barrier(2)

    def one(i):
        with t17.client() as c:
            bar.wait()
            out[i] = c.patch(t17.ME, headers=h, json={"expected_rev": rev, "fields": {
                "headline": {"value": f"tscheck {tag} w{i}"}}})
    ts = [threading.Thread(target=one, args=(i,)) for i in range(2)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    return out


def test_concurrent_edits_one_wins_one_conflicts(accts):
    results = []
    for acc, h in accts:  # first-ever upsert (no profile document yet)
        a, b = race(h, 0, "first")
        results.append(("first", sorted([a.status_code, b.status_code]), a, b))
    _, h = accts[0]
    for i in range(ROUNDS):
        with t17.client() as c:
            rev = c.get(t17.ME, headers=h).json()["profile_rev"]
        a, b = race(h, rev, f"r{i}")
        results.append((f"r{i}", sorted([a.status_code, b.status_code]), a, b))
    bad = []
    for tag, codes, a, b in results:
        loser = a if a.status_code == 409 else b
        if codes != [200, 409] or loser.json().get("code") != "profile_conflict":
            bad.append((tag, codes, a.text[:120], b.text[:120]))
    print("ROUNDS", len(results), "BAD", bad)
    assert not bad
    with t17.client() as c:
        final = c.get(t17.ME, headers=h).json()["profile_rev"]
    assert final == 1 + ROUNDS
