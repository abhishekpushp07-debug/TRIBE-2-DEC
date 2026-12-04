"""Phase-11w proof (Tribe 11 P4 client behaviour on the web, REQ-17/18) on the main preview at 390 px, in Chromium.
Sign-in uses devhelp product tickets (e1_tests/t10c.ticket), redeemed by POST /session in the browser context: 0 sink
codes. Tickets, tokens and cookies stay in memory; the synthetic account is deleted at the end. Run from this folder:
    PLAYWRIGHT_BROWSERS_PATH=/pw-browsers /usr/local/bin/python3.11 run_11w.py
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
SHED = json.dumps({"type": "about:blank", "title": "Too many requests. Try again in a moment.", "status": 429, "code": "rate_limited"})
PY = "/root/.venv/bin/python"
results = {}


def mask(s):
    return re.sub(r"\b(ses|acc|idn)_[0-9A-Za-z]+", r"\1_<id>", scrub(s))


def record(name, ok, detail):
    results[name] = {"pass": bool(ok), "detail": mask(detail)}
    print(("PASS " if ok else "FAIL ") + name + " - " + results[name]["detail"])


def backend(code):
    """Run a devhelp snippet in the backend venv; stdout returned (tickets stay in memory)."""
    out = subprocess.run([PY, "-c", "import sys; sys.path[:0] = ['/app/backend', '/app/backend/e1_tests']\n" + code],
                         cwd="/app/backend", capture_output=True, text=True, timeout=60)
    if out.returncode:
        raise RuntimeError(out.stderr.strip()[-300:])
    return out.stdout.strip()


def shared(key):
    js = f"import('/app/frontend/src/generated/strings.js').then(m => console.log(JSON.stringify(m.strings['{key}'])))"
    return json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True).stdout)


async def sessions(browser, addr, n):
    """n browser contexts, each signed in with its own product ticket for the same address (one account)."""
    tickets = backend(f"import t10c\nfor _ in range({n}): print(t10c.ticket({addr!r}))").split("\n")
    out = []
    for tk in tickets:
        ctx = await browser.new_context(viewport={"width": 390, "height": 844})
        r = await ctx.request.post(API + "/session", data={"ticket": tk, "age_confirmed": True, "device": "web"}, headers=H)
        out.append((ctx, r.status))
    return out


async def open_page(ctx, path, ready):
    page = await ctx.new_page()
    page.console_log = []
    page.on("console", lambda m: m.type == "error" and page.console_log.append(m.text[:160]))
    await page.goto(BASE + path)
    await page.wait_for_selector(T(ready))
    return page


async def labels(ctx):
    d = await (await ctx.request.get(API + "/devices", headers=H)).json()
    return {x["id"]: x["label"] for x in d["devices"]}


async def p1_lost_response(ctx, page, cur):
    """The first rename reaches the server, then its connection is reset; the retry carries the same key and the
    server replays the stored answer (Idempotent-Replayed: true): one rename."""
    keys, first, answers = [], [], []

    async def lose_first(route):
        req = route.request
        keys.append(req.headers.get("idempotency-key"))
        if not first:
            h = {k: v for k, v in req.headers.items() if k.lower() not in ("cookie", "content-length", "host")}
            r = await ctx.request.fetch(req.url, method="PATCH", headers=h, data=req.post_data)
            first.append((r.status, r.headers.get("idempotent-replayed"), time.monotonic()))
            await route.abort("connectionreset")
        else:
            await route.continue_()
    page.on("response", lambda r: r.request.method == "PATCH" and answers.append((r.status, r.headers.get("idempotent-replayed"), time.monotonic())))
    await page.route(DEV, lose_first)
    name = f"Lost {uuid.uuid4().hex[:4]}"
    await page.click(T(f"device-rename-{cur}"))
    await page.fill(T(f"device-rename-input-{cur}"), name)
    await page.click(T(f"device-rename-save-{cur}"))
    await page.wait_for_function(f"document.querySelector('[data-testid=device-name-{cur}]')?.innerText === {json.dumps(name)}", timeout=15000)
    await page.unroute(DEV)
    err = await page.locator(T("devices-error")).count()
    gap = round(answers[0][2] - first[0][2], 2) if answers and first else None
    ok = (len(keys) == 2 and keys[0] == keys[1] and len(keys[0] or "") == 32 and first[0][:2] == (200, None)
          and len(answers) == 1 and answers[0][:2] == (200, "true") and not err and (await labels(ctx))[cur] == name)
    record("P1 lost response, same key, one rename", ok,
           f"attempts={len(keys)} same key={len(set(keys)) == 1} key length={len(keys[0] or '')}; first attempt at the server -> "
           f"{first[0][:2]} then connection reset; retry after {gap} s -> {answers[0][:2] if answers else None} (status, Idempotent-Replayed); "
           f"UI shows the new name, error shown={err}; server label = new name")


async def p2_shed(ctx, page, cur, lang, ra=1):
    """Rename stubbed to the server's 429 shed with Retry-After: ra: the app waits >= ra s (+ jitter) twice, then
    shows the shared 'Try again in a moment'. No rename happens."""
    tries = []
    await page.reload()  # a fresh screen: no message left from an earlier run, no retry timer still pending
    await page.wait_for_selector(T("device-this-device"))

    async def shed(route):
        tries.append((time.monotonic(), route.request.headers.get("idempotency-key")))
        await route.fulfill(status=429, headers={"retry-after": str(ra), "cache-control": "no-store"},
                            content_type="application/problem+json", body=SHED)
    before = (await labels(ctx))[cur]
    await page.route(DEV, shed)
    await page.click(T(f"device-rename-{cur}"))
    await page.fill(T(f"device-rename-input-{cur}"), "Shed")
    t0 = time.monotonic()
    await page.click(T(f"device-rename-save-{cur}"))
    await page.wait_for_selector(T("devices-error"), timeout=15000)
    shown = time.monotonic() - t0
    await page.wait_for_timeout(2500)  # no further tries after the message
    msg = await page.inner_text(T("devices-error"))
    await page.screenshot(path=str(HERE / f"screens/shed-390-{lang}-ra{ra}.png"))
    await page.unroute(DEV)
    await page.click(T(f"device-rename-cancel-{cur}"))
    gaps = [round(b[0] - a[0], 2) for a, b in zip(tries, tries[1:])]
    want = shared("common.tryAgainMoment")[lang]
    ok = (len(tries) == 3 and len({k for _, k in tries}) == 1 and all(ra <= g <= ra * 1.5 + 0.2 for g in gaps) and msg == want
          and (await labels(ctx))[cur] == before)
    record(f"P2 429 Retry-After {ra} ({lang})", ok,
           f"tries={len(tries)} (1 + 2 retries) same key={len({k for _, k in tries}) == 1}; gaps={gaps} s (>= {ra} s + jitter up to 50%); "
           f"message after {round(shown, 2)} s = '{msg}' (shared {lang} string: {msg == want}); no further tries in 2.5 s; label unchanged")


async def p3_every_action(ctx, page, cur, others):
    """Each state-changing action carries one 32-char key (distinct per action); GETs carry none. Devices and sign-out
    are real; the methods endpoints are MOCKED with ctx.route (adding an email needs a code; 0 codes in this phase)."""
    seen = []
    page.on("request", lambda r: "/api/v1/auth/" in r.url and seen.append(
        (r.method, re.sub(r"(ses|idn)_[0-9A-Za-z]+", r"\1_<id>", r.url.split("/api/v1/auth")[1].split("?")[0]), r.headers.get("idempotency-key"))))
    meth = lambda n: json.dumps({"methods": [{"id": f"idn_m{i}", "provider": "email_otp", "display": "d…@resend.dev", "removable": n > 1} for i in range(n)], "can_add_email": n < 2})  # noqa: E731
    ok_json = lambda body: (lambda r: r.fulfill(status=200, content_type="application/json", body=body))  # noqa: E731
    actions = {}

    async def act(name, fn):
        start = len(seen)
        await fn()
        await page.wait_for_timeout(400)
        actions[name] = [s for s in seen[start:] if s[0] != "GET"]

    async def end():
        await page.click(T(f"device-end-{others[0]}"))
        await page.wait_for_selector(T(f"device-row-{others[0]}"), state="detached")

    async def end_others():
        await page.click(T("devices-end-others-button"))
        await page.wait_for_selector(T("devices-end-others-button"), state="detached")

    async def rename():
        await page.click(T(f"device-rename-{cur}"))
        await page.fill(T(f"device-rename-input-{cur}"), "Desk")
        await page.click(T(f"device-rename-save-{cur}"))
        await page.wait_for_function(f"document.querySelector('[data-testid=device-name-{cur}]')?.innerText === 'Desk'")
    await act("device rename", rename)
    await act("device end", end)
    await act("sign out others", end_others)
    await ctx.route("**/api/v1/auth/methods", ok_json(meth(1)))
    await ctx.route("**/api/v1/auth/methods/email/request", ok_json('{"status":"sent","expires_in":600}'))
    await ctx.route("**/api/v1/auth/methods/email/verify", ok_json(meth(2)))
    await ctx.route("**/api/v1/auth/methods/idn_m1", ok_json(meth(1)))
    await page.goto(BASE + "/sign-in-methods")
    await page.wait_for_selector(T("methods-add-button"))

    async def add():
        await page.click(T("methods-add-button"))
        await page.fill(T("methods-email-input"), f"delivered+w11shape@{TEST_DOMAIN}")
        await page.click(T("methods-send-code-button"))
        await page.wait_for_selector(T("methods-code-input"))

    async def verify():
        await page.fill(T("methods-code-input"), "000000")  # MOCKED verify: no real code exists or is needed
        await page.click(T("methods-confirm-button"))
        await page.wait_for_selector(T("method-remove-idn_m1"))

    async def remove():
        await page.click(T("method-remove-idn_m1"))
        await page.wait_for_selector(T("method-row-idn_m1"), state="detached")
    await act("method add (MOCKED)", add)
    await act("method verify (MOCKED)", verify)
    await act("method remove (MOCKED)", remove)
    await ctx.unroute("**/api/v1/auth/methods")
    await page.goto(BASE + "/profile")
    await page.wait_for_selector(T("profile-sign-out-button"))

    async def sign_out():
        await page.click(T("profile-sign-out-button"))
        await page.wait_for_selector(T("welcome-screen"))
    await act("sign out", sign_out)
    keys = [k for reqs in actions.values() for _, _, k in reqs]
    per = {n: [(m, p, len(k or "")) for m, p, k in reqs] for n, reqs in actions.items()}
    get_keys = [p for m, p, k in seen if m == "GET" and k]
    ok = (all(len(r) == 1 and len(r[0][2] or "") == 32 for r in actions.values()) and len(set(keys)) == len(keys) and not get_keys)
    record("P3 one key per action", ok, f"{per}; keys distinct across actions={len(set(keys)) == len(keys)}; GETs with a key={get_keys}")


async def main():
    addr = f"delivered+w11-{uuid.uuid4().hex[:8]}@{TEST_DOMAIN}"
    (HERE / "screens").mkdir(exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        ss = await sessions(browser, addr, 3)
        (ctx, _), others = ss[0], [c for c, _ in ss[1:]]
        record("sign-in by product ticket", [s for _, s in ss] == [200, 200, 200], f"3 tickets -> POST /session {[s for _, s in ss]}; sink codes used: 0")
        me = await (await ctx.request.get(API + "/me", headers=H)).json()
        cur, account = me["session_id"], me["account"]["id"]
        other_ids = [(await (await c.request.get(API + "/me", headers=H)).json())["session_id"] for c in others]
        page = await open_page(ctx, "/devices", "device-this-device")
        await p1_lost_response(ctx, page, cur)
        await p2_shed(ctx, page, cur, "en")
        await p2_shed(ctx, page, cur, "en", ra=3)  # the header is read: a 1 s default would fail this
        hi = await browser.new_context(viewport={"width": 390, "height": 844}, locale="hi-IN", storage_state=await ctx.storage_state())
        await p2_shed(hi, await open_page(hi, "/devices", "device-this-device"), cur, "hi")
        await hi.close()
        await p3_every_action(ctx, page, cur, other_ids)
        record("console", True, f"errors seen (expected: the reset connection, the stubbed 429s): {sorted(set(page.console_log))}")
        for c in [ctx, *others]:
            await c.close()
        await browser.close()
    backend(f"import devhelp\ndevhelp.delete_account({account!r})")
    (HERE / "results").mkdir(exist_ok=True)
    (HERE / "results" / "checks.json").write_text(mask(json.dumps({"at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "results": results},
                                                                    indent=2, ensure_ascii=False)))
    print("synthetic account deleted; all pass:", all(r["pass"] for r in results.values()))


asyncio.run(main())
