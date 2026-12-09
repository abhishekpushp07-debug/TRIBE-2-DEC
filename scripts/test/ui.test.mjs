// P005 H/I (REQ-1407): the Android UI runner (Expo web in Chromium with an Android phone profile) captures named screenshots.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, existsSync, symlinkSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
const S = join(import.meta.dirname, "..");
const one = (s) => JSON.stringify(String(s).slice(0, 400));
async function page(html) { const s = createServer((_, res) => { res.setHeader("content-type", "text/html"); res.end(html); }); await new Promise((ok) => s.listen(0, "127.0.0.1", ok)); s.unref(); return { url: `http://127.0.0.1:${s.address().port}`, close: () => s.close() }; }
const runner = (args, env = {}) => new Promise((ok) => { const e = { ...process.env, ...env }; delete e.NODE_TEST_CONTEXT; for (const [k, v] of Object.entries(env)) if (v === undefined) delete e[k]; const p = spawn(process.execPath, [join(S, "ui-runner.mjs"), ...args], { env: e }); let out = ""; p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (out += d)); p.on("exit", (code) => ok({ code, out })); });

test("H/I the runner opens a screen as an Android phone, finds the expected text and saves <out>/<feature>/screens/<state>.png", async () => {
  const p = await page('<div id="root"><h1>Proof screen</h1><p>Nothing here yet</p></div><script>document.title = navigator.userAgent.includes("Android") && matchMedia("(pointer: coarse)").matches ? "android-touch" : "desktop";</script>');
  const out = mkdtempSync(join(tmpdir(), "ui-"));
  const r = await runner(["--url", p.url, "--feature", "P005", "--state", "empty-feed", "--expect", "Nothing here yet", "--out", out]);
  assert.equal(r.code, 0, one(r.out)); const j = JSON.parse(r.out.trim().split("\n").pop());
  assert.equal(j.profile, "android-touch"); assert.deepEqual(j.viewport, { width: 390, height: 844 });
  const png = join(out, "P005", "screens", "empty-feed.png"); assert.ok(existsSync(png)); assert.equal(readFileSync(png).subarray(1, 4).toString(), "PNG");
  const miss = await runner(["--url", p.url, "--feature", "P005", "--state", "error-state", "--expect", "Something else", "--out", out]);
  assert.equal(miss.code, 1, one(miss.out)); assert.ok(existsSync(join(out, "P005", "screens", "error-state.png")), "the failing state is still captured");
  const bad = await runner(["--url", p.url, "--feature", "P005", "--state", "Bad Name", "--expect", "x", "--out", out]); assert.equal(bad.code, 2);
  p.close();
});

// P001-A.SUITE R5: Playwright looks for its own browser build. A machine may have another build installed (here 1243 while
// Playwright 1.65.2 wants 1255); then the runner uses the chromium at $PLAYWRIGHT_BROWSERS_PATH/chromium.
test("H/I when Playwright's own browser build is missing, the runner uses the chromium at $PLAYWRIGHT_BROWSERS_PATH/chromium", async () => {
  const { chromium } = createRequire(join(S, "ui-runner.mjs"))("playwright");
  const installed = [join(process.env.PLAYWRIGHT_BROWSERS_PATH ?? "/opt/pw-browsers", "chromium"), chromium.executablePath()].find((f) => existsSync(f));
  assert.ok(installed, "a chromium is installed on this machine");
  const browsers = mkdtempSync(join(tmpdir(), "pw-")); symlinkSync(installed, join(browsers, "chromium"));  // no Playwright build in it
  const p = await page("<p>Fallback browser</p>"); const out = mkdtempSync(join(tmpdir(), "ui-"));
  const r = await runner(["--url", p.url, "--feature", "P005", "--state", "fallback", "--expect", "Fallback browser", "--out", out], { PLAYWRIGHT_BROWSERS_PATH: browsers });
  p.close(); assert.equal(r.code, 0, one(r.out)); assert.ok(existsSync(join(out, "P005", "screens", "fallback.png")));
});

// P001-A.SUITE F5: with PLAYWRIGHT_BROWSERS_PATH unset, Playwright looks under the home folder's cache; when its build is not
// there either, the runner falls back to /opt/pw-browsers/chromium, where this machine keeps its chromium.
test("H/I with PLAYWRIGHT_BROWSERS_PATH unset and no Playwright build under HOME, the runner uses /opt/pw-browsers/chromium", async () => {
  assert.ok(existsSync("/opt/pw-browsers/chromium"), "this machine keeps its chromium at /opt/pw-browsers/chromium");
  const home = mkdtempSync(join(tmpdir(), "home-")); const p = await page("<p>Default browser</p>"); const out = mkdtempSync(join(tmpdir(), "ui-"));
  const r = await runner(["--url", p.url, "--feature", "P005", "--state", "default", "--expect", "Default browser", "--out", out], { PLAYWRIGHT_BROWSERS_PATH: undefined, XDG_CACHE_HOME: undefined, HOME: home });
  p.close(); assert.equal(r.code, 0, one(r.out)); assert.ok(existsSync(join(out, "P005", "screens", "default.png")));
});
