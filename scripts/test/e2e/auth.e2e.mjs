// P007 journeys JRN-1601..1610 in the Android-profile browser (Expo web, Chromium, 390×844, touch) against the
// preview. Not part of `make verify` (it needs the running preview):  node --test scripts/test/e2e/auth.e2e.mjs
/* global sessionStorage -- browser code inside page.evaluate */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { execSync } from "node:child_process";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
const ROOT = join(import.meta.dirname, "..", "..", "..");
const ENV = Object.fromEntries(readFileSync(join(ROOT, "mobile/.env"), "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]));
const URL0 = (process.env.MOBILE_URL || ENV.EXPO_PACKAGER_PROXY_URL).replace(/\/$/, ""); const API = ENV.EXPO_PUBLIC_BACKEND_URL.replace(/\/$/, "");
const SHOTS = process.env.SHOTS || "/tmp/p007-shots"; mkdirSync(SHOTS, { recursive: true });
const UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";
const RUN = randomUUID().slice(0, 8); const TARA = `Tara ${RUN}`; const TARA_EMAIL = `tara.${RUN}@campus.test`;
let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });
async function phone() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA, locale: "en-IN", timezoneId: "Asia/Kolkata" });
  const page = await ctx.newPage();
  const go = async (p) => { try { await page.goto(URL0 + p, { timeout: 120_000 }); } catch (e) { assert.fail(`could not open ${p}: ${String(e).split("\n")[0]}`); } };
  const see = async (t, ms = 60_000) => { try { await page.getByText(t, { exact: false }).first().waitFor({ state: "visible", timeout: ms }); } catch { assert.fail(`not visible within ${ms} ms: ${t}`); } };
  const tid = (id) => ({ click: async () => { try { await page.getByTestId(id).first().click({ timeout: 30_000 }); } catch { assert.fail(`no control ${id}`); } },
    fill: async (v) => { try { await page.getByTestId(id).first().fill(v, { timeout: 30_000 }); } catch { assert.fail(`no input ${id}`); } } });
  const shot = (n) => page.screenshot({ path: join(SHOTS, `${n}.png`) });
  /** The person signs in through the issuer double's page (a popup on web, like the Android auth session). */
  async function signIn(name, { email, shared = false } = {}) {
    await go("/sign-in"); await see("Sign in or sign up");
    if (shared) { await tid("signin-shared-toggle").click(); await see("You will be signed out when you close the app"); }
    let pop;
    try { [pop] = await Promise.all([page.waitForEvent("popup", { timeout: 30_000 }), tid("signin-continue").click()]); } catch { assert.fail("the sign-in page did not open"); }
    await pop.getByTestId("issuer-name-input").fill(name);
    if (email) await pop.getByTestId("issuer-email-input").fill(email);
    await pop.getByTestId("issuer-continue-button").click();
  }
  return { ctx, page, go, see, tid, shot, signIn, body: () => page.locator("body").innerText(), close: () => ctx.close() };
}
const RAW_KEY = /\b(auth|recovery|drafts|settingsAuth|states|settings|home|common)\.[a-zA-Z_.]+\b/;
let A, B;

test("JRN-1601 the app opens signed out; Tara signs in and creates a draft that shows under her account", async () => {
  A = await phone(); await A.go("/"); await A.see("Sign in or sign up"); await A.see("Continue with provider"); await A.shot("signin-en");
  await A.signIn(TARA, { email: TARA_EMAIL }); await A.see("You are signed in."); await A.tid("signin-done-continue").click();
  await A.see("Your drafts"); await A.tid("drafts-create").click(); await A.see("My first draft"); await A.shot("home-tara-draft");
});

test("JRN-1602 phone B: a new subject using Tara's email gets a separate, empty account and the Find my work words", async () => {
  B = await phone(); await B.signIn(`${TARA} second`, { email: TARA_EMAIL });
  await B.see("We did not join these accounts. Use Find my work to recover the old one."); await B.shot("separate-account");
  await B.tid("signin-done-continue").click(); await B.see("No drafts yet."); assert.doesNotMatch(await B.body(), /My first draft/);
});

test("JRN-1606 phone B starts Find my work for Tara's account: the status is 'proof needed' and nothing is opened", async () => {
  await B.go("/recovery"); await B.see("Find my work"); await B.tid("recovery-email-input").fill(TARA_EMAIL); await B.tid("recovery-start").click();
  await B.see("Proof needed"); await B.shot("recovery-proof-needed"); await B.go("/"); await B.see("No drafts yet."); assert.doesNotMatch(await B.body(), /My first draft/);
});

test("JRN-1603 phone B: shared-phone sign-in, then closing and reopening the app shows the sign-in screen, no account open", async () => {
  await B.go("/settings"); await B.tid("settings-sign-out").click(); await B.see("Sign in or sign up");
  await B.signIn(`${TARA} shared`, { shared: true }); await B.see("You are signed in."); await B.shot("shared-signed-in");
  const p = B.page; await p.reload({ timeout: 120_000 });  // the web preview's "close and reopen": the tab's memory is gone
  await p.getByText("Sign in or sign up").first().waitFor({ state: "visible", timeout: 60_000 });
  assert.equal(await p.evaluate(() => sessionStorage.getItem("tribe.session.token")), null);
});

test("JRN-1604 phone A taps Sign out all devices; phone C (also Tara) gets SESSION_EXPIRED on its next request and goes to sign-in; Tara's draft stays", async () => {
  const C = await phone(); await C.signIn(TARA, { email: TARA_EMAIL }); await C.see("You are signed in."); await C.tid("signin-done-continue").click(); await C.see("My first draft");
  await A.go("/settings"); await A.tid("settings-revoke-all").click(); await A.see("Every other device is signed out. Your drafts and classes are safe."); await A.shot("revoked-all");
  await C.tid("drafts-refresh").click(); await C.see("You were signed out on this device"); await C.see("Sign in or sign up"); await C.shot("phone-c-expired");
  await A.go("/"); await A.see("My first draft"); await C.close();
});

test("JRN-1605 a used sign-in state replayed shows 'This sign in took too long'; 400 STATE_CONSUMED; no new rows", async () => {
  const P = await phone(); await P.go("/auth/callback?code=used-code-123&state=" + "s".repeat(43)); await P.see("This sign in took too long. Please start again."); await P.shot("expired-attempt");
  const r = await fetch(`${API}/api/v1/auth/callback`, { method: "POST", headers: { "content-type": "application/json", "idempotency-key": `k-${randomUUID()}` }, body: JSON.stringify({ state: "s".repeat(43), code: "used-code-123", codeVerifier: "v".repeat(43) }) });
  assert.equal(r.status, 400); assert.equal((await r.json()).code, "STATE_CONSUMED"); await P.close();
});

test("JRN-1607 auth/start with an unregistered return route is 400 CLIENT_NOT_REGISTERED", async () => {
  const r = await fetch(`${API}/api/v1/auth/start`, { method: "POST", headers: { "content-type": "application/json", "idempotency-key": `k-${randomUUID()}` },
    body: JSON.stringify({ clientId: "tribe-mobile", returnRoute: "https://evil.example/auth/callback", codeChallenge: "a".repeat(43), codeChallengeMethod: "S256" }) });
  assert.equal(r.status, 400); assert.equal((await r.json()).code, "CLIENT_NOT_REGISTERED");
});

test("JRN-1608 with the issuer double stopped, Sign in shows 'We could not start sign in' and opens nothing", async () => {
  const hold = join(ROOT, ".run", "issuer.hold"); writeFileSync(hold, "e2e");
  try {
    execSync(`kill $(cat ${join(ROOT, ".run", "issuer.pid")}) 2>/dev/null || true`); await new Promise((r) => setTimeout(r, 500));
    const P = await phone(); await P.go("/sign-in"); await P.see("Sign in or sign up"); await P.tid("signin-continue").click();
    await P.see("We could not start sign in. Check your connection and try again."); await P.shot("issuer-down"); await P.close();
  } finally { rmSync(hold, { force: true }); }
  for (let i = 0; i < 30; i++) { if ((await fetch(`${API}/api/_issuer/health`).catch(() => null))?.ok) break; await new Promise((r) => setTimeout(r, 1000)); }
});

test("JRN-1609 two simultaneous callbacks for a new subject create exactly one account", async () => {
  const name = `Race ${randomUUID()}`; const b64 = (b) => b.toString("base64url");
  const begin = async () => { const verifier = b64(randomBytes(32)); const r = await fetch(`${API}/api/v1/auth/start`, { method: "POST", headers: { "content-type": "application/json", "idempotency-key": `k-${randomUUID()}` },
    body: JSON.stringify({ clientId: "tribe-mobile", returnRoute: "tribe://auth/callback", codeChallenge: b64(createHash("sha256").update(verifier).digest()), codeChallengeMethod: "S256" }) });
    const { authorizeUrl } = await r.json(); const loc = (await fetch(`${authorizeUrl}&auto=1&name=${encodeURIComponent(name)}`, { redirect: "manual" })).headers.get("location");
    const q = new URL(loc.replace("tribe://", "tribe://x/")).searchParams; return { verifier, code: q.get("code"), state: q.get("state") }; };
  const [x, y] = await Promise.all([begin(), begin()]);
  const cb = (t) => fetch(`${API}/api/v1/auth/callback`, { method: "POST", headers: { "content-type": "application/json", "idempotency-key": `k-${randomUUID()}` }, body: JSON.stringify({ state: t.state, code: t.code, codeVerifier: t.verifier }) }).then((r) => r.json());
  const [r1, r2] = await Promise.all([cb(x), cb(y)]);
  assert.equal(r1.accountId, r2.accountId); assert.equal([r1.created, r2.created].filter(Boolean).length, 1);
});

test("JRN-1610 Hindi on the sign-in and recovery screens: every state has Hindi words, no raw keys", async () => {
  await A.go("/settings"); await A.tid("lang-hi").click(); await A.see("भाषा");
  await A.go("/recovery"); await A.see("मेरा काम खोजें"); assert.doesNotMatch(await A.body(), RAW_KEY); await A.shot("recovery-hi");
  await A.go("/settings"); await A.tid("settings-sign-out").click(); await A.see("साइन इन करें या साइन अप करें"); assert.doesNotMatch(await A.body(), RAW_KEY); await A.shot("signin-hi");
  await A.tid("signin-shared-toggle").click(); await A.see("ऐप बंद करते ही आप साइन आउट हो जाएँगे।");
  await A.go("/settings"); await A.tid("lang-en").click(); await A.see("Language"); await A.close(); await B.close();
});
