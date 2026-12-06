"""Phase-8w web journeys JRN-1..11, 13 and Q-6 on the main preview URL (identity flags on), in Chromium.
Run: PLAYWRIGHT_BROWSERS_PATH=/pw-browsers python3 run_journeys.py   (from this folder)
Writes results/journeys.json and screens/*.png. Sign-in codes stay in memory; they are never printed or saved."""
import asyncio
import json
import re
import subprocess
import sys
import time
from pathlib import Path
from urllib.parse import quote

from playwright.async_api import async_playwright

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE / "tools"))
from identity import sink_code  # noqa: E402
from hosts import TOOLS_FIXTURE, auth_provider, preview, scrub  # noqa: E402

BASE = preview()
RUN = time.strftime("%H%M%S")
SHOTS = HERE / "screens"
SHOTS.mkdir(exist_ok=True)
(HERE / "results").mkdir(exist_ok=True)
results, console, http_errors, PATHS = [], [], [], []
# A signed-out GET /api/v1/auth/me answers 401 by contract; browsers log that response (Expo web logs the same).
NOISE = re.compile(r"Failed to load resource|posthog|ap\.emergent\.sh|emergent-main|assets\.emergent|/ws\b|WebSocket|webpack-dev-server", re.I)
T = lambda tid: f'[data-testid="{tid}"]'  # noqa: E731


def record(jrn, ok, detail):
    detail = scrub(detail)
    results.append({"jrn": jrn, "pass": bool(ok), "detail": detail})
    print(("PASS " if ok else "FAIL ") + jrn + " - " + detail)


def helper(cmd, addr):
    return subprocess.run(["/root/.venv/bin/python", str(HERE / "tools/identity.py"), cmd, addr], capture_output=True, text=True).stdout.strip()


async def shot(page, name):
    await page.screenshot(path=str(SHOTS / f"web-{name}.png"))


async def new_page(browser, width, scheme="light", reduced="no-preference", locale="en-US"):
    ctx = await browser.new_context(viewport={"width": width, "height": 844 if width < 1024 else 900}, color_scheme=scheme,
                                    reduced_motion=reduced, locale=locale)
    page = await ctx.new_page()
    page.on("console", lambda m: m.type in ("error", "warning") and not NOISE.search(m.text) and console.append(f"{m.type}: {m.text[:300]}"))
    page.on("pageerror", lambda e: console.append(f"pageerror: {e}"))
    page.on("response", lambda r: r.status >= 400 and "/api/" in r.url and http_errors.append(f"{r.request.method} {r.url.split('.com')[-1]} {r.status}"))
    return ctx, page


async def to_code_screen(page, addr):
    await page.goto(BASE + "/")
    await page.wait_for_selector(T("welcome-email-button"))
    await page.click(T("welcome-email-button"))
    await page.fill(T("email-input"), addr)
    await page.click(T("email-continue-button"))
    await page.wait_for_selector(f'{T("code-screen")}, {T("email-error")}')
    if await page.locator(T("code-screen")).count():
        PATHS.append("real send")
        return sink_code(addr)  # the real email went out; the sink issues the code we can read (in memory only)
    # Upstream email refused (Emergent email 429): the operator sink issues the code through the real request_code path.
    PATHS.append(f"sink fallback after '{await page.inner_text(T('email-error'))}'")
    codes = {}

    async def via_sink(route):
        codes["c"] = sink_code(addr)
        await route.fulfill(status=200, content_type="application/json", body='{"status":"sent","expires_in":600}')
    await page.context.route("**/api/v1/auth/email/request", via_sink)
    await page.click(T("email-continue-button"))
    await page.wait_for_selector(T("code-screen"))
    return codes["c"]


async def sign_in(page, addr):
    code = await to_code_screen(page, addr)
    await page.fill(T("code-input"), code)  # six digits auto-submit
    await page.wait_for_selector(T("age-screen"))
    await page.click(T("age-confirm-button"))
    await page.wait_for_url(BASE + "/home")
    await page.wait_for_selector(T("bottom-tab-bar") + "," + T("side-rail"))


async def storage_snapshot(page):
    return await page.evaluate("""() => ({ local: Object.keys(localStorage), localValues: Object.values(localStorage).join('|'),
      session: Object.keys(sessionStorage), cookie: document.cookie })""")


async def jrn_signed_in(browser):
    ctx, page = await new_page(browser, 390)
    addr = f"delivered+w8a{RUN}@resend.dev"
    # JRN-7
    await page.goto(BASE + "/home")
    await page.wait_for_selector(T("welcome-screen"))
    g, e = await page.inner_text(T("welcome-google-button")), await page.inner_text(T("welcome-email-button"))
    await shot(page, "390-welcome")
    record("JRN-7", page.url == BASE + "/welcome" and g == "Continue with Google" and e == "Continue with email", f"url={page.url} google='{g}' email='{e}'")
    # JRN-8
    await sign_in(page, addr)
    labels = await page.locator(T("bottom-tab-bar") + " > *").all_inner_texts()
    await page.click(T("home-avatar-button"))
    await page.wait_for_selector(T("profile-masked-email"))
    masked = await page.inner_text(T("profile-masked-email"))
    await shot(page, "390-profile-signed-in")
    st = await storage_snapshot(page)
    leaked = [k for k in st["local"] + st["session"] if re.search(r"token|csrf|session|code|auth", k, re.I)] or \
        ([] if not re.search(r"[A-Za-z0-9_-]{40,}", st["cookie"]) else ["document.cookie"])
    record("JRN-8", labels == ["Home", "Colleges", "Tribes", "Connections", "Create"] and "@" in masked and not leaked
           and st["local"] == ["tribe.flags.signed.v1"] and set(st["session"]) <= {"react-router-scroll-positions"} and st["cookie"] == "",
           f"tabs={labels} masked={masked} localStorage keys={st['local']} sessionStorage={st['session']} document.cookie='{st['cookie']}'")
    cookies = {c["name"]: c for c in await ctx.cookies()}
    record("Q-6 cookies", all(cookies.get(n, {}).get("httpOnly") for n in ("tribe_at", "tribe_rt")),
           "HTTP-only: " + ", ".join(f"{n} httpOnly={c['httpOnly']} secure={c['secure']} sameSite={c['sameSite']} path={c['path']}" for n, c in cookies.items() if n.startswith("tribe")))
    return ctx, page


async def jrn_shell(page, ctx):
    # JRN-1
    await page.goto(BASE + "/")
    await page.wait_for_selector(T("home-empty-state"))
    wm = await page.inner_text(T("home-wordmark"))
    l1, l2 = await page.inner_text(T("home-empty-state-line1")), await page.inner_text(T("home-empty-state-line2"))
    await shot(page, "390-home")
    record("JRN-1", page.url == BASE + "/home" and wm == "Tribe" and l1 == "Nothing from your campus yet", f"wordmark={wm} line1='{l1}' line2='{l2}'")
    # JRN-2
    seen = []
    for tab in ["colleges", "tribes", "connections"]:
        await page.click(T(f"tab-{tab}"))
        await page.wait_for_selector(T(f"{tab}-empty-state"))
        seen.append((tab, await page.inner_text(T(f"{tab}-title")), await page.inner_text(T(f"{tab}-empty-state-line1"))))
        await shot(page, f"390-{tab}")
    await page.go_back()
    back1 = page.url
    await page.go_back()
    back2 = page.url
    record("JRN-2", back1.endswith("/tribes") and back2.endswith("/colleges"), f"screens={seen} back->{back1} back->{back2}")
    # JRN-3: Tribes, scroll, Create, close outside / Esc
    await page.goto(BASE + "/tribes")
    await page.wait_for_selector(T("tribes-empty-state"))
    await page.evaluate("document.querySelector('main').style.minHeight='2400px'")  # give the empty screen room to scroll
    await page.mouse.wheel(0, 300)
    await page.wait_for_timeout(300)
    y0 = await page.evaluate("scrollY")
    await page.click(T("tab-create"))
    await page.wait_for_selector(T("create-sheet"))
    await page.wait_for_timeout(400)
    rows = await page.locator(T("create-sheet-list") + " li").all_inner_texts()
    await shot(page, "390-create-sheet")
    await page.mouse.click(195, 60)  # the scrim, above the sheet
    await page.wait_for_selector(T("create-sheet"), state="detached")
    y1, url1 = await page.evaluate("scrollY"), page.url
    await page.keyboard.press("Tab")  # keyboard path: focus the Create control, open with Enter, close with Esc
    await page.focus(T("tab-create"))
    await page.keyboard.press("Enter")
    await page.wait_for_selector(T("create-sheet"))
    await page.keyboard.press("Escape")
    await page.wait_for_selector(T("create-sheet"), state="detached")
    y2, focus = await page.evaluate("scrollY"), await page.evaluate("document.activeElement.dataset.testid")
    ring = await page.evaluate("getComputedStyle(document.activeElement).outlineStyle")
    record("JRN-3", y0 > 0 and y0 == y1 == y2 and url1.endswith("/tribes") and focus == "tab-create" and len(rows) == 5,
           f"scrollY before={y0} after outside-tap={y1} after Esc={y2}; focus after Esc={focus} (outline {ring}); rows={[r.split(chr(10))[0] for r in rows]}")
    return page


async def jrn_wide_and_keyboard(browser, ctx_cookies):
    ctx, page = await new_page(browser, 1440)
    await ctx.add_cookies(ctx_cookies)
    await page.goto(BASE + "/tribes")
    await page.wait_for_selector(T("side-rail"))
    over = await page.evaluate("document.documentElement.scrollWidth > innerWidth")
    rail = await page.locator(T("side-rail") + " a, " + T("side-rail") + " button").all_inner_texts()
    await shot(page, "1440-tribes")
    await page.click(T("tab-create"))
    await page.wait_for_selector(T("create-sheet"))
    await page.wait_for_timeout(400)
    await shot(page, "1440-create-sheet")
    await page.keyboard.press("Escape")
    record("JRN-4", not over and rail == ["Home", "Colleges", "Tribes", "Connections", "Create"], f"rail={rail} horizontal overflow={over}")
    # JRN-6: keyboard only, then a mouse click shows no ring
    await page.goto(BASE + "/home")
    await page.wait_for_selector(T("side-rail"))
    stops = []
    for _ in range(12):
        await page.keyboard.press("Tab")
        stops.append(await page.evaluate("""() => { const a = document.activeElement; const s = getComputedStyle(a);
          return [a.dataset.testid || a.tagName, s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2] }"""))
    await page.keyboard.press("Shift+Tab")
    back = await page.evaluate("document.activeElement.dataset.testid")
    await page.focus(T("tab-create"))
    await page.keyboard.press("Enter")
    await page.wait_for_selector(T("create-sheet"))
    in_sheet = await page.evaluate("document.activeElement.dataset.testid")
    await page.keyboard.press("Escape")
    await page.mouse.click(5, 880)  # reset modality with a pointer
    await page.click(T("tab-colleges"))
    mouse_ring = await page.evaluate("getComputedStyle(document.activeElement).outlineStyle")
    want = {"home-search-button", "home-inbox-button", "home-avatar-button", "tab-home", "tab-colleges", "tab-tribes", "tab-connections", "tab-create"}
    reached = {s[0] for s in stops}
    record("JRN-6", want <= reached and all(r for tid, r in stops if tid in want) and in_sheet == "create-sheet-close-button" and mouse_ring == "none",
           f"tab stops={stops}; shift+tab->{back}; focus in sheet={in_sheet}; outline after mouse click={mouse_ring}")
    await ctx.close()


async def jrn_themes(browser, cookies):
    ctx, page = await new_page(browser, 390, scheme="dark", reduced="reduce", locale="hi-IN")
    await ctx.add_cookies(cookies)
    await page.goto(BASE + "/home")
    await page.wait_for_selector(T("bottom-tab-bar"))
    bg = await page.evaluate("getComputedStyle(document.body).backgroundColor")
    labels = await page.locator(T("bottom-tab-bar") + " > *").all_inner_texts()
    await shot(page, "390-home-dark-hi")
    await page.click(T("tab-create"))
    await page.wait_for_selector(T("create-sheet"))
    anim = await page.evaluate("getComputedStyle(document.querySelector('[data-testid=create-sheet]')).animationName")
    await page.wait_for_timeout(400)
    await shot(page, "390-create-sheet-dark-hi-reduced")
    record("JRN-5", bg == "rgb(18, 18, 17)" and labels == ["होम", "कॉलेज", "ट्राइब्स", "कनेक्शन", "बनाएं"] and anim == "tr-fade-in",
           f"body bg={bg} (dark ground #121211); labels={labels}; sheet animation under reduced motion={anim}")
    await ctx.close()


async def jrn_codes(browser):
    ctx, page = await new_page(browser, 390)
    addr = f"delivered+w8b{RUN}@resend.dev"
    code = await to_code_screen(page, addr)
    wrong = f"{(int(code) + 1) % 1000000:06d}"
    await page.fill(T("code-input"), wrong)
    await page.wait_for_selector(T("code-error"))
    m1 = await page.inner_text(T("code-error"))
    await shot(page, "390-code-wrong")
    helper("expire", addr)
    await page.fill(T("code-input"), code)
    await page.wait_for_function("document.querySelector('[data-testid=code-error]')?.innerText.includes('expired')")
    m2 = await page.inner_text(T("code-error"))
    await shot(page, "390-code-expired")
    await ctx.close()
    ctx, page = await new_page(browser, 390)
    addr2 = f"delivered+w8c{RUN}@resend.dev"
    code = await to_code_screen(page, addr2)
    await page.fill(T("code-input"), code)
    await page.wait_for_selector(T("age-screen"))
    await page.click(T("age-decline-button"))
    await page.wait_for_selector(T("age-declined-screen"))
    msg, btn = await page.inner_text(T("age-declined-message")), await page.inner_text(T("age-declined-back-button"))
    await shot(page, "390-age-declined")
    acct = helper("account", addr2)
    await page.click(T("age-declined-back-button"))
    await page.wait_for_selector(T("welcome-screen"))
    record("JRN-9", m1 == "That code isn't right. Check it and try again" and m2 == "That code has expired. Send a new code"
           and btn == "Back to start" and acct == "none",
           f"wrong='{m1}' expired='{m2}' declined='{msg}' button='{btn}' account for declined address={acct}")
    await ctx.close()


async def jrn_signout(page, ctx):
    old = [c for c in await ctx.cookies() if c["name"] == "tribe_at"][0]["value"]
    await page.goto(BASE + "/profile")
    await page.click(T("profile-sign-out-button"))
    await page.wait_for_selector(T("welcome-screen"))
    u1 = page.url
    await page.reload()
    await page.wait_for_selector(T("welcome-screen"))
    req = await ctx.request.get(BASE + "/api/v1/auth/me", headers={"x-tribe-transport": "cookie", "x-tribe-app-version": "1.0.0", "cookie": f"tribe_at={old}"})
    record("JRN-10", u1.endswith("/welcome") and page.url.endswith("/welcome") and req.status == 401,
           f"after sign out={u1}; after reload={page.url}; old session on /api/v1/auth/me -> {req.status}")


async def jrn_google(browser):
    ctx, page = await new_page(browser, 390)
    await page.goto(BASE + "/welcome")
    await page.click(T("welcome-google-button"))
    auth = auth_provider() + "/"
    await page.wait_for_url(re.compile("^" + re.escape(auth)), timeout=15000)
    record("JRN-11", page.url.startswith(auth) and "redirect=" + quote(BASE + "/auth-callback", safe="") in page.url,
           f"navigated to {scrub(page.url)[:140]} (full Google sign-in needs a human)")
    await ctx.close()


async def req14_tools(browser):
    """Tools row with aitools.link on (a fixture re-signed by the backend's preview key) and a configured https URL."""
    fixture = subprocess.run(["/root/.venv/bin/python", str(HERE / "tools/sign_flags.py"), "aitools.link=true", "identity.email_otp=false", "identity.google=false"], capture_output=True, text=True).stdout
    dest = TOOLS_FIXTURE + "/start"
    ctx, page = await new_page(browser, 390)
    await ctx.route("**/api/v1/flags", lambda r: r.fulfill(status=200, content_type="application/json", body=fixture))
    await ctx.route("**/api/v1/integrations/aitools-link", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps({"url": dest})))
    await ctx.route(TOOLS_FIXTURE + "/**", lambda r: r.fulfill(status=200, content_type="text/html", body="<title>AItools</title>ok"))
    await page.goto(BASE + "/profile")
    await page.wait_for_selector(T("profile-tools-row"))
    a = page.locator(T("profile-tools-row"))
    href, target, rel = await a.get_attribute("href"), await a.get_attribute("target"), await a.get_attribute("rel")
    sub = await page.inner_text(T("profile-tools-subtitle"))
    await shot(page, "390-profile-tools-row")
    async with ctx.expect_page() as info:
        await a.click()
    tab = await info.value
    await tab.wait_for_load_state()
    opened, ref, opener = tab.url, await tab.evaluate("document.referrer"), await tab.evaluate("window.opener === null")
    record("REQ-14", href == dest and opened == dest and target == "_blank" and "noopener" in rel and "noreferrer" in rel and ref == "" and opener,
           f"href={href} opened={opened} target={target} rel={rel} referrer='{ref}' opener null={opener} subtitle='{sub}'")
    await ctx.route("**/api/v1/integrations/aitools-link", lambda r: r.fulfill(status=503, body="{}"))
    await page.reload()
    await page.wait_for_selector(T("profile-tools-unavailable"))
    record("REQ-14 unavailable", True, f"endpoint 503 -> '{await page.inner_text(T('profile-tools-unavailable'))}'")
    await ctx.close()


async def jrn_404(page):
    await page.goto(BASE + "/does-not-exist")
    await page.wait_for_selector(T("not-available-screen"))
    title = await page.inner_text(T("not-available-title"))
    await shot(page, "390-not-found")
    await page.click(T("not-available-home-button"))
    await page.wait_for_selector(T("home-empty-state"))
    record("JRN-13", title == "This page isn't available" and page.url.endswith("/home"), f"title='{title}', Back to Home -> {page.url}")


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        ctx, page = await jrn_signed_in(browser)
        await jrn_shell(page, ctx)
        cookies = await ctx.cookies()
        await jrn_wide_and_keyboard(browser, cookies)
        await jrn_themes(browser, cookies)
        await jrn_404(page)
        for r in ["search", "inbox"]:
            await page.goto(BASE + f"/{r}")
            await page.wait_for_selector(T(f"{r}-empty-state"))
            await shot(page, f"390-{r}")
        await jrn_signout(page, ctx)
        await jrn_codes(browser)
        await jrn_google(browser)
        await req14_tools(browser)
        await browser.close()
    print("api responses >= 400:", sorted(set(http_errors)))
    record("code path", True, "; ".join(PATHS))
    record("console", not console, f"console errors/warnings (platform noise filtered): {console[:8]}")
    (HERE / "results/journeys.json").write_text(scrub(json.dumps({"run": RUN, "results": results, "api_errors": sorted(set(http_errors))}, indent=2, ensure_ascii=False)))


asyncio.run(main())
