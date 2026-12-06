// Tribe 12 P4 (REQ-14, JRN-9). Run: node --import ./src/flags/__tests__/ts-resolve.mjs --test "src/**/__tests__/*.test.mjs"
import assert from "node:assert/strict";
import { test } from "node:test";

import { strings } from "../../../i18n/strings.ts";
import { dismissDeprecation, getClientBuild, noteResponse, resetClientBuild, showDeprecationNotice } from "../client-build.ts";
import { retryWaitMs, withRetry } from "../retry.ts";

test("JRN-9: 426 upgrade_required turns on the upgrade screen; nothing else does", () => {
  resetClientBuild();
  noteResponse(426, "rate_limited", false);
  noteResponse(503, "endpoint_fenced", false);
  assert.equal(getClientBuild().upgradeRequired, false);
  noteResponse(426, "upgrade_required", false);
  assert.equal(getClientBuild().upgradeRequired, true);
  assert.equal(showDeprecationNotice(), false); // the upgrade screen wins
  assert.equal(retryWaitMs({ status: 426, code: "upgrade_required", retryAfter: null }, "/devices/x"), null); // no retry
});

test("JRN-9: Deprecation shows one notice per session; dismissed it stays dismissed", () => {
  resetClientBuild();
  noteResponse(200, undefined, true);
  assert.equal(showDeprecationNotice(), true);
  dismissDeprecation();
  noteResponse(200, undefined, true); // the next response still carries the header
  assert.equal(showDeprecationNotice(), false);
  resetClientBuild(); // a new session (app launch)
  noteResponse(200, undefined, true);
  assert.equal(showDeprecationNotice(), true);
});

test("JRN-9: endpoint_fenced reuses the Tribe 11 retry, then 'Try again in a moment'", async () => {
  const waits = [];
  const { tries, busy } = await withRetry("/devices",
    async () => ({ status: 503, code: "endpoint_fenced", retryAfter: 5 }), async (ms) => void waits.push(ms), () => 0.5);
  assert.equal(tries, 3);
  assert.ok(busy);
  assert.deepEqual(waits, [6250, 6250]);
});

test("the new strings: English and Hindi, no final period or full stop", () => {
  for (const k of ["update.title", "update.body", "update.notice", "update.dismiss"]) {
    const s = strings[k];
    assert.ok(s.en && s.hi, k);
    assert.ok(!/[.।]$/.test(s.en) && !/[.।]$/.test(s.hi), k);
  }
});
