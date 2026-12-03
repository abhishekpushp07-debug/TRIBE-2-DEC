"""Q-5 parity: every route at 390 px, light and dark, on the web app and on the Expo web app, side by side.
Compares the visible copy in order and the icon geometry in order; writes screens/parity-*.jpg and results/parity.json.
Both apps are signed in through the operator sink (the browser's /email/request is answered with the same shape)."""
import asyncio
import base64
import json
import re
import sys
import time
from pathlib import Path

from playwright.async_api import async_playwright

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE / "tools"))
from identity import sink_code  # noqa: E402

APPS = {"web": "https://tribe-campus--4ho1yjy0.preview.emergentagent.com", "expo": "https://tribe-campus--4ho1yjy0.expo.preview.emergentagent.com"}
T = lambda tid: f'[data-testid="{tid}"]'  # noqa: E731
OUT = HERE / "screens"
SIGNED_OUT = [("welcome", "/welcome", "welcome-screen"), ("sign-in-email", "/sign-in/email", "email-screen"),
              ("sign-in-age", "/sign-in/age", "age-screen"), ("sign-in-age-declined", "/sign-in/age?declined=1", "age-declined-screen")]
SIGNED_IN = [("home", "/home", "home-empty-state"), ("colleges", "/colleges", "colleges-empty-state"), ("tribes", "/tribes", "tribes-empty-state"),
             ("connections", "/connections", "connections-empty-state"), ("create-sheet", "/tribes", "create-sheet"),
             ("search", "/search", "search-empty-state"), ("inbox", "/inbox", "inbox-empty-state"),
             ("profile", "/profile", "profile-masked-email"), ("not-found", "/does-not-exist", "not-available-screen")]
SNAP = """(tab) => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.opacity !== '0'; };
  // Visible copy only: the active screen (Expo keeps inactive tabs mounted) and the bar; sr-only text is a label, like Expo's accessibilityLabel.
  const pick = (sel) => [...document.querySelectorAll(sel)].find(vis);
  const roots = document.querySelector('[role=dialog]') ? [document.querySelector('[role=dialog]')]
    : tab ? [pick(`[data-testid=screen-${tab}]`), pick('[data-testid=bottom-tab-bar]')].filter(Boolean) : [document.body];
  const sr = [...document.querySelectorAll('.sr-only')]; sr.forEach(e => e.style.display = 'none');
  const text = roots.flatMap(r => r.innerText.split('\\n')).map(s => s.trim()).filter(Boolean);
  sr.forEach(e => e.style.display = '');
  const icons = roots.flatMap(r => [...r.querySelectorAll('svg')]).filter(vis).map(svg => [...svg.querySelectorAll('path,circle,rect,line,polyline,polygon,ellipse')]
     .map(e => e.tagName.toLowerCase() + ':' + ['d','cx','cy','r','x','y','width','height','rx','x1','y1','x2','y2','points'].map(a => e.getAttribute(a)).filter(v => v !== null).join(',')).join('|'));
  return { text, icons }; }"""


async def sign_in(ctx, page, base, label):
    addr = f"delivered+w8p{label}{time.strftime('%H%M%S')}@resend.dev"
    codes = {}

    async def via_sink(route):
        codes["c"] = sink_code(addr)
        await route.fulfill(status=200, content_type="application/json", body='{"status":"sent","expires_in":600}')
    await ctx.route("**/api/v1/auth/email/request", via_sink)
    await page.goto(base + "/sign-in/email", timeout=90000)
    await page.wait_for_selector(T("email-input"), timeout=90000)
    await page.fill(T("email-input"), addr)
    await page.click(T("email-continue-button"))
    await page.wait_for_selector(T("code-input"))
    await page.fill(T("code-input"), codes["c"])
    await page.wait_for_selector(T("age-confirm-button"))
    await page.click(T("age-confirm-button"))
    await page.locator(T("home-empty-state") + " >> visible=true").first.wait_for(timeout=30000)


async def capture(page, app, base, name, path, sel, scheme):
    await page.goto(base + path, timeout=90000)
    if name == "create-sheet":
        await page.locator(T("tab-create") + " >> visible=true").first.wait_for(timeout=60000)
        await page.locator(T("tab-create") + " >> visible=true").first.click()
    await page.locator(T(sel) + " >> visible=true").first.wait_for(timeout=60000)
    await page.wait_for_timeout(700)
    img = OUT / f"_{app}-{scheme}-{name}.jpg"
    await page.screenshot(path=str(img), type="jpeg", quality=70)
    tab = name if name in ("home", "colleges", "tribes", "connections") else None
    return {**(await page.evaluate(SNAP, tab)), "img": img}


def norm(lines):
    return [re.sub(r"\s+", " ", x) for x in lines if x not in ("Tribe",)]  # the wordmark is a glyph run in both


async def main():
    shots, rows, session = {}, [], []
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for scheme in ["light", "dark"]:
            for app, base in APPS.items():
                ctx = await browser.new_context(viewport={"width": 390, "height": 844}, color_scheme=scheme)
                page = await ctx.new_page()
                for name, path, sel in SIGNED_OUT:
                    shots[(scheme, app, name)] = await capture(page, app, base, name, path, sel, scheme)
                if not session:  # one sign-in; both apps call the same backend domain, so its HTTP-only cookies serve both
                    await sign_in(ctx, page, base, "once")
                    session = await ctx.cookies()
                else:
                    await ctx.add_cookies(session)
                for name, path, sel in SIGNED_IN:
                    shots[(scheme, app, name)] = await capture(page, app, base, name, path, sel, scheme)
                await ctx.close()
        for app, base in APPS.items():  # JRN-5: dark + Hindi + reduced motion, side by side
            ctx = await browser.new_context(viewport={"width": 390, "height": 844}, color_scheme="dark", locale="hi-IN", reduced_motion="reduce")
            await ctx.add_cookies(session)
            page = await ctx.new_page()
            for name, path, sel in [("home", "/home", "home-empty-state"), ("create-sheet", "/tribes", "create-sheet"), ("profile", "/profile", "profile-masked-email")]:
                shots[("dark-hi", app, name)] = await capture(page, app, base, name, path, sel, "dark-hi")
            await ctx.close()
        for app, base in APPS.items():  # JRN-4: the side rail at 1440 px, side by side
            ctx = await browser.new_context(viewport={"width": 1440, "height": 900})
            await ctx.add_cookies(session)
            page = await ctx.new_page()
            for name, path, sel in [("home", "/home", "home-empty-state"), ("create-sheet", "/tribes", "create-sheet")]:
                shots[("1440", app, name)] = await capture(page, app, base, name, path, sel, "1440")
            await ctx.close()
        cmp = await browser.new_page(viewport={"width": 820, "height": 900})
        for (scheme, app, name), w in shots.items():
            if app != "web":
                continue
            e = shots[(scheme, "expo", name)]
            same_text, same_icons = norm(w["text"]) == norm(e["text"]), w["icons"] == e["icons"]
            rows.append({"screen": name, "scheme": scheme, "copy_and_order_equal": same_text, "icons_equal": same_icons,
                         **({} if same_text else {"web": norm(w["text"]), "expo": norm(e["text"])}),
                         **({} if same_icons else {"web_icons": len(w["icons"]), "expo_icons": len(e["icons"])})})
            b64 = lambda f: base64.b64encode(f.read_bytes()).decode()  # noqa: E731
            await cmp.set_content(f"""<body style="margin:0;display:flex;gap:20px;padding:10px;background:#888;font:13px sans-serif">
              <figure style="margin:0"><figcaption>web (React) {scheme}</figcaption><img src="data:image/jpeg;base64,{b64(w['img'])}" width="{720 if scheme == '1440' else 390}"></figure>
              <figure style="margin:0"><figcaption>Expo web {scheme}</figcaption><img src="data:image/jpeg;base64,{b64(e['img'])}" width="{720 if scheme == '1440' else 390}"></figure></body>""")
            await cmp.screenshot(path=str(OUT / f"parity-{scheme}-{name}.jpg"), type="jpeg", quality=70, full_page=True)
        await browser.close()
    for f in OUT.glob("_*.jpg"):
        f.unlink()
    diff = [r for r in rows if not (r["copy_and_order_equal"] and r["icons_equal"])]
    (HERE / "results/parity.json").write_text(json.dumps({"screens": len(rows), "differing": len(diff), "rows": rows}, indent=2, ensure_ascii=False))
    print(f"Q-5: {len(rows)} screen pairs, {len(diff)} differ")
    for r in diff:
        print(json.dumps(r, ensure_ascii=False)[:700])


asyncio.run(main())
