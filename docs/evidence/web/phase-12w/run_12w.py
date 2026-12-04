"""Phase-12w proof (Tribe 12 P4 client behaviour on the web: REQ-14/15/16, REQ-1) on the main preview at 390 px, in
Chromium, with stubbed responses (bodies and headers as the server's builds.py / fence.py send them). Sign-in uses one
devhelp product ticket (e1_tests/t10c.ticket) redeemed by POST /session in the browser: 0 sink codes. The synthetic
account is deleted at the end. Run from this folder:
    PLAYWRIGHT_BROWSERS_PATH=/pw-browsers /usr/local/bin/python3.11 run_12w.py
results/checks.json is written through hosts.scrub(); session and account IDs are masked."""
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
TEST_DOMAIN = "resend.dev"  # reserved test domain
H = {"x-tribe-app-version": "1.0.0", "x-tribe-transport": "cookie", "origin": BASE}
T = lambda tid: f'[data-testid="{tid}"]'  # noqa: E731
DEV = re.compile(r".*/api/v1/auth/devices/ses_[^/?]+$")
LIST = re.compile(r".*/api/v1/auth/devices(\?.*)?$")
PROBLEM = "application/problem+json"
UPGRADE = json.dumps({"type": "about:blank", "title": "Update Tribe to keep going.", "status": 426, "code": "upgrade_required"})
FENCED = json.dumps({"type": "about:blank", "title": "This part of Tribe is paused. Try again in a moment.", "status": 503, "code": "endpoint_fenced"})
DEPRECATED = {"deprecation": "@1767225600", "sunset": "Wed, 01 Jul 2026 00:00:00 GMT", "cache-control": "no-store"}
AXE = Path("/app/frontend/node_modules/axe-core/axe.min.js").read_text()
results = {}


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


def node_json(expr):
    js = (f"Promise.all([import('/app/frontend/src/generated/strings.js'), import('/app/frontend/src/i18n/web-strings.js')])"
          f".then(([s, w]) => console.log(JSON.stringify({expr})))")
    return json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True).stdout)


S = node_json("{title: s.strings['update.title'], notice: s.strings['update.notice'], dismiss: s.strings['update.dismiss'], "
              "out: s.strings['auth.signOut'], moment: s.strings['common.tryAgainMoment'], body: w.webStrings['update.web.body'], "
              "reload: w.webStrings['update.web.reload']}")


async def axe(page):
    await page.add_script_tag(content=AXE)
    return await page.evaluate("async () => (await axe.run(document)).violations.filter(v => ['serious','critical'].includes(v.impact)).map(v => v.id)")


async def open_page(ctx, path, ready):
    page = await ctx.new_page()
    page.console_log = []
    page.on("console", lambda m: m.type == "error" and page.console_log.append(m.text[:140]))
    await page.goto(BASE + path)
    await page.wait_for_selector(T(ready))
    return page


async def rename_with(page, cur, fulfill):
    """Rename this device with the PATCH answered by `fulfill`; returns the tries seen."""
    tries = []

    async def stub(route):
        if route.request.method != "PATCH":
            return await route.continue_()
        tries.append(time.monotonic())
        await fulfill(route)
    await page.route(DEV, stub)
    await page.click(T(f"device-rename-{cur}"))
    await page.fill(T(f"device-rename-input-{cur}"), "Stubbed")
    await page.click(T(f"device-rename-save-{cur}"))
    return tries


async def check_platform(ctx, cur):
    seen = []
    page = await ctx.new_page()
    page.on("request", lambda r: "/api/v1/" in r.url and seen.append((r.url.split("/api/v1")[1].split("?")[0], r.headers.get("x-tribe-platform"),
                                                                       bool(r.headers.get("x-tribe-app-version")))))
    await page.goto(BASE + "/profile")
    await page.wait_for_selector(T("profile-devices-row"))
    await page.click(T("profile-devices-row"))
    await page.wait_for_selector(T("device-this-device"))
    await page.wait_for_timeout(800)
    paths = sorted({re.sub(r"ses_[0-9A-Za-z]+", "ses_<id>", p) for p, _, _ in seen})
    ok = seen and all(pf == "web" and v for _, pf, v in seen) and any(p == "/flags" for p, _, _ in seen)
    record("REQ-1 x-tribe-platform: web", ok, f"{len(seen)} API requests ({paths}) all carry x-tribe-platform=web next to x-tribe-app-version: {ok}")
    await page.close()


async def check_fenced(ctx, cur):
    page = await open_page(ctx, "/devices", "device-this-device")

    async def fenced(route):
        await route.fulfill(status=503, headers={"retry-after": "1", "cache-control": "no-store"}, content_type=PROBLEM, body=FENCED)
    t0 = time.monotonic()
    tries = await rename_with(page, cur, fenced)
    await page.wait_for_selector(T("devices-error"), timeout=15000)
    msg = await page.inner_text(T("devices-error"))
    gaps = [round(b - a, 2) for a, b in zip(tries, tries[1:])]
    record("REQ-15 endpoint_fenced", len(tries) == 3 and all(1.0 <= g <= 1.7 for g in gaps) and msg == S["moment"]["en"],
           f"503 endpoint_fenced Retry-After 1: tries={len(tries)} gaps={gaps} s; message after {round(time.monotonic() - t0, 2)} s = '{msg}'")
    await page.close()


async def check_deprecation(ctx, cur):
    canned = json.dumps({"devices": [{"id": cur, "label": None, "device": "web", "created": "today", "last_active": "now", "current": True}], "next_cursor": None})
    deprecated_answers = []

    async def deprecated(route):
        deprecated_answers.append(1)
        await route.fulfill(status=200, headers=DEPRECATED, content_type="application/json", body=canned)
    await ctx.route(LIST, deprecated)
    page = await open_page(ctx, "/profile", "profile-devices-row")  # in-app push, so Back returns to Profile
    await page.click(T("profile-devices-row"))
    await page.wait_for_selector(T("device-this-device"))
    # REQ-16 note: the notice is fixed over the header (as Expo's absolute notice); Back is reachable once dismissed
    covered = await page.evaluate("""(() => { const b = document.querySelector('[data-testid=screen-devices-back-button]').getBoundingClientRect();
      const n = document.querySelector('[data-testid=deprecation-notice]'); if (!n) return null; const r = n.getBoundingClientRect();
      return !(r.right < b.left || r.left > b.right || r.bottom < b.top || r.top > b.bottom) })()""")
    keys0 = await page.evaluate("[Object.keys(localStorage), Object.keys(sessionStorage)]")
    await page.wait_for_selector(T("deprecation-notice"))
    text = await page.inner_text(T("deprecation-notice"))
    v = await axe(page)
    await page.screenshot(path=str(HERE / "screens/deprecation-notice-390-en.png"))
    await page.evaluate("document.activeElement && document.activeElement.blur()")
    tabs, ring = 0, False
    while tabs < 25 and await page.evaluate("document.activeElement.dataset.testid") != "deprecation-notice-dismiss-button":
        await page.keyboard.press("Tab")
        tabs += 1
    ring = await page.evaluate("(() => { const a = document.activeElement; const s = getComputedStyle(a); return a.dataset.testid === 'deprecation-notice-dismiss-button' && s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2 })()")
    await page.keyboard.press("Enter")
    await page.wait_for_selector(T("deprecation-notice"), state="detached")
    await page.click(T("screen-devices-back-button"))
    await page.wait_for_selector(T("profile-devices-row"))
    await page.click(T("profile-devices-row"))  # another deprecated answer in the same session
    await page.wait_for_selector(T("device-this-device"))
    await page.wait_for_timeout(600)
    again = await page.locator(T("deprecation-notice")).count()
    keys1 = await page.evaluate("[Object.keys(localStorage), Object.keys(sessionStorage)]")
    await page.reload()  # a new session of the page: memory only, so it shows again
    await page.wait_for_selector(T("deprecation-notice"))
    after_reload = await page.locator(T("deprecation-notice")).count()
    record("REQ-16 deprecation notice", text.startswith(S["notice"]["en"]) and not v and ring and again == 0 and keys0 == keys1 and after_reload == 1,
           f"notice='{text.splitlines()[0]}' (+ '{S['dismiss']['en']}'); axe serious/critical={v}; dismiss reached by Tab ({tabs} presses) with a ring={ring}; "
           f"after dismiss, {len(deprecated_answers)} deprecated answers in total and the notice shown again={again}; "
           f"Web Storage keys unchanged={keys0 == keys1} ({keys1}); after a reload it shows again={after_reload == 1}; "
           f"notice overlaps the header's Back before dismiss={covered} (parity with Expo's absolute notice)")
    await ctx.unroute(LIST)
    await page.close()


async def check_upgrade(ctx, cur, lang):
    page = await open_page(ctx, "/devices", "device-this-device")

    async def blocked(route):
        await route.fulfill(status=426, headers={"cache-control": "no-store"}, content_type=PROBLEM, body=UPGRADE)
    tries = await rename_with(page, cur, blocked)
    await page.wait_for_selector(T("upgrade-required-screen"), timeout=10000)
    title, body = await page.inner_text(T("upgrade-required-title")), await page.inner_text(T("upgrade-required-body"))
    app_gone = await page.locator(f'{T("screen-devices")}, {T("bottom-tab-bar")}, {T("side-rail")}').count() == 0
    buttons = [await page.inner_text(T(b)) for b in ("upgrade-required-reload-button", "upgrade-required-sign-out-button")]
    v = await axe(page)
    await page.screenshot(path=str(HERE / f"screens/upgrade-required-390-{lang}.png"))
    ok = len(tries) == 1 and title == S["title"][lang] and body == S["body"][lang] and app_gone and buttons == [S["reload"][lang], S["out"][lang]] and not v
    detail = (f"426 upgrade_required on rename (tries={len(tries)}, not retried) -> screen title='{title}' body='{body}' buttons={buttons}; "
              f"app replaced={app_gone}; axe serious/critical={v}")
    if lang == "en":
        await page.evaluate("document.activeElement && document.activeElement.blur()")
        stops = []
        for _ in range(3):
            await page.keyboard.press("Tab")
            stops.append(await page.evaluate("[document.activeElement.dataset.testid, (s => s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2)(getComputedStyle(document.activeElement))]"))
        reach = [s for s in stops if s[0] in ("upgrade-required-reload-button", "upgrade-required-sign-out-button")]
        async with page.expect_response(lambda r: r.url.endswith("/api/v1/auth/signout")) as so:
            await page.keyboard.press("Enter") if stops[-1][0] == "upgrade-required-sign-out-button" else await page.click(T("upgrade-required-sign-out-button"))
        signout = (await so.value).status
        await page.wait_for_selector(T("upgrade-required-sign-out-button"), state="detached")
        still = await page.locator(T("upgrade-required-screen")).count()
        me = (await ctx.request.get(API + "/me", headers=H)).status
        reqs = []
        page.on("request", lambda r: r.resource_type == "fetch" and r.url.split("#")[0] == page.url.split("#")[0] and reqs.append(r))
        async with page.expect_navigation():
            await page.click(T("upgrade-required-reload-button"))
        fetches = [{k: h.get(k) for k in ("cache-control", "pragma")} for h in [await r.all_headers() for r in reqs]]
        await page.wait_for_selector(T("welcome-screen"), timeout=20000)
        gone = await page.locator(T("upgrade-required-screen")).count() == 0
        ok = ok and len(reach) == 2 and all(r[1] for r in reach) and signout in (200, 204) and still == 1 and me == 401 and fetches and gone
        detail += (f"; keyboard reaches {[r[0] for r in reach]} with rings={[r[1] for r in reach]}; Sign out -> /signout {signout}, "
                   f"/me then {me}, screen stays={still == 1}; Reload -> {len(fetches)} fetch of the page itself (code: cache mode reload; cache headers Playwright sees: {fetches[:1]}) then a navigation; "
                   f"after it the upgrade screen is gone (memory) and Welcome shows={gone}; console={sorted(set(page.console_log))}")
    record(f"REQ-14 upgrade screen ({lang})", ok, detail)
    await page.close()


async def main():
    addr = f"delivered+w12-tscheck-{uuid.uuid4().hex[:8]}@{TEST_DOMAIN}"  # devhelp.delete_account removes only tscheck accounts
    (HERE / "screens").mkdir(exist_ok=True)
    account = None
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch()
            tk = backend(f"import t10c\nprint(t10c.ticket({addr!r}))")
            ctx = await browser.new_context(viewport={"width": 390, "height": 844})
            r = await ctx.request.post(API + "/session", data={"ticket": tk, "age_confirmed": True, "device": "web"}, headers=H)
            record("sign-in by product ticket", r.status == 200, f"POST /session -> {r.status}; sink codes used: 0")
            me = await (await ctx.request.get(API + "/me", headers=H)).json()
            cur, account = me["session_id"], me["account"]["id"]
            await check_platform(ctx, cur)
            await check_fenced(ctx, cur)
            await check_deprecation(ctx, cur)
            hi = await browser.new_context(viewport={"width": 390, "height": 844}, locale="hi-IN", storage_state=await ctx.storage_state())
            await check_upgrade(hi, cur, "hi")
            await hi.close()
            await check_upgrade(ctx, cur, "en")
            await ctx.close()
            await browser.close()
    finally:
        if account:
            gone = backend(f"import devhelp\nprint(devhelp.delete_account({account!r}))")
            record("cleanup", gone == "1", f"synthetic account deleted by devhelp.delete_account -> {gone}")
    (HERE / "results").mkdir(exist_ok=True)
    (HERE / "results" / "checks.json").write_text(mask(json.dumps({"at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "results": results},
                                                                    indent=2, ensure_ascii=False)))
    print("all pass:", all(r["pass"] for r in results.values()))


asyncio.run(main())
