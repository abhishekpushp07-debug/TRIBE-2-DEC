// P005 H/I (REQ-1407): the Android UI runner. Expo web rendered in Chromium with an Android phone profile (390×844,
// touch, Android user agent), because the pod is arm64 without /dev/kvm (no emulator) and phones cannot reach it.
// It captures <out>/<feature>/screens/<state>.png for every state, passing or not, and fails when the text is missing.
//   node scripts/ui-runner.mjs --url <url> --feature <id> --state <kebab-name> --expect "<visible text>" [--out <dir>]
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
const a = {}; const argv = process.argv.slice(2); for (let i = 0; i < argv.length; i += 2) a[argv[i].replace(/^--/, "")] = argv[i + 1];
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a.state || "") || !/^[A-Z]\d{2,3}$/.test(a.feature || "") || !a.url || !a.expect) {
  console.error("ui-runner: --url, --feature (A01, P005), --state (kebab-case) and --expect are required"); process.exit(2);
}
const { chromium } = createRequire(import.meta.url)("playwright");
const viewport = { width: 390, height: 844 };
const dir = join(a.out || "memory/product/try/evidence", a.feature, "screens"); mkdirSync(dir, { recursive: true });
const shot = join(dir, `${a.state}.png`);
// P001-A.SUITE R5: Playwright looks for its own browser build; a machine may have another build installed instead (here 1243
// while Playwright 1.65.2 wants 1255). Then the chromium at $PLAYWRIGHT_BROWSERS_PATH/chromium is used, if there is one.
const installed = join(process.env.PLAYWRIGHT_BROWSERS_PATH || "/opt/pw-browsers", "chromium");
const browser = await chromium.launch().catch((e) => {
  if (!/Executable doesn't exist/.test(String(e)) || !existsSync(installed)) throw e;
  return chromium.launch({ executablePath: installed });
});
try {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "en-IN", timezoneId: "Asia/Kolkata",
    userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36" });
  const page = await ctx.newPage(); await page.goto(a.url, { timeout: 60_000 });
  let found = true;
  try { await page.getByText(a.expect, { exact: false }).first().waitFor({ state: "visible", timeout: Number(a.timeout || 30_000) }); } catch { found = false; }
  // Entrance animations and web fonts: let the screen settle so the picture shows what the text check saw.
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {}); await page.waitForTimeout(Number(a.settle || 2500));
  // eslint-disable-next-line no-undef -- runs in the browser
  const profile = await page.evaluate(() => (navigator.userAgent.includes("Android") && window.matchMedia("(pointer: coarse)").matches ? "android-touch" : "desktop"));
  await page.screenshot({ path: shot });
  console.log(JSON.stringify({ ok: found, feature: a.feature, state: a.state, expect: a.expect, profile, viewport, screenshot: shot }));
  process.exitCode = found ? 0 : 1;
} finally { await browser.close(); }
