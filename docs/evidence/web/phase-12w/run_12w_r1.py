"""Phase-12w R1 proof (T12-R2 mirror): the deprecation notice is an inline banner that never covers navigation.
At 390 and 1440 px in Chromium, signed in with one devhelp product ticket (e1_tests/t10c.ticket, 0 sink codes),
with the Deprecation header stubbed on GET /me and GET /devices (bodies from the real /me; canned device list).
Checks, while the banner shows:
- Back, the title, every tab (bottom bar at 390, side rail at 1440) and the header controls are the topmost element at
  their centre and pass Playwright's click checks;
- real clicks on a tab, the avatar, the Devices row and Back navigate;
- axe has 0 serious or critical issues.
Then: Dismiss by Tab + Enter; no banner on later deprecated answers in the same session; Web Storage unchanged; shown
again after a reload. The synthetic (tscheck) account is deleted at the end. Run from this folder:
    PLAYWRIGHT_BROWSERS_PATH=/pw-browsers /usr/local/bin/python3.11 run_12w_r1.py"""
import asyncio
import json
import re
import subprocess
import sys
import time
import uuid
from pathlib import Path

from playwright.async_api import async_playwright

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE.parent / "phase-8w" / "tools"))
from hosts import preview, scrub  # noqa: E402

BASE = preview()
API = BASE + "/api/v1/auth"
TEST_DOMAIN = "resend.dev"
H = {"x-tribe-app-version": "1.0.0", "x-tribe-transport": "cookie", "origin": BASE}
T = lambda tid: f'[data-testid="{tid}"]'  # noqa: E731
DEPRECATED = {"deprecation": "@1767225600", "sunset": "Wed, 01 Jul 2026 00:00:00 GMT", "cache-control": "no-store"}
AXE = Path("/app/frontend/node_modules/axe-core/axe.min.js").read_text()
TABS = ["tab-home", "tab-colleges", "tab-tribes", "tab-connections", "tab-create"]
results = {}
FREE = """(sel) => { const el = document.querySelector(sel); if (!el) return 'absent';
  const r = el.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  const b = document.querySelector('[data-testid=deprecation-notice]')?.getBoundingClientRect();
  const overlap = b ? !(r.right <= b.left || r.left >= b.right || r.bottom <= b.top || r.top >= b.bottom) : false;
  return (el === top || el.contains(top)) && !overlap ? 'free' : (overlap ? 'overlaps banner' : 'covered'); }"""


def mask(s):
    return re.sub(r"\b(ses|acc|idn)_[0-9A-Za-z]+", r"\1_<id>", scrub(s))


def record(name, ok, detail):
    results[name] = {"pass": bool(ok), "detail": mask(detail)}
    print(("PASS " if ok else "FAIL ") + name + " - " + results[name]["detail"])


def backend(code):
    out = subprocess.run(["/root/.venv/bin/python", "-c", "import sys; sys.path[:0] = ['/app/backend', '/app/backend/e1_tests']\n" + code],
                         cwd="/app/backend", capture_output=True, text=True, timeout=60)
    if out.returncode:
        raise RuntimeError(out.stderr.strip()[-300:])
    return out.stdout.strip()


async def axe(page):
    await page.add_script_tag(content=AXE)
    return await page.evaluate("async () => (await axe.run(document)).violations.filter(v => ['serious','critical'].includes(v.impact)).map(v => v.id)")


async def free(page, testids):
    out = {}
    for tid in testids:
        state = await page.evaluate(FREE, T(tid) if not tid.startswith("css:") else tid[4:])
        if state == "free":
            await page.locator(T(tid) if not tid.startswith("css:") else tid[4:]).first.click(trial=True, timeout=3000)
        out[tid] = state
    return out


async def check_width(browser, state, me, width):
    ctx = await browser.new_context(viewport={"width": width, "height": 844 if width < 1024 else 900}, storage_state=state)
    me_body = json.dumps(me)
    devices = json.dumps({"devices": [{"id": me["session_id"], "label": None, "device": "web", "created": "today", "last_active": "now", "current": True}], "next_cursor": None})
    answers = {"me": 0, "devices": 0}

    def stub(kind, body):
        async def h(route):
            answers[kind] += 1
            await route.fulfill(status=200, headers=DEPRECATED, content_type="application/json", body=body)
        return h
    await ctx.route(re.compile(r".*/api/v1/auth/me$"), stub("me", me_body))
    await ctx.route(re.compile(r".*/api/v1/auth/devices(\?.*)?$"), stub("devices", devices))
    page = await ctx.new_page()
    console = []
    page.on("console", lambda m: m.type == "error" and console.append(m.text[:140]))
    await page.goto(BASE + "/home")
    await page.wait_for_selector(T("deprecation-notice"))
    nav = "side-rail" if width >= 1024 else "bottom-tab-bar"
    title = "home-title" if width >= 1024 else "home-wordmark"
    keys0 = await page.evaluate("[Object.keys(localStorage), Object.keys(sessionStorage)]")
    banner_box = await page.locator(T("deprecation-notice")).bounding_box()  # before any check scrolls the page
    await page.screenshot(path=str(HERE / f"screens/r1-banner-{width}-home.png"))
    in_view = await page.evaluate("(ids) => ids.every(id => { const r = document.querySelector(`[data-testid=${id}]`).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })", TABS)
    home = await free(page, [nav, *TABS, "home-title-bar", title, "home-search-button", "home-inbox-button", "home-avatar-button"])
    ax_home = await axe(page)
    await page.click(T("tab-colleges"))
    await page.wait_for_selector(T("colleges-empty-state"))
    await page.click(T("colleges-avatar-button"))
    await page.wait_for_selector(T("profile-devices-row"))
    prof = await free(page, ["profile-back-button", "profile-title", "profile-devices-row"])
    await page.click(T("profile-devices-row"))
    await page.wait_for_selector(T("device-this-device"))
    await page.evaluate("window.scrollTo(0, 0)")
    await page.screenshot(path=str(HERE / f"screens/r1-banner-{width}-devices.png"))
    dev = await free(page, ["screen-devices-back-button", "css:[data-testid=screen-devices] header h1"])
    ax_dev = await axe(page)
    await page.click(T("screen-devices-back-button"))
    await page.wait_for_selector(T("profile-devices-row"))
    await page.click(T("profile-back-button"))
    await page.wait_for_selector(T("colleges-empty-state"))
    nav_ok = page.url.endswith("/colleges") and await page.locator(T("deprecation-notice")).count() == 1
    every = {**home, **prof, **dev}
    record(f"banner never covers navigation ({width})",
           all(v == "free" for v in every.values()) and banner_box["y"] == 0 and in_view and nav_ok and not ax_home and not ax_dev,
           f"banner at y={banner_box['y']} h={banner_box['height']} w={banner_box['width']}; every tab fully on screen without scrolling={in_view}; topmost + click-checkable while it shows: {every}; "
           f"Colleges tab -> avatar -> Devices row -> Back -> Back lands on /colleges with the banner still shown={nav_ok}; "
           f"axe serious/critical home={ax_home} devices={ax_dev}")
    await page.evaluate("document.activeElement && document.activeElement.blur()")
    tabs = 0
    while tabs < 25 and await page.evaluate("document.activeElement.dataset.testid") != "deprecation-notice-dismiss-button":
        await page.keyboard.press("Tab")
        tabs += 1
    ring = await page.evaluate("(s => s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2)(getComputedStyle(document.activeElement))")
    await page.keyboard.press("Enter")
    await page.wait_for_selector(T("deprecation-notice"), state="detached")
    gone_nav = await free(page, ["colleges-avatar-button"])
    await page.click(T("colleges-avatar-button"))
    await page.click(T("profile-devices-row"))  # another deprecated answer in this session
    await page.wait_for_selector(T("device-this-device"))
    await page.wait_for_timeout(600)
    again = await page.locator(T("deprecation-notice")).count()
    keys1 = await page.evaluate("[Object.keys(localStorage), Object.keys(sessionStorage)]")
    await page.reload()
    await page.wait_for_selector(T("deprecation-notice"))
    record(f"dismiss once per session, memory only ({width})", tabs < 25 and ring and again == 0 and keys0 == keys1,
           f"Dismiss reached by Tab ({tabs} presses) with a ring={ring}; after dismiss the header is free={gone_nav}; "
           f"deprecated answers so far me={answers['me']} devices={answers['devices']}, banner shown again in the session={again}; "
           f"Web Storage unchanged={keys0 == keys1} ({keys1}); shown again after a reload=True; console={sorted(set(console))}")
    await ctx.close()


async def main():
    addr = f"delivered+w12r1-tscheck-{uuid.uuid4().hex[:8]}@{TEST_DOMAIN}"  # devhelp.delete_account removes only tscheck accounts
    (HERE / "screens").mkdir(exist_ok=True)
    account = None
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch()
            ctx = await browser.new_context()
            r = await ctx.request.post(API + "/session", data={"ticket": backend(f"import t10c\nprint(t10c.ticket({addr!r}))"),
                                                               "age_confirmed": True, "device": "web"}, headers=H)
            record("sign-in by product ticket", r.status == 200, f"POST /session -> {r.status}; sink codes used: 0")
            me = await (await ctx.request.get(API + "/me", headers=H)).json()
            account = me["account"]["id"]
            state = await ctx.storage_state()
            for width in (390, 1440):
                await check_width(browser, state, me, width)
            await browser.close()
    finally:
        if account:
            gone = backend(f"import devhelp\nprint(devhelp.delete_account({account!r}))")
            record("cleanup", gone == "1", f"synthetic account deleted by devhelp.delete_account -> {gone}")
    (HERE / "results").mkdir(exist_ok=True)
    (HERE / "results" / "r1-banner.json").write_text(mask(json.dumps({"at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "results": results},
                                                                       indent=2, ensure_ascii=False)))
    print("all pass:", all(r["pass"] for r in results.values()))


asyncio.run(main())
