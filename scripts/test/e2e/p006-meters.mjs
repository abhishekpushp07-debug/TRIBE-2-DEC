// P006 Q-1502 / Q-1503 meters (measurement harness, not part of make verify).
/* global document -- browser code inside page.evaluate */
//   node scripts/test/e2e/p006-meters.mjs <web export dir> <android export dir>
// Q-1502: the production web export served locally, Chromium Android profile, Lighthouse "Slow 4G" throttle
// (1.6 Mbps down, 750 kbps up, 150 ms RTT), fresh context each run, ms from navigation start until the Home text shows.
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync, readdirSync } from "node:fs";
import { join, extname } from "node:path";
import { gzipSync } from "node:zlib";
import { createRequire } from "node:module";
import { cpuQuota } from "../../cpu-quota.mjs";
const { chromium } = createRequire(import.meta.url)("playwright");
const [web, android] = process.argv.slice(2); const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".ttf": "font/ttf", ".png": "image/png", ".json": "application/json", ".ico": "image/x-icon" };
const srv = createServer((req, res) => { let p = join(web, decodeURIComponent(new URL(req.url, "http://x").pathname)); if (!existsSync(p) || statSync(p).isDirectory()) p = join(web, "index.html");
  res.setHeader("content-type", TYPES[extname(p)] ?? "application/octet-stream");
  // gzip like any real host or CDN does for text assets
  if (/\.(js|html|css|json)$/.test(p) && /gzip/.test(req.headers["accept-encoding"] ?? "")) { res.setHeader("content-encoding", "gzip"); res.end(gzipSync(readFileSync(p))); } else res.end(readFileSync(p)); });
await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); const url = `http://127.0.0.1:${srv.address().port}/`;
const PROFILES = { "4G (Chrome DevTools preset: 9 Mbps / 1.5 Mbps / 60 ms)": [60, 9, 1.5], "Slow 4G (Lighthouse mobile: 1.6 Mbps / 750 kbps / 150 ms)": [150, 1.6, 0.75] };
const b = await chromium.launch(); const results = {};
for (const [name, [lat, down, up]] of Object.entries(PROFILES)) { const runs = [];
  for (let i = 0; i < 5; i++) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36" });
    const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
    await cdp.send("Network.enable"); await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: lat, downloadThroughput: (down * 1024 * 1024) / 8, uploadThroughput: (up * 1024 * 1024) / 8 });
    await page.goto(url, { waitUntil: "commit" }); await page.waitForFunction(() => document.body.innerText.includes("Learn and make, together."), null, { timeout: 60_000, polling: 50 });
    runs.push(Math.round(await page.evaluate(() => performance.now()))); await ctx.close();
  }
  results[name] = { runs_ms: runs, median_ms: [...runs].sort((x, y) => x - y)[2] };
}
// R: a low-end profile: CPU 4× slower, 4G, cold start; startup time, JS heap after start, and page errors (crash-free).
const low = []; let errors = 0, heap = 0;
for (let i = 0; i < 5; i++) {
  const ctx = await b.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); page.on("pageerror", () => errors++); const cdp = await ctx.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 }); await cdp.send("Network.enable"); await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 60, downloadThroughput: (9 * 1024 * 1024) / 8, uploadThroughput: (1.5 * 1024 * 1024) / 8 });
  await page.goto(url, { waitUntil: "commit" }); await page.waitForFunction(() => document.body.innerText.includes("Learn and make, together."), null, { timeout: 60_000, polling: 50 });
  low.push(Math.round(await page.evaluate(() => performance.now()))); heap = Math.max(heap, await page.evaluate(() => (performance.memory?.usedJSHeapSize ?? 0))); await ctx.close();
}
results["low-end (CPU 4× slower, 4G)"] = { runs_ms: low, median_ms: [...low].sort((x, y) => x - y)[2], max_js_heap_mib: +(heap / 1048576).toFixed(1), page_errors: errors };
await b.close(); srv.close();
const js = (d) => readdirSync(d, { recursive: true }).filter((f) => String(f).endsWith(".js")).reduce((n, f) => n + statSync(join(d, String(f))).size, 0);
console.log(JSON.stringify({ evidence: "Q-1502", served: "production web export, gzip", results, web_js_bytes: js(web), cpu_quota: cpuQuota().label }));
if (android) console.log(JSON.stringify({ evidence: "Q-1503", android_js_bytes: js(android), android_js_mib: +(js(android) / 1048576).toFixed(2), cpu_quota: cpuQuota().label }));
