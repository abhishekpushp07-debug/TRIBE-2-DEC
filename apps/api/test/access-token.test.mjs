// The signed access token by itself: rotation, expiry and every changed part.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { accessKeys, issueAccess, readAccess } from "../dist/src/access/api.js";

const [old, next] = ["o".repeat(32), "n".repeat(32)];
const now = new Date("2026-12-22T00:00:00Z");
const sessionEnds = new Date("2027-01-21T00:00:00Z");
const who = { accountId: randomUUID(), sessionId: randomUUID(), generation: 3, shared: true };
/** @param {number} ms */
const later = (ms) => new Date(now.getTime() + ms);
const issue = () => issueAccess([old], who, { now, sessionEnds });

test("a token carries the account, session, epoch and shared mark for ten minutes", () => {
  const { accessToken, accessExpiresAt } = issue();
  assert.deepEqual(readAccess([old], accessToken, now), who);
  assert.equal(accessExpiresAt, later(600_000).toISOString());
  assert.deepEqual(readAccess([old], accessToken, later(599_999)), who);
  assert.equal(readAccess([old], accessToken, later(600_000)), null);
});

test("a token ends with its session", () => {
  const { accessToken, accessExpiresAt } = issueAccess([old], who, {
    now,
    sessionEnds: later(5_000),
  });
  assert.equal(accessExpiresAt, later(5_000).toISOString());
  assert.equal(readAccess([old], accessToken, later(5_000)), null);
});

test("while a key is replaced both are accepted; afterwards the old one is refused", () => {
  const both = accessKeys([next, old].join(), false);
  assert.deepEqual(readAccess(both, issue().accessToken, now), who);
  const renewed = issueAccess(both, who, { now, sessionEnds }).accessToken;
  assert.deepEqual(readAccess([next], renewed, now), who);
  assert.equal(readAccess([next], issue().accessToken, now), null);
});

test("a changed account, session, epoch, shared mark or expiry is refused, and so is a missing signature", () => {
  const parts = issue().accessToken.split(".");
  const changed = [randomUUID(), randomUUID(), "4", "0", String(later(6e8).getTime())];
  for (const [index, value] of changed.entries()) {
    assert.equal(readAccess([old], parts.with(index, value).join("."), now), null, String(index));
  }
  for (const token of ["", ".", parts.slice(0, 5).join("."), parts.slice(0, 5).join(".") + "."]) {
    assert.equal(readAccess([old], token, now), null);
  }
});

test("a public process never signs with a key of its own making", () => {
  assert.throws(() => accessKeys("", false), { message: "Invalid ACCESS_TOKEN_KEYS" });
  assert.deepEqual(accessKeys("", true), accessKeys("", true));
  assert.equal(accessKeys("", true)[0]?.length, 64);
});

test("one core checks far more tokens a second than the API serves requests", () => {
  const { accessToken } = issue();
  const started = performance.now();
  for (let i = 0; i < 20_000; i++) readAccess([next, old], accessToken, now);
  const rate = Math.round(20_000 / ((performance.now() - started) / 1000));
  console.log(JSON.stringify({ evidence: "access tokens checked per second, second key", rate }));
  assert.ok(rate > 10_000);
});
