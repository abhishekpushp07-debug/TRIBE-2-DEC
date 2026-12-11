// P007 D-149: the issuer double is a supervised child of the preview shim, reachable under /api/_issuer, and it refuses
// to start in a production build.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
const ROOT = join(import.meta.dirname, "..", "..");
// P001-A.SUITE R7: mobile/.env (untracked) is read inside the preview test, so a checkout without it still runs and names
// every test here; read at load time, its absence failed the whole file and hid the production-build test.
test("the preview serves the issuer double's discovery document and a working sign-in start", async () => {
  const f = join(ROOT, "mobile/.env"); assert.ok(existsSync(f), "mobile/.env (untracked) names the running preview in EXPO_PUBLIC_BACKEND_URL");
  const env = Object.fromEntries(readFileSync(f, "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]));
  const BASE = env.EXPO_PUBLIC_BACKEND_URL;
  const d = await fetch(`${BASE}/api/_issuer/.well-known/openid-configuration`);
  assert.equal(d.status, 200); const doc = await d.json();
  assert.deepEqual(doc.code_challenge_methods_supported, ["S256"]); assert.ok(doc.authorization_endpoint.startsWith(`${BASE}/api/_issuer/`));
  const r = await fetch(`${BASE}/api/v1/auth/start`, { method: "POST", headers: { "content-type": "application/json", "idempotency-key": `k-${Date.now()}-preview` },
    body: JSON.stringify({ clientId: "tribe-mobile", returnRoute: "tribe://auth/callback", codeChallenge: "a".repeat(43), codeChallengeMethod: "S256" }) });
  assert.equal(r.status, 200); assert.ok((await r.json()).authorizeUrl.startsWith(`${BASE}/api/_issuer/authorize?`));
});
test("the issuer double refuses a production build", () => {
  const r = spawnSync(process.execPath, [join(ROOT, "apps/issuer/dist/src/main.js")], { env: { ...process.env, NODE_ENV: "production", ISSUER_ID: "x", ISSUER_PUBLIC_URL: "x", ISSUER_SIGNING_SECRET: "x", ISSUER_PORT: "0" }, encoding: "utf8", timeout: 5000 });
  assert.equal(r.status, 78); assert.match(r.stderr, /issuer_double_refused/);
});
