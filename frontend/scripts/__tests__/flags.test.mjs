// Flags client parity (REQ-8): the web rules are checked against mobile's own modules, case by case, plus the
// Ed25519 verifier. Run from /app/frontend: node --test "scripts/__tests__/*.test.mjs"
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { getPublicKeyAsync, signAsync, utils } from "@noble/ed25519";

import { FRONTEND, MOBILE } from "../gen-shared.mjs";

const web = (f) => import(pathToFileURL(join(FRONTEND, "src", f)).href);
const mobile = (f) => import(pathToFileURL(join(MOBILE, "src", f)).href);
const b64 = (u) => Buffer.from(u).toString("base64");
const SHELL = ["shell.home", "shell.colleges", "shell.tribes", "shell.connections", "shell.create"];
const allOn = Object.fromEntries([...SHELL, "identity.email_otp", "identity.google", "aitools.link"].map((k) => [k, true]));

async function body(flags, sk, { kid = "test-1", issued = "2026-12-03T00:00:00Z" } = {}) {
  const payload = JSON.stringify({ registry_version: 1, registry_digest: "x", issued_at: issued, context: {}, flags });
  return { signed: true, alg: "Ed25519", kid, payload, signature: b64(await signAsync(new TextEncoder().encode(payload), sk)) };
}

test("state rules equal mobile state.ts on every case (defaults, server, cache, stale, future, skew)", async () => {
  const [w, m] = [await web("flags/state.js"), await mobile("flags/state.ts")];
  assert.deepEqual(w.builtInDefaults, m.builtInDefaults);
  assert.deepEqual(w.initialState, m.initialState);
  const now = Date.parse("2026-12-10T00:00:00Z");
  const at = (ms) => new Date(now + ms).toISOString();
  const day = 24 * 3600 * 1000;
  const copies = [null, ...[-8 * day, -7 * day + 1000, -1000, 4 * 60 * 1000, 6 * 60 * 1000, "nonsense"].map((d) => ({ flags: { "x.y": true }, issued_at: typeof d === "number" ? at(d) : d }))];
  const currents = [m.initialState, { source: "server", flags: { a: true }, issuedAt: at(-1000) }, { source: "cache", flags: { b: true }, issuedAt: at(-1000) }];
  let n = 0;
  for (const cur of currents) for (const fetched of copies) for (const cached of copies) {
    assert.deepEqual(w.nextState(cur, fetched, cached, now), m.nextState(cur, fetched, cached, now));
    n++;
  }
  for (const c of copies.slice(1)) assert.equal(w.freshEnough(c.issued_at, now), m.freshEnough(c.issued_at, now), c.issued_at);
  for (const k of ["shell.home", "identity.google", "toString", "__proto__", "nope"]) {
    assert.equal(w.isOn({ flags: { "shell.home": true, "identity.google": false } }, k), m.isOn({ flags: { "shell.home": true, "identity.google": false } }, k));
  }
  console.log(`nextState cases compared: ${n}`);
});

test("trusted-key rules equal mobile: no preview-1 trust in production builds", async () => {
  const [w, m] = [await web("flags/trusted-keys.js"), await mobile("flags/trusted_keys.ts")];
  for (const p of [true, false]) assert.deepEqual(w.keysFor(p), m.keysFor(p));
  assert.deepEqual(Object.keys(w.keysFor(false)), []);
  const urls = ["https://tribe-campus-1--8mnnzfpi.preview.emergentagent.com", "https://billpe.ai", "https://tribe-campus.emergent.host", "", undefined];
  for (const dev of [true, false, undefined]) for (const u of urls) assert.equal(w.isPreviewBuild(dev, u), m.isPreviewBuild(dev, u), `${dev} ${u}`);
  assert.deepEqual(Object.keys(w.trustedKeys), [], "under Node (no NODE_ENV development, no URL) the shipped list is the production one");
});

test("verifier: valid verifies; tampered, other key, unknown kid, unsigned, bad flag values do not", async () => {
  const { verifyFlags } = await web("flags/verify.js");
  const sk = utils.randomSecretKey();
  const KEYS = { "test-1": b64(await getPublicKeyAsync(sk)) };
  const good = await body(allOn, sk);
  assert.deepEqual((await verifyFlags(good, KEYS)).flags, allOn);
  const bad = {
    tampered: { ...good, payload: good.payload.replace('"aitools.link":true', '"aitools.link":false') },
    otherKey: await body(allOn, utils.randomSecretKey()),
    unknownKid: { ...good, kid: "prod-9" },
    protoKid: { ...good, kid: "__proto__" },
    unsigned: { ...good, signed: false, signature: null },
    wrongAlg: { ...good, alg: "HS256" },
    notBoolean: await body({ ...allOn, "shell.home": "yes" }, sk),
    garbageSig: { ...good, signature: "!!!" },
    empty: null,
  };
  for (const [name, b] of Object.entries(bad)) assert.equal(await verifyFlags(b, KEYS), null, name);
});

test("REQ-8/REQ-27: a preview-1 signed body verifies for a preview build and not for a production build", async () => {
  const { verifyFlags } = await web("flags/verify.js");
  const { keysFor } = await web("flags/trusted-keys.js");
  let real = null;
  try {
    const res = await fetch("http://localhost:8001/api/v1/flags", { headers: { "x-tribe-app-version": "1.0.0" } });
    real = await res.json();
  } catch {
    real = null;
  }
  if (!real) return console.log("backend not reachable: real-payload check skipped");
  assert.ok(await verifyFlags(real, keysFor(true)), "the live preview payload verifies under the preview list");
  assert.equal(await verifyFlags(real, keysFor(false)), null, "and is refused by a production build");
});

test("registry rules equal mobile registry.ts for every on/off combination of the five shell flags", async () => {
  const [w, m] = [await web("shell/registry.js"), await mobile("shell/registry.ts")];
  assert.deepEqual(JSON.parse(JSON.stringify(w.tabs)), JSON.parse(JSON.stringify(m.tabs)));
  for (let mask = 0; mask < 32; mask++) {
    const flags = Object.fromEntries(SHELL.map((k, i) => [k, Boolean(mask & (1 << i))]));
    const [wl, ml] = [w.applyFlags(w.tabs, flags), m.applyFlags(m.tabs, flags)];
    assert.deepEqual(w.visibleTabs(wl).map((e) => e.id), m.visibleTabs(ml).map((e) => e.id));
    for (const id of ["home", "colleges", "tribes", "connections", "create", "nope"]) assert.equal(w.tabStatus(id, wl), m.tabStatus(id, ml));
  }
});

test("language pick equals mobile pickLanguage", async () => {
  const [w, m] = [await web("i18n/index.js"), await mobile("i18n/strings.ts")];
  for (const l of [[], ["hi-IN"], ["en-GB", "hi"], ["fr", "hi_IN"], ["fr"], ["HI"], ["mr-IN", "en"]]) assert.equal(w.pickLanguage(l), m.pickLanguage(l), l.join());
});
