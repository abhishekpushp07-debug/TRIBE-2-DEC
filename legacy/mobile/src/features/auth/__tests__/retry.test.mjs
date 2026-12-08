// Tribe 11 P4 (REQ-17/18, JRN-11). Run: node --test "src/**/__tests__/*.test.mjs"
import assert from "node:assert/strict";
import { test } from "node:test";

import { strings } from "../../../i18n/strings.ts";
import { MAX_RETRIES, newIdempotencyKey, retryWaitMs, withRetry } from "../retry.ts";

const sleeps = [];
const sleep = async (ms) => void sleeps.push(ms);
const half = () => 0.5;

test("a key per action: 32 characters the server accepts, never repeated", () => {
  const keys = new Set(Array.from({ length: 1000 }, () => newIdempotencyKey()));
  assert.equal(keys.size, 1000);
  for (const k of keys) assert.match(k, /^[A-Za-z0-9_-]{16,64}$/);
});

test("JRN-11: the first attempt fails after the server acted; the retry reuses the key and one rename happens", async () => {
  const server = new Map(); // key -> stored answer (the server's api_idempotency)
  let renames = 0;
  let attempt = 0;
  const key = newIdempotencyKey();
  const send = async () => {
    attempt++;
    if (!server.has(key)) {
      renames++;
      server.set(key, { status: 200, code: undefined, retryAfter: null });
    }
    return attempt === 1 ? { status: 0, retryAfter: null } : { ...server.get(key), replayed: true };
  };
  sleeps.length = 0;
  const { last, tries } = await withRetry("/devices/ses_1", send, sleep, half);
  assert.equal(renames, 1);
  assert.equal(tries, 2);
  assert.equal(last.status, 200);
  assert.ok(last.replayed);
  assert.deepEqual(sleeps, [625]);
});

test("JRN-11: on 429 the app waits at least Retry-After (with jitter), at most 2 retries, then 'Try again in a moment'", async () => {
  sleeps.length = 0;
  let sends = 0;
  const send = async () => (sends++, { status: 429, code: "rate_limited", retryAfter: 2 });
  const { last, tries, busy } = await withRetry("/devices/ses_1", send, sleep, Math.random);
  assert.equal(sends, 1 + MAX_RETRIES);
  assert.equal(tries, 3);
  assert.equal(last.status, 429);
  assert.ok(busy);
  for (const ms of sleeps) assert.ok(ms >= 2000 && ms <= 3000, String(ms));
  const s = strings["common.tryAgainMoment"];
  assert.equal(s.en, "Try again in a moment");
  assert.ok(s.hi && !/[.।]$/.test(s.hi) && !/\.$/.test(s.en));
});

test("503 overloaded then served: one retry, not busy", async () => {
  const answers = [{ status: 503, code: "overloaded", retryAfter: 1 }, { status: 200, retryAfter: null }];
  const { last, tries, busy } = await withRetry("/me", async () => answers.shift(), sleep, half);
  assert.equal(last.status, 200);
  assert.equal(tries, 2);
  assert.equal(busy, false);
});

test("no retry: a long Retry-After (code limits), other refusals, and a network failure on a code request", () => {
  assert.equal(retryWaitMs({ status: 429, code: undefined, retryAfter: 3600 }, "/email/request", half), null);
  assert.equal(retryWaitMs({ status: 429, code: "rate_limited", retryAfter: 60 }, "/me", half), null);
  assert.equal(retryWaitMs({ status: 409, code: "idempotency_conflict", retryAfter: null }, "/session", half), null);
  assert.equal(retryWaitMs({ status: 422, retryAfter: null }, "/devices/x", half), null);
  assert.equal(retryWaitMs({ status: 0, retryAfter: null }, "/email/request", half), null);
  assert.equal(retryWaitMs({ status: 0, retryAfter: null }, "/methods/email/request", half), null);
  assert.equal(retryWaitMs({ status: 409, code: "idempotency_in_progress", retryAfter: 1 }, "/session", half), 1250);
});
