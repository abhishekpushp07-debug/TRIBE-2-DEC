// P006 journeys in the Android-profile browser (Expo web, Chromium, 390×844, touch). Not part of `make verify`
/* global document, localStorage, sessionStorage -- browser code inside page.evaluate */
// (it needs a running Expo server):  MOBILE_URL=http://127.0.0.1:3002 SHOTS=<dir> node --test scripts/test/e2e/mobile.e2e.mjs
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");
const URL0 = process.env.MOBILE_URL || "http://127.0.0.1:3002"; const SHOTS = process.env.SHOTS || "/tmp/p006-shots"; mkdirSync(SHOTS, { recursive: true });
let browser, ctx, page;
const UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";
before(async () => { browser = await chromium.launch(); ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA, locale: "en-IN", timezoneId: "Asia/Kolkata" }); page = await ctx.newPage(); });
after(async () => { await browser?.close(); });
const go = async (path) => { try { await page.goto(URL0 + path, { timeout: 120_000 }); } catch (e) { assert.fail(`could not open ${path}: ${String(e).split("\n")[0]}`); } };
const see = async (t, ms = 60_000) => { try { await page.getByText(t, { exact: false }).first().waitFor({ state: "visible", timeout: ms }); } catch { assert.fail(`not visible within ${ms} ms: ${t}`); } };
// A control that is missing is a failed assertion, not a Playwright timeout.
const tid = (id) => ({ click: async () => { try { await page.getByTestId(id).first().click({ timeout: 20_000 }); } catch { assert.fail(`no control ${id}`); } }, isVisible: async () => { try { await page.getByTestId(id).first().waitFor({ state: "visible", timeout: 20_000 }); return true; } catch { return false; } } });
const shot = (n) => page.screenshot({ path: join(SHOTS, `${n}.png`) });
const body = () => page.locator("body").innerText();
const RAW_KEY = /\b(home|settings|demo|states|errors|status|offline|neutral|item|common|lang)\.[a-zA-Z_.]+\b/;

test("JRN-1501 the preview shows the new Tribe Home with the brand and a connection status, no legacy screens", async () => {
  await go("/"); await see("Learn and make, together."); assert.ok(await tid("brand-wordmark").isVisible(), "the Tribe wordmark");
  assert.ok(await tid("connection-status").isVisible(), "the subtle connection status");
  const b = await body(); assert.doesNotMatch(b, /Nothing from your campus yet|Colleges|Connections/, "no legacy screens"); await see("Connected", 30_000); await shot("home-en-light");
});

test("JRN-1502 Settings switches every string to Hindi and back, never showing a key name", async () => {
  await go("/settings"); await see("Language"); await tid("lang-hi").click(); await see("भाषा"); assert.doesNotMatch(await body(), RAW_KEY);
  await go("/"); await see("साथ मिलकर सीखें और बनाएँ।"); assert.doesNotMatch(await body(), RAW_KEY); await shot("home-hi-light");
  await go("/settings"); await tid("theme-dark").click(); await go("/"); await see("साथ मिलकर सीखें और बनाएँ।"); await shot("home-hi-dark");
  await go("/settings"); await tid("lang-en").click(); await see("Language"); await go("/"); await see("Learn and make, together."); await shot("home-en-dark");
  await go("/settings"); await tid("theme-light").click(); await see("Language");
});

test("JRN-1503 the demo screen forces all five states, each with its own words, in English and Hindi", async () => {
  const words = { en: ["Loading", "Nothing to show yet", "Here is everything", "This could not load", "Your access changed"], hi: ["लोड हो रहा है", "अभी दिखाने को कुछ नहीं", "यह रहा सब कुछ", "यह लोड नहीं हो सका", "आपकी पहुँच बदल गई है"] };
  for (const lang of ["en", "hi"]) {
    await go("/settings"); await tid(`lang-${lang}`).click(); await go("/demo");
    for (const [i, s] of ["loading", "empty", "ready", "failed", "access_changed"].entries()) { await tid(`state-${s}`).click(); await see(words[lang][i]); await shot(`demo-${s}-${lang}`); }
  }
  await go("/settings"); await tid("lang-en").click(); await see("Language");
});

test("JRN-1504 network off shows the offline state; back on, the screen recovers by itself", async () => {
  await go("/"); await see("Connected", 30_000); await ctx.setOffline(true);
  try { await see("You are offline", 20_000); await shot("offline-en"); } finally { await ctx.setOffline(false); } await page.getByText("You are offline").first().waitFor({ state: "hidden", timeout: 30_000 }); await see("Connected", 30_000);
});

test("JRN-1505 account A's draft and slow request never reach account B (switch on the same screen, no reload)", async () => {
  await go("/demo"); await tid("demo-account-a").click(); await see("Current: Account A"); await tid("draft-add").click(); await see("Drafts: 1");
  await tid("slow-start").click(); await tid("demo-account-b").click(); await see("Current: Account B"); await see("Drafts: 0");
  await page.waitForTimeout(2500); assert.doesNotMatch(await body(), /Result for acct-a/, "the late response is dropped"); await shot("isolation-b");
  await tid("slow-start").click(); await see("Result for acct-b", 10_000);
  await tid("demo-account-a").click(); await see("Drafts: 0", 10_000);
});

test("JRN-1506 a notification for account A opens nothing private while B is current", async () => {
  await go("/settings"); await tid("account-b").click(); await go("/notify?account=acct-a&route=item&id=n-41"); await see("Nothing to show here"); assert.doesNotMatch(await body(), /n-41/);
  await go("/notify?account=acct-b&route=item&id=n-42"); await see("Opened from a link: n-42"); await shot("notify-neutral");
});

test("JRN-1507 a deep link opened before the account is known resolves after it loads, by route id only", async () => {
  await go("/open?link=" + encodeURIComponent("tribe://item/n-7")); await see("Opened from a link: n-7"); assert.match(page.url(), /\/item\/n-7$/);
  await go("/open?link=" + encodeURIComponent("tribe://item/n-7?email=a@b.c")); await see("This link cannot be opened");
});

test("JRN-1508 at 200% font scale nothing is clipped, every control is labelled and at least 48dp", async () => {
  for (const p of ["/", "/settings", "/demo"]) {
    await go(p + "?fontScale=2"); await page.waitForTimeout(1500);
    const bad = await page.$$eval('[role="button"]', (els) => els.map((e) => ({ l: e.getAttribute("aria-label"), w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height, clip: e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 })).filter((x) => !x.l || x.w < 48 || x.h < 48 || x.clip));
    assert.deepEqual(bad, [], p); await shot(`fontscale-200-${p.replace(/\W/g, "") || "home"}`);
  }
});

test("G focus order follows the reading order (Tab walks controls top to bottom)", async () => {
  await go("/settings"); await see("Language"); const ys = [];
  for (let i = 0; i < 8; i++) { await page.keyboard.press("Tab"); const y = await page.evaluate(() => { const e = document.activeElement; return e && e.getAttribute("role") === "button" ? Math.round(e.getBoundingClientRect().top) : null; }); if (y !== null) ys.push(y); }
  assert.ok(ys.length >= 5, `focused ${ys.length} controls`); assert.deepEqual(ys, [...ys].sort((a, b) => a - b), `focus moved upward: ${ys.join(",")}`);
});

test("V second-account sweep: after A → B, the device storage holds nothing of A and no private draft text", async () => {
  await go("/demo"); await tid("demo-account-a").click(); await see("Current: Account A"); await tid("draft-add").click(); await see("Drafts: 1");
  const before = await page.evaluate(() => JSON.stringify(Object.fromEntries(Object.entries(localStorage))));
  assert.match(before, /acct-a/, "A's draft partition was persisted"); assert.doesNotMatch(before, /draft text stays on the phone/, "the draft text itself is private: never in plain storage");
  await tid("demo-account-b").click(); await see("Current: Account B"); await page.waitForTimeout(500);
  const after = await page.evaluate(() => JSON.stringify(Object.fromEntries(Object.entries(localStorage))));
  assert.doesNotMatch(after, /acct-a/, "nothing keyed to A remains"); assert.equal(await page.evaluate(() => sessionStorage.getItem("tribe.session.account")), "acct-b");
});

test("H sign-out survives a reload; unknown routes and bad links get Tribe's own words; a malformed item id is refused", async () => {
  await go("/settings"); await tid("sign-out").click(); await see("Current: Signed out"); await go("/settings"); await see("Current: Signed out");
  await go("/notify?account=acct-a&route=item&id=n-41"); await see("Nothing to show here");
  await go("/settings"); await tid("account-a").click(); await see("Current: Account A");
  await go("/no-such-page"); await see("This page does not exist"); assert.doesNotMatch(await body(), /Unmatched Route|Sitemap/);
  await go("/open?link=" + encodeURIComponent("https://evil.example/item/1")); await see("This link cannot be opened");
  await go("/item/" + encodeURIComponent("<b>x</b>")); await see("This link cannot be opened"); assert.doesNotMatch(await body(), /Check your connection/); await tid("item-bad-home").click(); await see("Learn and make, together.");
});
