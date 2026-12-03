"""Tribe 8 P1 (REQ-1..6, CS-001 race, JRN-1/JRN-2 backend half): accounts, identities, linking, one account."""
import asyncio
import re
import unicodedata

import pytest
from dotenv import dotenv_values
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import MongoClient

from modules.identity import accounts as a
from tests.harness.quiet_db import quiet_db
from modules.identity.tests.support import empty, worker_db_name

ENV = dotenv_values(__import__("pathlib").Path(__file__).resolve().parents[3] / ".env")


@pytest.fixture()
def dbname():
    name = worker_db_name()
    m = MongoClient(ENV["MONGO_URL"], maxPoolSize=4)
    with quiet_db():
        empty(m[name])
        try:
            yield name, m[name]
        finally:
            empty(m[name])
            m.close()


def run(name, fn):
    async def go():
        cl = AsyncIOMotorClient(ENV["MONGO_URL"], tz_aware=True)
        try:
            d = cl[name]
            await a.ensure_indexes(d)
            return await fn(d)
        finally:
            cl.close()
    return asyncio.run(go())


def test_ids_are_acc_ulid_and_sortable():
    ids = [a.new_account_id() for _ in range(200)]
    assert all(re.fullmatch(r"acc_[0-9A-HJKMNP-TV-Z]{26}", i) for i in ids) and len(set(ids)) == 200
    assert a.ulid(1_000) < a.ulid(2_000)


def test_canonical_email_once_on_write():
    decomposed = unicodedata.normalize("NFD", "  Zoë@Example.COM ")
    assert a.canonical_email(decomposed) == unicodedata.normalize("NFC", "zoë@example.com")
    for bad in ("", "no-at", "a@b", "a b@c.d", "@x.y"):
        with pytest.raises(a.InvalidEmail):
            a.canonical_email(bad)
    assert a.mask_email("ana@example.com") == "a…@example.com"


def test_new_account_needs_18_plus_and_writes_nothing_without_it(dbname):
    name, sdb = dbname
    with pytest.raises(a.AgeRequired):
        run(name, lambda d: a.resolve_or_create(d, "email_otp", "ana@example.com", "ana@example.com", False))
    assert sdb.identity_accounts.count_documents({}) == 0 and sdb.identity_identities.count_documents({}) == 0
    acc, created = run(name, lambda d: a.resolve_or_create(d, "email_otp", " Ana@Example.com", " Ana@Example.com", True))
    assert created and acc.age_state == "AGE_DECLARED" and acc.email == "ana@example.com"
    doc = sdb.identity_accounts.find_one()
    assert "birthdate" not in doc and "birth" not in str(doc).lower()
    again, created2 = run(name, lambda d: a.resolve_or_create(d, "email_otp", "ana@example.com", "ana@example.com", False))
    assert again.id == acc.id and not created2  # existing person: no second confirmation


def test_google_links_by_verified_email_req3(dbname):
    name, sdb = dbname
    e, _ = run(name, lambda d: a.resolve_or_create(d, "email_otp", "ana@example.com", "ana@example.com", True))
    g, created = run(name, lambda d: a.resolve_or_create(d, "google", "g-sub-123", "ANA@example.com", False))
    assert g.id == e.id and not created
    assert sdb.identity_accounts.count_documents({}) == 1 and sdb.identity_identities.count_documents({}) == 2
    other, _ = run(name, lambda d: a.resolve_or_create(d, "google", "g-sub-999", "bo@example.com", True))
    assert other.id != e.id


@pytest.mark.parametrize("n", [2, 20])
def test_q_one_account_under_concurrent_identical_completions_cs001(dbname, n):
    name, sdb = dbname

    async def race(d):
        return await asyncio.gather(*(a.resolve_or_create(d, "email_otp", "race@example.com", "race@example.com", True)
                                      for _ in range(n)))
    res = run(name, race)
    assert len({acc.id for acc, _ in res}) == 1 and sum(created for _, created in res) == 1
    assert sdb.identity_accounts.count_documents({}) == 1 and sdb.identity_identities.count_documents({}) == 1

    async def race_google(d):
        return await asyncio.gather(*(a.resolve_or_create(d, "google", "g-race", None, True) for _ in range(n)))
    res = run(name, race_google)
    assert len({acc.id for acc, _ in res}) == 1 and sdb.identity_accounts.count_documents({}) == 2
