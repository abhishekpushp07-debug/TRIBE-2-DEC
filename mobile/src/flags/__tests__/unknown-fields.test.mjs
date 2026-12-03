// Tribe 6 P3 (REQ-10, JRN-6): unknown fields and unknown enum values are safe. No crash, nothing new turns on, and the
// shell renders normally.
// Run: node --import ./src/flags/__tests__/ts-resolve.mjs --test "src/**/__tests__/*.test.mjs"
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { test } from "node:test";

import { getPublicKey, sign, utils } from "../vendor/noble-ed25519.ts";
import { builtInDefaults, initialState, isOn, nextState } from "../state.ts";
import { verifyFlags } from "../verify.ts";
import { applyFlags, tabStatus, tabs, visibleTabs } from "../../shell/registry.ts";

const b64 = (u) => Buffer.from(u).toString("base64");
const sk = utils.randomSecretKey();
const KEYS = { "test-1": b64(getPublicKey(sk)) };
const NOW = Date.parse("2026-12-03T01:00:00Z");

function signed(payloadObj, extra = {}, alg = "Ed25519") {
  const payload = JSON.stringify(payloadObj);
  return { signed: true, alg, kid: "test-1", payload, signature: b64(sign(new TextEncoder().encode(payload), sk)), ...extra };
}

const base = (flags, more = {}) => ({
  registry_version: 99, registry_digest: "future", issued_at: "2026-12-03T00:30:00Z",
  context: { environment: "staging-eu", campus: null, app_version: "1.0.0", tier: "gold" }, flags, ...more,
});

test("extra fields in the body and the payload, and unknown context enums, are ignored", () => {
  const flags = { ...builtInDefaults, "posts.future_lane": true };
  const v = verifyFlags(signed(base(flags, { rollout: { wave: 3 }, kind: "new-kind" }), { envelope_v: 2, hints: ["x"] }), KEYS);
  assert.ok(v, "a valid signature over a payload with unknown fields still verifies");
  const s = nextState(initialState, v, null, NOW);
  assert.equal(s.source, "server");
  const shown = visibleTabs(applyFlags(tabs, s.flags)).map((t) => t.id);
  assert.deepEqual(shown, visibleTabs(applyFlags(tabs, builtInDefaults)).map((t) => t.id));
  for (const lane of ["posts.campus_post", "confessions.anonymous", "dating.protected", "chat.direct"]) {
    assert.equal(isOn(s, lane), false);
  }
});

test("an unknown enum where a boolean belongs is not trusted at all: defaults, nothing on", () => {
  for (const odd of ["partial", "on", 1, null, { mode: "canary" }, ["a"]]) {
    const v = verifyFlags(signed(base({ ...builtInDefaults, "posts.campus_post": odd })), KEYS);
    assert.equal(v, null);
    const s = nextState(initialState, v, null, NOW);
    assert.equal(s.source, "defaults");
    assert.equal(isOn(s, "posts.campus_post"), false);
    assert.equal(visibleTabs(applyFlags(tabs, s.flags)).length, visibleTabs(applyFlags(tabs, builtInDefaults)).length);
  }
});

test("unknown algorithm, unknown kid and unknown envelope shapes fall back to defaults", () => {
  const p = base({ ...builtInDefaults, "posts.campus_post": true });
  for (const b of [signed(p, {}, "Ed448"), signed(p, { kid: "prod-9" }), signed(p, { signed: "yes" }),
    { ...signed(p), payload: { nested: true } }, "a string", 42, [], null]) {
    assert.equal(verifyFlags(b, KEYS), null);
    assert.equal(isOn(nextState(initialState, verifyFlags(b, KEYS), null, NOW), "posts.campus_post"), false);
  }
});

test("a tab id the client does not know never appears, and deep links to it are unavailable", () => {
  const flags = { ...builtInDefaults, "shell.marketplace": true };
  assert.ok(!visibleTabs(applyFlags(tabs, flags)).some((t) => t.id === "marketplace"));
  assert.equal(tabStatus("marketplace", applyFlags(tabs, flags)), "unavailable");
});
