// Tribe 11 P4 parity (REQ-17/18): the web retry policy equals mobile retry.ts on every case, and the message string
// comes from the shared table in en and hi. Node 24 imports the .ts source directly (type stripping).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { strings } from "../../src/generated/strings.js";
import { FRONTEND, MOBILE } from "../gen-shared.mjs";

const w = await import(pathToFileURL(join(FRONTEND, "src/features/auth/retry.js")).href);
const m = await import(pathToFileURL(join(MOBILE, "src/features/auth/retry.ts")).href);
const seq = (xs) => { let i = 0; return () => xs[i++ % xs.length]; };

test("constants and keys equal mobile; a key is 32 chars of [A-Za-z0-9_-] and never repeats", () => {
  for (const k of ["MAX_RETRIES", "MAX_WAIT_S"]) assert.equal(w[k], m[k]);
  for (const k of ["BUSY_CODES", "NO_NETWORK_RETRY"]) assert.deepEqual([...w[k]], [...m[k]]);
  const r = [0, 0.1, 0.33, 0.5, 0.77, 0.999];
  assert.equal(w.newIdempotencyKey(seq(r)), m.newIdempotencyKey(seq(r)));
  const keys = new Set(Array.from({ length: 1000 }, () => w.newIdempotencyKey()));
  assert.equal(keys.size, 1000);
  for (const k of keys) assert.match(k, /^[A-Za-z0-9_-]{32}$/);
});

test("retryWaitMs equals mobile on statuses x codes x Retry-After x paths x jitter", () => {
  const paths = ["/devices/ses_1", "/email/request", "/methods/email/request", "/signout"];
  let n = 0;
  for (const status of [0, 200, 400, 401, 409, 429, 500, 503])
    for (const code of [undefined, "rate_limited", "overloaded", "idempotency_in_progress", "idempotency_conflict"])
      for (const retryAfter of [null, 1, 3, 10, 11, 600])
        for (const path of paths)
          for (const r of [0, 0.5, 0.999]) {
            assert.equal(w.retryWaitMs({ status, code, retryAfter }, path, () => r), m.retryWaitMs({ status, code, retryAfter }, path, () => r));
            n++;
          }
  assert.equal(n, 8 * 5 * 6 * 4 * 3);
});

test("withRetry: the same tries, waits and busy verdict as mobile; one key across the retries", async () => {
  const scripts = [
    [{ status: 429, code: "rate_limited", retryAfter: 1 }, { status: 429, code: "rate_limited", retryAfter: 1 }, { status: 429, code: "rate_limited", retryAfter: 1 }],
    [{ status: 0, retryAfter: null }, { status: 200, ok: true, retryAfter: null }],
    [{ status: 503, code: "overloaded", retryAfter: 2 }, { status: 204, ok: true, retryAfter: null }],
    [{ status: 409, code: "idempotency_in_progress", retryAfter: 1 }, { status: 200, ok: true, retryAfter: null }],
    [{ status: 409, code: "idempotency_conflict", retryAfter: null }],
    [{ status: 429, code: "rate_limited", retryAfter: 600 }],
  ];
  for (const s of scripts) {
    const run = async (mod) => {
      const waits = [], keys = [];
      let i = 0;
      const key = mod.newIdempotencyKey();
      const out = await mod.withRetry("/devices/ses_1", async () => (keys.push(key), s[Math.min(i++, s.length - 1)]), async (ms) => void waits.push(ms), () => 0.5);
      return { tries: out.tries, busy: out.busy, waits, sameKey: new Set(keys).size === 1, sends: keys.length };
    };
    const [a, b] = [await run(w), await run(m)];
    assert.deepEqual({ ...a, sameKey: true }, { ...b, sameKey: true }, JSON.stringify(s));
    assert.ok(a.sameKey && a.sends <= 3, JSON.stringify(s));
  }
});

test("'Try again in a moment' is the shared string in en and hi; web message and problemKey use it like mobile", () => {
  assert.equal(strings["common.tryAgainMoment"].en, "Try again in a moment");
  assert.ok(strings["common.tryAgainMoment"].hi);
  const src = (root, f) => readFileSync(join(root, "src/features/auth", f), "utf8");
  for (const [mf, wf] of [["flow.ts", "flow.js"], ["manage.tsx", "manage.jsx"]]) {
    const line = (s) => s.split("\n").find((l) => l.includes("p.busy")).trim();
    assert.equal(line(src(FRONTEND, wf)), line(src(MOBILE, mf)), wf);
  }
});
