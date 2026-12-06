// Client flags (REQ-15..17, JRN-8, JRN-9). Run: node --import ./src/flags/__tests__/ts-resolve.mjs --test "src/**/__tests__/*.test.mjs"
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { test } from "node:test";

import { getPublicKey, sign, utils } from "../vendor/noble-ed25519.ts";
import { sha512 } from "../sha512.ts";
import { MAX_CACHE_AGE_MS, builtInDefaults, initialState, isOn, nextState } from "../state.ts";
import { isPreviewBuild, keysFor, trustedKeys } from "../trusted_keys.ts";
import { verifyFlags } from "../verify.ts";
import { applyFlags, tabStatus, tabs, visibleTabs } from "../../shell/registry.ts";

const b64 = (u) => Buffer.from(u).toString("base64");
const sk = utils.randomSecretKey();
const KEYS = { "test-1": b64(getPublicKey(sk)) };
const LANES = ["posts.campus_post", "confessions.anonymous", "dating.protected", "chat.direct", "platform.flag_probe"];
const SHELL = ["shell.home", "shell.colleges", "shell.tribes", "shell.connections", "shell.create"];
const allOn = Object.fromEntries([...LANES, ...SHELL].map((k) => [k, true]));

function body(flags, { kid = "test-1", key = sk } = {}) {
  const payload = JSON.stringify({ registry_version: 1, registry_digest: "x", issued_at: "2026-12-03T00:00:00Z", context: {}, flags });
  return { signed: true, alg: "Ed25519", kid, payload, signature: b64(sign(new TextEncoder().encode(payload), key)) };
}

test("sha512 matches Node crypto", () => {
  for (const n of [0, 3, 111, 112, 128, 1000]) {
    const m = new Uint8Array(n).map((_, i) => i & 255);
    assert.equal(Buffer.from(sha512(m)).toString("hex"), createHash("sha512").update(m).digest("hex"));
  }
});

test("a valid signature by a trusted key verifies", () => {
  assert.deepEqual(verifyFlags(body(allOn), KEYS).flags, allOn);
});

test("a preview build trusts only the preview key, as a raw 32-byte public key", () => {
  const k = keysFor(true);
  assert.deepEqual(Object.keys(k), ["preview-1"]);
  assert.equal(Buffer.from(k["preview-1"], "base64").length, 32);
  assert.ok(Object.isFrozen(k));
});

test("REQ-27: a production build trusts no preview key; only positive preview signals count", () => {
  assert.deepEqual(Object.keys(keysFor(false)), []);
  assert.equal(isPreviewBuild(true, undefined), true); // development build
  assert.equal(isPreviewBuild(false, "https://tribe-campus-1--8mnnzfpi.preview.emergentagent.com"), true);
  for (const url of ["https://billpe.ai", "https://tribe-campus.emergent.host", "", undefined]) {
    assert.equal(isPreviewBuild(false, url), false, String(url));
    assert.equal(isPreviewBuild(undefined, url), false, String(url));
  }
  // Under Node (no __DEV__, no backend URL) the shipped list is the production one: unknown means not preview.
  assert.deepEqual(Object.keys(trustedKeys), []);
});

test("REQ-27: production served with preview-1 -> rejected -> built-in defaults", () => {
  const sk = utils.randomSecretKey();
  const previewish = { "preview-1": Buffer.from(getPublicKey(sk)).toString("base64") };
  const payload = JSON.stringify({ registry_version: 1, registry_digest: "d", issued_at: new Date().toISOString(),
    context: { environment: "production", campus: null, app_version: "1.0.0" }, flags: { ...allOn } });
  const signedByPreview = { signed: true, alg: "Ed25519", kid: "preview-1", payload,
    signature: Buffer.from(sign(new TextEncoder().encode(payload), sk)).toString("base64") };
  assert.ok(verifyFlags(signedByPreview, { ...keysFor(true), ...previewish })); // a preview build would accept it
  assert.equal(verifyFlags(signedByPreview, keysFor(false)), null); // a production build does not
  const unsigned = { signed: false, alg: null, kid: null, payload, signature: null }; // what production serves now
  assert.equal(verifyFlags(unsigned, keysFor(false)), null);
  const s = nextState(initialState, verifyFlags(signedByPreview, keysFor(false)), null, Date.now());
  assert.equal(s.source, "defaults");
  assert.deepEqual(s.flags, builtInDefaults);
});

// Every way a payload can be bad; each must verify to null (treated as a failed fetch).
function badBodies() {
  const good = body(allOn);
  return {
    tampered: { ...good, payload: good.payload.replace('"dating.protected":true', '"dating.protected":false') },
    tamperedOn: (() => { const g = body({ ...allOn, "chat.direct": false }); return { ...g, payload: g.payload.replace('"chat.direct":false', '"chat.direct":true') }; })(),
    otherKey: body(allOn, { key: utils.randomSecretKey() }),
    unknownKid: { ...good, kid: "prod-9" },
    unsigned: { ...good, signed: false, signature: null },
    wrongAlg: { ...good, alg: "HS256" },
    noSignature: { ...good, signature: "" },
    garbageSignature: { ...good, signature: "!!!" },
    truncatedSignature: { ...good, signature: good.signature.slice(0, 20) },
    nonBooleanFlag: body({ ...allOn, "posts.campus_post": "yes" }),
    nullFlags: body(null),
    notJson: { ...good, payload: "{" },
    nothing: null, string: "x", array: [], empty: {},
    protoKid: { ...good, kid: "__proto__" },
  };
}

test("tampered, untrusted, unsigned or malformed payloads are rejected", () => {
  for (const [name, b] of Object.entries(badBodies())) assert.equal(verifyFlags(b, KEYS), null, name);
});

test("fail-closed client matrix: no failure turns a feature on", () => {
  let on = 0, cases = 0;
  const cachedDefaults = verifyFlags(body({ ...builtInDefaults }), KEYS);
  const NOW = Date.parse("2026-12-03T01:00:00Z");
  for (const b of Object.values(badBodies())) {
    for (const cached of [null, verifyFlags(b, KEYS), cachedDefaults]) {
      const s = nextState(initialState, verifyFlags(b, KEYS), cached, NOW);
      for (const k of LANES) { cases++; if (isOn(s, k)) on++; }
    }
  }
  console.log(`client fail-closed cases ${cases}, feature-on results ${on}`);
  assert.ok(cases >= 100);
  assert.equal(on, 0);
});

test("state: last verified copy kept on failure; defaults otherwise; shell tabs stay on", () => {
  const server = nextState(initialState, { flags: { ...builtInDefaults, "posts.campus_post": true }, issued_at: "t1" }, null);
  assert.equal(server.source, "server");
  assert.equal(nextState(server, null, null), server);
  const d = nextState(initialState, null, null);
  assert.equal(d.source, "defaults");
  for (const k of SHELL) assert.ok(isOn(d, k));
  assert.equal(isOn(d, "unknown.key"), false);
  const now = Date.parse("2026-12-03T01:00:00Z");
  const cached = { flags: { ...builtInDefaults, "posts.campus_post": true }, issued_at: "2026-12-03T00:00:00Z" };
  assert.equal(nextState(initialState, null, cached, now).source, "cache");
});

test("a replayed old or future-dated cached copy is not trusted", () => {
  const now = Date.parse("2026-12-03T01:00:00Z");
  const old = { flags: { ...builtInDefaults, "posts.campus_post": true }, issued_at: new Date(now - MAX_CACHE_AGE_MS - 1000).toISOString() };
  const future = { ...old, issued_at: new Date(now + 3600 * 1000).toISOString() };
  for (const c of [old, future, { ...old, issued_at: "not a date" }]) {
    const s = nextState(initialState, null, c, now);
    assert.equal(s.source, "defaults");
    assert.equal(isOn(s, "posts.campus_post"), false);
  }
});

test("a tab switched off leaves no gap and its deep link is unavailable", () => {
  const list = applyFlags(tabs, { ...builtInDefaults, "shell.tribes": false });
  assert.deepEqual(visibleTabs(list).map((t) => t.id), ["home", "colleges", "connections", "create"]);
  assert.equal(tabStatus("tribes", list), "unavailable");
  assert.equal(tabStatus("colleges", list), "show");
  assert.equal(visibleTabs(applyFlags(tabs, {})).length, 0); // missing flags mean off; defaults supply the five
});
