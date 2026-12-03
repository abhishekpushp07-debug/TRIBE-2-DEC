"""Phase-8w quality checks: JRN-12, JRN-14 / Q-3 (axe-core), Q-1 (first render), Q-2 (bundle), Q-7 (devices).
- The production-like build (REACT_APP_BACKEND_URL without ".preview.") is served on :5055 by tools/serve_build.py.
  It trusts no preview key, exactly as production: the preview-signed flags are refused, built-in defaults apply.
- Sign-in screens (identity flags on) are checked on the main preview URL.
Run: PLAYWRIGHT_BROWSERS_PATH=/pw-browsers python3 run_checks.py [q1 q2 q3 q7 jrn12]"""
import asyncio
import gzip
import json
import statistics
import subprocess
import sys
import time
from pathlib import Path

from playwright.async_api import async_playwright

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE / "tools"))
from identity import sink_code  # noqa: E402
from hosts import loopback, preview, scrub  # noqa: E402

PROD = loopback(5055)
PREVIEW = preview()
AXE = Path("/app/frontend/node_modules/axe-core/axe.min.js").read_text()
OUT = HERE / "results"
OUT.mkdir(exist_ok=True)
T = lambda tid: f'[data-testid="{tid}"]'  # noqa: E731
SHELL_ROUTES = ["/home", "/colleges", "/tribes", "/connections", "/search", "/inbox", "/profile", "/does-not-exist"]
report = {}


async def ctx_page(browser, width=390, scheme="light", **kw):
    ctx = await browser.new_context(viewport={"width": width, "height": 844 if width < 1024 else 900}, color_scheme=scheme, **kw)
    return ctx, await ctx.new_page()


async def axe(page):
    await page.add_script_tag(content=AXE)
    res = await page.evaluate("async () => (await axe.run(document, { resultTypes: ['violations'] })).violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, help: v.help }))")
    return res


async def q3(p):
    browser = await p.chromium.launch()
    rows, session = [], []
    for scheme in ["light", "dark"]:
        for width in [390, 1440]:
            ctx, page = await ctx_page(browser, width, scheme)
            for r in SHELL_ROUTES:
                await page.goto(PROD + r)
                await page.wait_for_selector(f'{T("screen-" + r[1:])}, {T("not-available-screen")}')
                rows.append({"where": f"prod {scheme} {width} {r}", "violations": await axe(page)})
            await page.goto(PROD + "/tribes")
            await page.click(T("tab-create"))
            await page.wait_for_selector(T("create-sheet"))
            await page.wait_for_timeout(400)
            rows.append({"where": f"prod {scheme} {width} /tribes + Create sheet", "violations": await axe(page)})
            await ctx.close()
        # identity flags on: the sign-in screens and the signed-in Profile, on preview
        ctx, page = await ctx_page(browser, 390, scheme)
        for r, sel in [("/welcome", "welcome-screen"), ("/welcome?error=google", "welcome-error"), ("/sign-in/email", "email-screen"),
                       ("/sign-in/age", "age-screen"), ("/sign-in/age?declined=1", "age-declined-screen")]:
            await page.goto(PREVIEW + r)
            await page.wait_for_selector(T(sel))
            rows.append({"where": f"preview {scheme} 390 {r}", "violations": await axe(page)})
        addr = f"delivered+w8x{scheme}{time.strftime('%H%M%S')}@resend.dev"
        codes = {}

        async def via_sink(route):  # upstream email is rate-limited (429): issue the code through the operator sink
            codes["c"] = sink_code(addr)
            await route.fulfill(status=200, content_type="application/json", body='{"status":"sent","expires_in":600}')
        await ctx.route("**/api/v1/auth/email/request", via_sink)
        await page.goto(PREVIEW + "/sign-in/email")
        await page.fill(T("email-input"), addr)
        await page.click(T("email-continue-button"))
        await page.wait_for_selector(T("code-screen"))
        await page.fill(T("code-input"), "1")
        rows.append({"where": f"preview {scheme} 390 /sign-in/code", "violations": await axe(page)})
        if scheme == "light":  # sign in once; the dark pass reuses the HTTP-only session cookies
            await page.fill(T("code-input"), codes["c"])
            await page.wait_for_selector(T("age-screen"))
            await page.click(T("age-confirm-button"))
            await page.wait_for_url(PREVIEW + "/home")
            session = await ctx.cookies()
        else:
            await ctx.add_cookies(session)
        await page.goto(PREVIEW + "/profile")
        await page.wait_for_selector(T("profile-masked-email"))
        rows.append({"where": f"preview {scheme} 390 /profile signed in", "violations": await axe(page)})
        await ctx.close()
    await browser.close()
    bad = [(r["where"], v) for r in rows for v in r["violations"] if v["impact"] in ("serious", "critical")]
    minor = sorted({f'{v["id"]} ({v["impact"]})' for r in rows for v in r["violations"] if v["impact"] not in ("serious", "critical")})
    report["Q-3"] = {"scans": len(rows), "serious_or_critical": len(bad), "details": bad, "other_impacts": minor}
    print(f"Q-3 axe: {len(rows)} scans, serious+critical = {len(bad)}; other: {minor}")


async def q1_q2(p):
    browser = await p.chromium.launch()
    times, slow, loaded = [], [], {}
    for i in range(10):
        ctx, page = await ctx_page(browser, 390)  # a new context = cold cache
        cdp = None
        if i >= 5:  # runs 6-10 under a throttled "fast 3G-ish" profile (1.6 Mbps, 150 ms RTT) and 4x CPU slowdown
            cdp = await ctx.new_cdp_session(page)
            await cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 150, "downloadThroughput": 200000, "uploadThroughput": 100000})
            await cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})
        if i == 0:
            page.on("response", lambda r: "/static/" in r.url and loaded.setdefault(r.url, r))
        await page.goto(PROD + "/", wait_until="commit")
        ms = await page.wait_for_function("() => { const b = document.querySelector('[data-testid=bottom-tab-bar]'); return b && b.querySelectorAll('a,button').length === 5 && b.getBoundingClientRect().height > 0 && performance.now(); }", polling="raf", timeout=30000)
        (times if i < 5 else slow).append(round(await ms.json_value()))
        if i == 0:
            await page.wait_for_load_state("networkidle")
            sizes = {}
            for url, r in loaded.items():
                body = await r.body()
                sizes[url.split("/static/")[1]] = {"raw": len(body), "gzip": len(gzip.compress(body, 9))}
            report["Q-2"] = {"first_route_assets": sizes, "gzip_kb_total": round(sum(s["gzip"] for s in sizes.values()) / 1024, 1)}
        await ctx.close()
    await browser.close()
    report["Q-1"] = {"runs_ms": times, "median_ms": statistics.median(times), "throttled_runs_ms": slow, "throttled_median_ms": statistics.median(slow)}
    print(f"Q-1 first render (5 tabs visible) median {statistics.median(times)} ms {times}; throttled median {statistics.median(slow)} ms {slow}")
    print(f"Q-2 first-route JS+CSS gzip {report['Q-2']['gzip_kb_total']} KB {report['Q-2']['first_route_assets']}")


async def jrn12(p):
    browser = await p.chromium.launch()
    out = {}
    unsigned = json.dumps({"signed": False, "alg": None, "kid": None, "signature": None,
                           "payload": json.dumps({"issued_at": "2026-12-03T00:00:00Z", "flags": {"identity.email_otp": True, "identity.google": True, "shell.home": True}})})
    for case in ["preview-signed (refused by production keys)", "unsigned"]:
        ctx, page = await ctx_page(browser, 390)
        if case == "unsigned":
            await ctx.route("**/api/v1/flags", lambda r: r.fulfill(status=200, content_type="application/json", body=unsigned))
        await page.goto(PROD + "/")
        await page.wait_for_selector(T("bottom-tab-bar"))
        await page.wait_for_timeout(800)
        welcome = await page.locator(T("welcome-screen")).count()
        labels = await page.locator(T("bottom-tab-bar") + " > *").all_inner_texts()
        await page.goto(PROD + "/welcome")
        await page.wait_for_selector(T("bottom-tab-bar"))
        out[case] = {"url": page.url, "welcome_shown": welcome, "tabs": labels, "/welcome lands on": page.url.replace(PROD, "")}
        if case == "unsigned":
            await page.screenshot(path=str(HERE / "screens/prod-390-flags-off-home.png"))
        await ctx.close()
    await browser.close()
    ok = all(v["welcome_shown"] == 0 and v["tabs"] == ["Home", "Colleges", "Tribes", "Connections", "Create"] and v["/welcome lands on"] == "/home" for v in out.values())
    report["JRN-12"] = {"pass": ok, **out}
    print("JRN-12", "PASS" if ok else "FAIL", out)


WIDTHS = [320, 390, 768, 1024, 1440]
PROBE = """() => {
  const vw = document.documentElement.clientWidth, breaks = [];
  if (document.documentElement.scrollWidth > vw) breaks.push('horizontal overflow ' + document.documentElement.scrollWidth + '>' + vw);
  for (const el of document.querySelectorAll('a, button, input, [data-testid$=-title], [data-testid=create-sheet] span, nav span')) {
    if (el.classList.contains('sr-only')) continue; const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const name = el.dataset.testid || el.textContent.trim().slice(0, 24) || el.tagName;
    if (r.left < -0.5 || r.right > vw + 0.5) breaks.push('outside viewport: ' + name);
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible') breaks.push('clipped text: ' + name);
    if (el.matches('a, button, input') && (r.width < 44 || r.height < 44)) breaks.push('target < 44: ' + name + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
  }
  return breaks; }"""


async def q7(p):
    rows = []
    for name in ["chromium", "firefox", "webkit"]:
        browser = await getattr(p, name).launch()
        for w in WIDTHS:
            ctx, page = await ctx_page(browser, w)
            for r in ["/home", "/tribes#sheet", "/profile", "/does-not-exist"]:
                await page.goto(PROD + r.split("#")[0])
                await page.wait_for_selector(f'{T("screen-" + r[1:].split("#")[0])}, {T("not-available-screen")}')
                if r.endswith("#sheet"):
                    await page.click(T("tab-create"))
                    await page.wait_for_selector(T("create-sheet-close-button"))
                    await page.wait_for_timeout(450)
                rows.append({"browser": name, "width": w, "route": r, "breaks": await page.evaluate(PROBE)})
                if w in (320, 1440) and r == "/tribes#sheet":
                    await page.screenshot(path=str(HERE / f"screens/q7-{name}-{w}-sheet.png"))
            for r, sel in [("/welcome", "welcome-screen"), ("/sign-in/email", "email-screen")]:
                await page.goto(PREVIEW + r)
                await page.wait_for_selector(T(sel))
                rows.append({"browser": name, "width": w, "route": "preview " + r, "breaks": await page.evaluate(PROBE)})
            await ctx.close()
        await browser.close()
    breaks = [r for r in rows if r["breaks"]]
    report["Q-7"] = {"checked": len(rows), "with_breaks": len(breaks), "details": breaks}
    print(f"Q-7: {len(rows)} screen checks, {len(breaks)} with breaks")
    for b in breaks[:20]:
        print("  ", b)


async def main():
    which = sys.argv[1:] or ["jrn12", "q1", "q3", "q7"]
    server = subprocess.Popen([sys.executable, str(HERE / "tools/serve_build.py"), "/tmp/tribe-build-prod", "5055"])
    time.sleep(1.5)
    try:
        async with async_playwright() as p:
            if "jrn12" in which:
                await jrn12(p)
            if "q1" in which:
                await q1_q2(p)
            if "q3" in which:
                await q3(p)
            if "q7" in which:
                await q7(p)
    finally:
        server.terminate()
    prev = json.loads((OUT / "checks.json").read_text()) if (OUT / "checks.json").exists() else {}
    (OUT / "checks.json").write_text(scrub(json.dumps({**prev, **report}, indent=2, ensure_ascii=False)))


asyncio.run(main())
