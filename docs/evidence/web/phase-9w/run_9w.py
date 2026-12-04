"""Phase-9w web journeys (JRN-1..7) on the main preview URL, in Chromium. One step per run, sharing sessions through
storage-state files in /tmp/tribe9w (0600, deleted by the `cleanup` step). Run from this folder:
    PLAYWRIGHT_BROWSERS_PATH=/pw-browsers /usr/local/bin/python3.11 run_9w.py <step>
Order (6 sink codes): a, jrn1, jrn2, jrn3, jrn3b (or jrn3owned), jrn6, parity, jrn7, focus, jrn5, jrn4, cleanup.
Save the storage state after any direct refresh: refresh tokens rotate, and a replayed one ends the session.
Codes, tokens and cookies stay in memory or in /tmp; nothing of them is printed or saved here. Test addresses live
only in /tmp/tribe9w/state.json. results/journeys.json is written through hosts.scrub()."""
import asyncio
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

from playwright.async_api import async_playwright

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE.parent / "phase-8w" / "tools"))
from hosts import preview, scrub  # noqa: E402
from identity import sink_code  # noqa: E402

BASE = preview()
API = BASE + "/api/v1/auth"
TEST_DOMAIN = "resend.dev"  # reserved test domain (the sink refuses any other)
H = {"x-tribe-app-version": "1.0.0", "x-tribe-transport": "cookie", "origin": BASE}
TMP = Path("/tmp/tribe9w")
TMP.mkdir(mode=0o700, exist_ok=True)
STATE = TMP / "state.json"
RES = HERE / "results" / "journeys.json"
T = lambda tid: f'[data-testid="{tid}"]'  # noqa: E731
NOISE = re.compile(r"posthog|ap\.emergent\.sh|emergent-main|assets\.emergent|/ws\b|WebSocket|webpack-dev-server", re.I)


def st():
    return json.loads(STATE.read_text()) if STATE.exists() else {}


def st_put(**kw):
    STATE.write_text(json.dumps({**st(), **kw}))
    os.chmod(STATE, 0o600)


def record(jrn, ok, detail):
    detail = re.sub(r"\b(ses|acc|idn)_[0-9A-Za-z]+", r"\1_<id>", scrub(detail))
    prev = json.loads(RES.read_text()) if RES.exists() else {"results": {}}
    prev["results"][jrn] = {"pass": bool(ok), "detail": detail, "at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
    RES.parent.mkdir(exist_ok=True)
    RES.write_text(scrub(json.dumps(prev, indent=2, ensure_ascii=False)))
    print(("PASS " if ok else "FAIL ") + jrn + " - " + detail)


def add_code(addr, session_id):
    """A backup-email code bound to one session (sink `add-code`). Stays in memory."""
    out = subprocess.run(["/root/.venv/bin/python", "tests/identity_sink.py", "add-code", addr, session_id], cwd="/app/backend",
                         capture_output=True, text=True, timeout=60)
    m = re.search(r"code: (\d{6})", out.stdout)
    if not m:
        raise RuntimeError(f"sink refused ({out.returncode}): {out.stderr.strip()[:200]}")
    return m.group(1)


async def new_ctx(browser, state=None, width=390, scheme="light", locale="en-US"):
    ctx = await browser.new_context(viewport={"width": width, "height": 844 if width < 1024 else 900}, color_scheme=scheme,
                                    locale=locale, storage_state=str(TMP / f"{state}.json") if state else None)
    page = await ctx.new_page()
    page.console_log = []
    page.on("console", lambda m: m.type in ("error", "warning") and not NOISE.search(m.text) and page.console_log.append(f"{m.type}: {m.text[:200]}"))
    page.on("pageerror", lambda e: page.console_log.append(f"pageerror: {e}"))
    return ctx, page


async def save(ctx, name):
    p = TMP / f"{name}.json"
    await ctx.storage_state(path=str(p))
    os.chmod(p, 0o600)


async def api_sessions(ctxs, addr):
    """One sink code -> one ticket, redeemed concurrently by every context (one session each). Returns statuses."""
    code = sink_code(addr)
    v = await ctxs[0].request.post(API + "/email/verify", data={"email": addr, "code": code}, headers=H)
    ticket = (await v.json()).get("ticket")
    rs = await asyncio.gather(*[c.request.post(API + "/session", data={"ticket": ticket, "age_confirmed": True, "device": "web"}, headers=H)
                                for c in ctxs])
    return v.status, [r.status for r in rs]


async def storage_scan(page):
    s = await page.evaluate("() => ({ local: Object.keys(localStorage), values: Object.values(localStorage).join('|'), session: Object.keys(sessionStorage), cookie: document.cookie })")
    bad = [k for k in s["local"] + s["session"] if re.search(r"token|csrf|session|code|auth", k, re.I)]
    if re.search(r"tribe_|ses_|[A-Za-z0-9_-]{40,}", s["cookie"]) or re.search(r"ses_|acc_|csrf", s["values"]):
        bad.append("value")
    return bad, s["local"], s["session"]


def counting(page):
    calls = []
    page.on("request", lambda r: "/api/v1/auth/" in r.url and calls.append(f"{r.method} {re.sub(r'ses_[0-9A-Z]+', 'ses_<id>', r.url.split('/api/v1/auth')[1].split('?')[0])}"))
    page.on("response", lambda r: "/api/v1/auth/" in r.url and calls.append(f"  -> {r.status}"))
    return calls


async def step_a(browser):
    """Account A with three web sessions from one ticket (sink code 1 of 6)."""
    addr = f"delivered+w9a{time.strftime('%H%M%S')}@resend.dev"
    ctxs = [await browser.new_context() for _ in range(3)]
    vs, ss = await api_sessions(ctxs, addr)
    for c, n in zip(ctxs, ["A_main", "A_2", "A_3"]):
        await save(c, n)
    st_put(a=addr)
    print(f"A: verify {vs}, sessions {ss}")


async def step_jrn1(browser):
    """REQ-1: delete only tribe_at, reload: one refresh, /me again, still signed in; no token in Web Storage."""
    ctx, page = await new_ctx(browser, "A_main")
    await page.goto(BASE + "/profile")
    await page.wait_for_selector(T("profile-masked-email"))
    await ctx.clear_cookies(name="tribe_at")
    calls = counting(page)
    await page.reload()
    await page.wait_for_selector(f'{T("profile-masked-email")}, {T("welcome-screen")}')
    ok_profile = await page.locator(T("profile-masked-email")).count() == 1
    bad, local, session = await storage_scan(page)
    refreshes = sum(1 for c in calls if c == "POST /refresh")
    await save(ctx, "A_main")
    extra = await jrn1_action(page) if ok_profile else "no action"
    record("JRN-1", ok_profile and refreshes == 1 and not bad and "ok" in extra,
           f"after deleting tribe_at + reload: profile shown={ok_profile}; auth calls={' '.join(calls)}; refreshes={refreshes}; "
           f"storage keys local={local} session={session} flagged={bad}; state-changing after restore: {extra}; console={page.console_log}")
    await save(ctx, "A_main")
    # No loop: with no cookies at all, /me 401 -> one refresh 401 -> Welcome
    ctx2, p2 = await new_ctx(browser)
    calls2 = counting(p2)
    await p2.goto(BASE + "/profile")
    await p2.wait_for_selector(T("welcome-screen"))
    await p2.wait_for_timeout(1500)
    r2 = sum(1 for c in calls2 if c == "POST /refresh")
    record("JRN-1 no loop", r2 == 1 and p2.url.endswith("/welcome"), f"signed-out load: auth calls={' '.join(calls2)}; landed {p2.url}")
    await ctx.close()
    await ctx2.close()


async def jrn1_action(page):
    """Rename this device through the UI (PATCH with the restored CSRF token)."""
    if not await page.locator(T("profile-devices-row")).count():
        return "devices row absent"
    await page.click(T("profile-devices-row"))
    await page.wait_for_selector(T("device-this-device"))
    row = page.locator('[data-testid^="device-row-"]').first
    sid = (await row.get_attribute("data-testid")).removeprefix("device-row-")
    await page.click(T(f"device-rename-{sid}"))
    await page.fill(T(f"device-rename-input-{sid}"), "  Main\u200b   browser  ")
    resp = page.wait_for_event("response", lambda r: r.request.method == "PATCH")
    await page.click(T(f"device-rename-save-{sid}"))
    status = (await resp).status
    await page.wait_for_function(f"document.querySelector('[data-testid=device-name-{sid}]')?.innerText === 'Main browser'")
    return f"rename PATCH -> {status}, name shows '{await page.inner_text(T(f'device-name-{sid}'))}' (ok)"


async def me_status(browser, state):
    """GET /me with a saved session (no refresh), and the refresh answer: both 401 once the session has ended."""
    ctx = await browser.new_context(storage_state=str(TMP / f"{state}.json"))
    me = await ctx.request.get(API + "/me", headers=H)
    rf = await ctx.request.post(API + "/refresh", headers=H)
    await ctx.close()
    return me.status, rf.status


async def step_jrn2(browser):
    """Devices: this device first, others with a band; rename (cleaned / refused); End -> that session 401; sign out others."""
    ctx, page = await new_ctx(browser, "A_main")
    await page.goto(BASE + "/profile")
    await page.click(T("profile-devices-row"))
    await page.wait_for_selector(T("device-this-device"))
    rows = page.locator('[data-testid^="device-row-"]')
    ids = [(await rows.nth(i).get_attribute("data-testid")).removeprefix("device-row-") for i in range(await rows.count())]
    first_is_this = await rows.first.locator(T("device-this-device")).count() == 1
    bands = [await page.inner_text(T(f"device-band-{i}")) for i in ids]
    names = [await page.inner_text(T(f"device-name-{i}")) for i in ids]
    other = ids[1]
    await page.click(T(f"device-rename-{other}"))
    await page.fill(T(f"device-rename-input-{other}"), "\u202eLab\u200b   laptop \u0007")
    await page.keyboard.press("Enter")
    await page.wait_for_function(f"document.querySelector('[data-testid=device-name-{other}]')?.innerText === 'Lab laptop'")
    focus_after = await page.evaluate("document.activeElement.dataset.testid")
    await page.click(T(f"device-rename-{other}"))
    await page.fill(T(f"device-rename-input-{other}"), "x" * 41)
    await page.click(T(f"device-rename-save-{other}"))
    await page.wait_for_selector(T("devices-error"))
    invalid = await page.inner_text(T("devices-error"))
    still = await page.inner_text(T(f"device-name-{other}"))
    await page.click(T(f"device-rename-cancel-{other}"))
    record("JRN-2 list+rename", first_is_this and len(ids) == 3 and invalid == "Use 1 to 40 characters for the name" and still == "Lab laptop",
           f"rows={len(ids)} this-device first={first_is_this} names={names} bands={bands}; messy label -> 'Lab laptop' (focus back on {focus_after}); "
           f"41 chars -> '{invalid}', name kept '{still}'")
    # End the second session (A_2 or A_3, whichever `other` is): its /me and refresh answer 401
    sessions = {}
    for n in ["A_2", "A_3"]:
        c = await browser.new_context(storage_state=str(TMP / f"{n}.json"))
        sessions[n] = (await (await c.request.get(API + "/me", headers=H)).json()).get("session_id")
        await c.close()
    ended = next(n for n, s in sessions.items() if s == other)
    await page.click(T(f"device-end-{other}"))
    await page.wait_for_selector(T(f"device-row-{other}"), state="detached")
    left1 = await rows.count()
    s_end = await me_status(browser, ended)
    record("JRN-2 end", left1 == 2 and s_end == (401, 401), f"End -> rows {left1}; ended session /me={s_end[0]} refresh={s_end[1]}")
    await page.click(T("devices-end-others-button"))
    await page.wait_for_selector(T("devices-end-others-button"), state="detached")
    left2 = await rows.count()
    rest = next(n for n in sessions if n != ended)
    s_rest = await me_status(browser, rest)
    record("JRN-2 sign out others", left2 == 1 and await rows.first.locator(T("device-this-device")).count() == 1 and s_rest == (401, 401),
           f"rows {left2} (this device only); other session /me={s_rest[0]} refresh={s_rest[1]}; console={page.console_log}")
    await save(ctx, "A_main")
    await page.screenshot(path=str(HERE / "screens/devices-390-light-after.png"))
    await ctx.close()


async def me_of(ctx):
    """GET /me for a saved session; once the 15-min access cookie is gone, one cookie refresh first (as the app does)."""
    r = await ctx.request.get(API + "/me", headers=H)
    if r.status == 401:
        await ctx.request.post(API + "/refresh", headers=H)
        r = await ctx.request.get(API + "/me", headers=H)
    return await r.json()


async def csrf_of(ctx):
    """The session's CSRF value, from GET /me, for direct API probes. Kept in memory only."""
    return (await me_of(ctx)).get("csrf_token")


async def add_backup(page, ctx, addr, session_id, paths):
    """Methods UI: Add backup email -> email -> Send code -> code -> Add email. The page's own request goes out
    untouched; then the sink issues the readable add-code for this session (the emailed one stops working). Only if
    the real request is refused upstream does a retry get the success shape from the sink path."""
    async def sink():
        try:
            return add_code(addr, session_id)
        except RuntimeError as e:  # refusals carry no code
            paths.append(f"sink refused: {e}")
            return None

    await page.click(T("methods-add-button"))
    await page.fill(T("methods-email-input"), addr)
    async with page.expect_response(lambda r: r.url.endswith("/methods/email/request")) as info:
        await page.click(T("methods-send-code-button"))
    real = (await info.value).status
    paths.append(f"real request {real}")
    code = await sink()
    if real != 200 and code:
        await page.route("**/api/v1/auth/methods/email/request",
                         lambda r: r.fulfill(status=200, content_type="application/json", body='{"status":"sent","expires_in":600}'))
        await page.click(T("methods-send-code-button"))
    await page.wait_for_selector(f'{T("methods-code-input")}, {T("methods-error")}')
    before = await page.locator(T("methods-error")).count() if real == 200 else "n/a (fallback)"
    if not code:
        return before, "no code"
    await page.fill(T("methods-code-input"), code)
    await page.click(T("methods-confirm-button"))
    await page.wait_for_function("() => !document.querySelector('[data-testid=methods-code-input]') || document.querySelector('[data-testid=methods-error]')")
    await page.wait_for_timeout(300)
    err = await page.inner_text(T("methods-error")) if await page.locator(T("methods-error")).count() else ""
    await page.unroute("**/api/v1/auth/methods/email/request")
    return before, err


async def method_rows(page):
    rows = page.locator('[data-testid^="method-row-"]')
    out = []
    for i in range(await rows.count()):
        mid = (await rows.nth(i).get_attribute("data-testid")).removeprefix("method-row-")
        out.append((mid, await page.inner_text(T(f"method-display-{mid}")), await page.locator(T(f"method-remove-{mid}")).count() == 1))
    return out


async def step_jrn3(browser):
    """Account B (code 2 of 6) and A's backup email through the UI (code 3 of 6). The 2-email cap then hides Add
    (can_add_email false, as Expo); jrn3b (or jrn3owned) continues."""
    a, b = st()["a"], f"delivered+w9b{time.strftime('%H%M%S')}@{TEST_DOMAIN}"
    cb = await browser.new_context()
    vs, ss = await api_sessions([cb], b)  # account B owns address b
    await save(cb, "B_api")
    await cb.close()
    st_put(b=b)
    ctx, page = await new_ctx(browser, "A_main")
    sid = (await me_of(ctx))["session_id"]
    await page.goto(BASE + "/sign-in-methods")
    await page.wait_for_selector(T("methods-add-button"))
    first = await method_rows(page)
    paths = []
    pre, err = await add_backup(page, ctx, a.replace("+w9a", "+w9k"), sid, paths)
    after = await method_rows(page)
    record("JRN-3 add backup", len(first) == 1 and not first[0][2] and len(after) == 2 and pre == 0 and not err,
           f"B: verify {vs} session {ss}; before={[(d, r) for _, d, r in first]}; after={[(d, r) for _, d, r in after]}; request path={paths}")
    await save(ctx, "A_main")
    await ctx.close()


async def step_jrn3b(browser):
    """Resume after the add (no new add-code): the backup is listed masked and the cap hides Add; remove it; then an
    address B owns (code 4 of 6): refused only after the code; then the only method can't be removed."""
    b = st()["b"]
    ctx, page = await new_ctx(browser, "A_main")
    sid = (await me_of(ctx))["session_id"]
    await page.goto(BASE + "/sign-in-methods")
    await page.wait_for_selector('[data-testid^="method-row-"]')
    listed = await method_rows(page)
    if len(listed) == 2:
        add_shown = await page.locator(T("methods-add-button")).count()
        masked = all("@" in d and len(d.split("@")[0].rstrip("*•.…")) <= 2 for _, d, _ in listed)
        record("JRN-3 add backup", all(r for _, _, r in listed) and masked and add_shown == 0,
               f"after Add email (code 3 of 6, confirmed in the earlier run): methods={[(d, r) for _, d, r in listed]} masked={masked}; "
               f"Add backup email shown={add_shown} (2-email cap, can_add_email false, as Expo)")
        backup_id = listed[-1][0]  # the server lists methods oldest first (accounts.list_methods): the backup is last
        await page.click(T(f"method-remove-{backup_id}"))
        await page.wait_for_selector(T(f"method-row-{backup_id}"), state="detached")
    one = await method_rows(page)
    focus = await page.evaluate("document.activeElement.dataset.testid")
    paths = []
    pre2, err2 = await add_backup(page, ctx, b, sid, paths)
    n_after = len(await method_rows(page))
    record("JRN-3 owned address", pre2 == 0 and err2 == "This email can't be added" and n_after == 1,
           f"Remove backup -> {[(d, r) for _, d, r in one]} (focus {focus}); B's address: error at the email step={pre2}; "
           f"after the code: '{err2}'; methods still {n_after}; request path={paths}")
    csrf = await csrf_of(ctx)
    r = await ctx.request.delete(API + f"/methods/{one[0][0]}", headers={**H, "x-csrf-token": csrf})
    body = await r.json()
    record("JRN-3 only method", len(one) == 1 and not one[0][2] and r.status == 409,
           f"no Remove on the only method={not one[0][2]}; API DELETE of it -> {r.status} '{body.get('title')}' "
           f"(UI key methods.last via TITLE_KEYS); console={page.console_log}")
    await page.screenshot(path=str(HERE / "screens/methods-390-light-owned-refused.png"), mask=[page.locator(T("methods-code-input")), page.locator(T("methods-code-sent-to"))])
    await save(ctx, "A_main")
    await ctx.close()


async def traces(page, words):
    """Which of `words` (the previous account's masked email, session and account IDs) the DOM still holds, plus shell."""
    html = await page.content()
    left = [w for w in words if w and w in html]
    shell = await page.locator(f'{T("bottom-tab-bar")}, {T("side-rail")}').count()
    return left, shell, len(re.findall(r"\b(?:ses|acc)_[0-9A-Z]{10,}", html))


async def account_words(ctx, page):
    me = await me_of(ctx)
    dev = await (await ctx.request.get(API + "/devices", headers=H)).json()
    return [me["account"]["email_masked"], me["account"]["id"], me["session_id"], *[d["id"] for d in dev["devices"]]]


async def step_jrn5(browser):
    """A opens Devices and Sign-in methods, signs out: nothing of A in the DOM; then B (its saved session): one bar, B only."""
    ctx, page = await new_ctx(browser, "A_main")
    words = await account_words(ctx, page)
    await page.goto(BASE + "/devices")
    await page.wait_for_selector(T("device-this-device"))
    await page.goto(BASE + "/sign-in-methods")
    await page.wait_for_selector('[data-testid^="method-row-"]')
    shown_before = (await traces(page, words))[0]
    await page.goto(BASE + "/profile")
    await page.click(T("profile-sign-out-button"))
    await page.wait_for_selector(T("welcome-screen"))
    await page.wait_for_timeout(500)
    left, shell, ids = await traces(page, words)
    bad, local, session = await storage_scan(page)
    await page.go_back()
    await page.wait_for_timeout(800)
    back_url = page.url
    left_b, shell_b, ids_b = await traces(page, words)
    await page.screenshot(path=str(HERE / "screens/jrn5-390-welcome-after-sign-out.png"))
    record("JRN-5 sign out A", shown_before and not left and not shell and not ids and not bad and back_url.endswith("/welcome") and not left_b and not shell_b and not ids_b,
           f"A values on screen before={len(shown_before)}; on Welcome: A values left={left} tab bar/rail={shell} ses_/acc_ IDs={ids}; "
           f"storage local={local} session={session} flagged={bad}; browser Back -> {back_url} (A values {left_b}, bar {shell_b}, IDs {ids_b})")
    b_state = json.loads((TMP / "B_api.json").read_text())
    await ctx.add_cookies(b_state["cookies"])
    await page.goto(BASE + "/home")
    await page.wait_for_selector(T("home-empty-state"))
    bars = await page.locator(T("bottom-tab-bar")).count()
    await page.goto(BASE + "/devices")
    await page.wait_for_selector(T("device-this-device"))
    left_c = (await traces(page, words))[0]
    b_words = await account_words(ctx, page)
    await page.goto(BASE + "/profile")
    masked = await page.inner_text(T("profile-masked-email"))
    record("JRN-5 then B", bars == 1 and not left_c and masked == b_words[0],
           f"B signed in (saved session): bottom bars={bars}; A values on B's Devices={left_c}; Profile shows B's mask={masked == b_words[0]}; console={page.console_log}")
    await save(ctx, "B_web")
    await ctx.close()


def operator(*args):
    out = subprocess.run(["/root/.venv/bin/python", "-m", "modules.identity.security", *args], cwd="/app/backend",
                         capture_output=True, text=True, timeout=60)
    return out.returncode, re.sub(r"acc_[0-9A-Za-z]+", "acc_<id>", (out.stdout + out.stderr).strip())[:200]


async def ui_sign_in(page, ctx, addr):
    """8w path: Welcome -> email -> code (the operator sink answers /email/request; one code) -> Home."""
    codes = {}

    async def via_sink(route):
        codes["c"] = sink_code(addr)
        await route.fulfill(status=200, content_type="application/json", body='{"status":"sent","expires_in":600}')
    await ctx.route("**/api/v1/auth/email/request", via_sink)
    await page.click(T("welcome-email-button"))
    prefill = await page.input_value(T("email-input"))
    await page.fill(T("email-input"), addr)
    await page.click(T("email-continue-button"))
    await page.wait_for_selector(T("code-input"))
    await page.fill(T("code-input"), codes["c"])
    await ctx.unroute("**/api/v1/auth/email/request")
    return prefill


async def step_jrn4(browser):
    """B signs in through the UI (code 5 of 6); the operator locks B while Devices is open; the next action lands on a
    clean Welcome, the email field is empty (in-memory flow cleared); a new sign-in (code 6 of 6) shows Expo's locked
    message and creates no session. Then the operator unlocks B (compare-and-set on the shown version)."""
    b = st()["b"]
    ctx, page = await new_ctx(browser)
    await page.goto(BASE + "/welcome")
    await page.wait_for_selector(T("welcome-email-button"))
    await ui_sign_in(page, ctx, b)
    await page.wait_for_selector(T("home-empty-state"), timeout=30000)
    await save(ctx, "B_web")
    signed_in_url = page.url
    words = await account_words(ctx, page)
    await page.goto(BASE + "/devices")
    await page.wait_for_selector(T("device-this-device"))
    on_screen = (await traces(page, words))[0]
    rc, out = operator("lock", "--account", words[1], "--reason", "compromised", "--operator", "w9-harness")
    st_put(b_account=words[1])
    t0 = time.monotonic()
    cur = next(w for w in words[2:] if w.startswith("ses_"))
    await page.click(T(f"device-rename-{cur}"))  # the next action: Save sends a PATCH; 401, the refresh is refused
    await page.fill(T(f"device-rename-input-{cur}"), "After lock")
    await page.click(T(f"device-rename-save-{cur}"))
    await page.wait_for_selector(T("welcome-screen"), timeout=15000)
    secs = round(time.monotonic() - t0, 2)
    await page.wait_for_timeout(500)
    left, shell, ids = await traces(page, words)
    await page.screenshot(path=str(HERE / "screens/jrn4-390-welcome-after-lock.png"))
    record("JRN-4 lock while open", rc == 0 and signed_in_url.endswith("/home") and on_screen and not left and not shell and not ids,
           f"UI sign-in -> {signed_in_url}; B values on Devices={len(on_screen)}; operator lock rc={rc} ({out}); next action -> Welcome in {secs} s; "
           f"B values left={left} bar/rail={shell} IDs={ids}")
    prefill = await ui_sign_in(page, ctx, b)
    await page.wait_for_selector(T("code-error"), timeout=20000)
    msg = await page.inner_text(T("code-error"))
    me = await ctx.request.get(API + "/me", headers=H)
    tribe = [c["name"] for c in await ctx.cookies() if c["name"].startswith("tribe_")]
    await page.screenshot(path=str(HERE / "screens/jrn4-390-locked-message.png"), mask=[page.locator(T("code-input")), page.locator(T("code-sent-to"))])
    record("JRN-4 locked message", prefill == "" and msg == "This account is locked for safety. Try again later" and me.status == 401 and not tribe
           and "/sign-in/code" in page.url,
           f"email field after the lock='{prefill}' (the address typed at the earlier sign-in is gone from memory); after the code: '{msg}'; "
           f"/me={me.status}; tribe cookies={tribe}; still on {page.url.split('/', 3)[-1]}; console={page.console_log}")
    rc_s, shown = operator("show", "--account", words[1])
    v = re.search(r"security_version\D+(\d+)", shown)
    rc_u, out_u = operator("unlock", "--account", words[1], "--expected-version", v.group(1), "--operator", "w9-harness") if v else (None, "no version")
    print("operator unlock:", rc_u, out_u)
    await ctx.close()


AXE = Path("/app/frontend/node_modules/axe-core/axe.min.js").read_text()
TAB_WALK = """() => { const a = document.activeElement; const s = getComputedStyle(a);
  return [a.dataset.testid || a.getAttribute('aria-label') || a.tagName, s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2] }"""
CONTROLS = """() => [...document.querySelectorAll('a[href], button:not([disabled]), input:not([disabled])')]
  .filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).map(e => e.dataset.testid || e.getAttribute('aria-label') || e.tagName)"""


async def axe(page):
    await page.add_script_tag(content=AXE)
    return await page.evaluate("async () => (await axe.run(document, { resultTypes: ['violations'] })).violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }))")


async def keyboard(page):
    await page.evaluate("document.activeElement && document.activeElement.blur()")
    want, stops = set(await page.evaluate(CONTROLS)), []
    for _ in range(len(want) + 4):
        await page.keyboard.press("Tab")
        stops.append(await page.evaluate(TAB_WALK))
    reached = {s[0] for s in stops}
    return sorted(want - reached), sorted({s[0] for s in stops if s[0] in want and not s[1]})


async def screen_states(page):
    """(name, prepare) for each state checked: Profile, Devices, Devices + rename form, Methods, + email step, + code step."""
    async def devices_rename():
        sid = (await page.locator('[data-testid^="device-row-"]').first.get_attribute("data-testid")).removeprefix("device-row-")
        await page.click(T(f"device-rename-{sid}"))
        await page.wait_for_selector(T(f"device-rename-input-{sid}"))

    async def methods_email():
        await page.click(T("methods-add-button"))
        await page.fill(T("methods-email-input"), f"delivered+w9shape@{TEST_DOMAIN}")

    async def methods_code():
        await page.route("**/api/v1/auth/methods/email/request",  # shape only: no code is issued for this check
                         lambda r: r.fulfill(status=200, content_type="application/json", body='{"status":"sent","expires_in":600}'))
        await page.click(T("methods-send-code-button"))
        await page.wait_for_selector(T("methods-code-input"))
        await page.unroute("**/api/v1/auth/methods/email/request")
    return [("profile", "/profile", "profile-devices-row", None), ("devices", "/devices", "device-this-device", None),
            ("devices+rename", "/devices", "device-this-device", devices_rename), ("methods", "/sign-in-methods", "methods-add-button", None),
            ("methods+email", None, None, methods_email), ("methods+code", None, None, methods_code)]


async def step_jrn6(browser):
    """New screens at 390 and 1440, light and dark, en and hi: axe, keyboard-only reach + ring, console."""
    rows, worst = [], []
    for width in (390, 1440):
        for scheme in ("light", "dark"):
            for locale in ("en-US", "hi-IN"):
                ctx, page = await new_ctx(browser, "B_web", width, scheme, locale)
                for name, path, sel, prep in await screen_states(page):
                    if path:
                        await page.goto(BASE + path)
                        await page.wait_for_selector(T(sel))
                    if prep:
                        await prep()
                    await page.wait_for_timeout(250)
                    v = await axe(page)
                    missing, no_ring = await keyboard(page)
                    serious = [x for x in v if x["impact"] in ("serious", "critical")]
                    rows.append({"where": f"{name} {width} {scheme} {locale[:2]}", "serious_or_critical": serious,
                                 "other": [f"{x['id']} ({x['impact']})" for x in v if x not in serious], "unreached": missing, "no_ring": no_ring})
                    if width == 390 and locale == "en-US" or name in ("devices", "methods") and width == 1440 and locale == "en-US":
                        await page.screenshot(path=str(HERE / f"screens/{name.replace('+', '-')}-{width}-{scheme}-{locale[:2]}.png"))
                    worst += serious
                rows[-1]["console"] = page.console_log
                await ctx.close()
    bad = [r for r in rows if r["serious_or_critical"] or r["unreached"] or r["no_ring"]]
    consoles = sorted({c for r in rows for c in r.get("console", [])})
    (HERE / "results" / "a11y.json").write_text(scrub(json.dumps({"scans": len(rows), "serious_or_critical": len(worst), "rows": rows}, indent=2, ensure_ascii=False)))
    record("JRN-6", not bad and all("401" in c for c in consoles),
           f"{len(rows)} screen states (Profile, Devices, rename form, Methods, email step, code step x 390/1440 x light/dark x en/hi): "
           f"axe serious+critical={len(worst)}; with unreached controls or a missing ring={[(r['where'], r['unreached'], r['no_ring']) for r in bad][:6]}; "
           f"other axe impacts={sorted({o for r in rows for o in r['other']})}; console={consoles}")


LINES = """(sel) => { const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden'; };
  const root = [...document.querySelectorAll(`[data-testid=${sel}]`)].find(vis); if (!root) return null;
  return root.innerText.split('\\n').map(s => s.trim()).filter(Boolean); }"""


async def step_parity(browser):
    """Q-1: visible copy, in order, of the new screens on web vs Expo web (same session, same data), en and hi."""
    from hosts import expo_preview
    apps = {"web": BASE, "expo": expo_preview()}
    screens = [("profile", "/profile", "profile-account"), ("devices", "/devices", "screen-devices"), ("methods", "/sign-in-methods", "screen-sign-in-methods")]
    rows = []
    for locale in ("en-US", "hi-IN"):
        got = {}
        for app, base in apps.items():
            ctx, page = await new_ctx(browser, "B_web", 390, "light", locale)
            for name, path, root in screens:
                await page.goto(base + path, timeout=90000)
                sel = "profile-devices-row" if name == "profile" else ("device-this-device" if name == "devices" else "methods-add-button")
                await page.locator(T(sel) + " >> visible=true").first.wait_for(timeout=90000)
                await page.wait_for_timeout(600)
                got[(app, name)] = await page.evaluate(LINES, root)
                await page.screenshot(path=str(HERE / f"screens/parity-{app}-{name}-{locale[:2]}.png"))
            await ctx.close()
        for name, _, _ in screens:
            w, e = got[("web", name)], got[("expo", name)]
            rows.append({"screen": name, "lang": locale[:2], "lines": len(w or []), "equal": bool(w) and w == e, **({"text": w} if w == e else {"web": w, "expo": e})})
    diff = [r for r in rows if not r["equal"]]
    (HERE / "results" / "parity.json").write_text(scrub(json.dumps({"pairs": len(rows), "differing": len(diff), "rows": rows}, indent=2, ensure_ascii=False)))
    record("Q-1 copy parity", not diff, f"{len(rows)} screen pairs (Profile account, Devices, Sign-in methods x en/hi), differing={len(diff)}: {diff[:3]}")


async def step_jrn7(browser):
    """8w regression with B's session (no codes): tabs, Create sheet, side rail, storage, axe on shell + sign-in screens."""
    tabs = ["Home", "Colleges", "Tribes", "Connections", "Create"]
    out, scans = {}, []
    ctx, page = await new_ctx(browser, "B_web", 390)
    await page.goto(BASE + "/home")
    await page.wait_for_selector(T("home-empty-state"))
    out["bar"] = await page.locator(T("bottom-tab-bar") + " > *").all_inner_texts()
    for tab in ["colleges", "tribes", "connections"]:
        await page.click(T(f"tab-{tab}"))
        await page.wait_for_selector(T(f"{tab}-empty-state"))
    await page.focus(T("tab-create"))
    await page.keyboard.press("Enter")
    await page.wait_for_selector(T("create-sheet"))
    await page.wait_for_timeout(400)
    out["sheet_rows"] = await page.locator(T("create-sheet-list") + " li").count()
    out["focus_in_sheet"] = await page.evaluate("document.activeElement.dataset.testid")
    await page.keyboard.press("Escape")
    await page.wait_for_selector(T("create-sheet"), state="detached")
    out["focus_after_esc"] = await page.evaluate("document.activeElement.dataset.testid")
    out["storage_flagged"] = (await storage_scan(page))[0]
    await ctx.close()
    for scheme in ("light", "dark"):
        for width in (390, 1440):
            ctx, page = await new_ctx(browser, "B_web", width, scheme)
            for r in ["/home", "/colleges", "/tribes", "/connections", "/search", "/inbox", "/profile", "/does-not-exist"]:
                await page.goto(BASE + r)
                await page.wait_for_selector(f'{T("screen-" + r[1:])}, {T("not-available-screen")}')
                scans.append((f"{r} {width} {scheme}", await axe(page)))
            await page.goto(BASE + "/tribes")
            await page.click(T("tab-create"))
            await page.wait_for_selector(T("create-sheet"))
            await page.wait_for_timeout(400)
            scans.append((f"create sheet {width} {scheme}", await axe(page)))
            if width == 1440:
                out[f"rail_{scheme}"] = await page.locator(T("side-rail") + " a, " + T("side-rail") + " button").all_inner_texts()
                out[f"overflow_{scheme}"] = await page.evaluate("document.documentElement.scrollWidth > innerWidth")
            await ctx.close()
        ctx, page = await new_ctx(browser, None, 390, scheme)  # signed out
        for r, sel in [("/welcome", "welcome-screen"), ("/sign-in/email", "email-screen"), ("/sign-in/age?declined=1", "age-declined-screen")]:
            await page.goto(BASE + r)
            await page.wait_for_selector(T(sel))
            scans.append((f"{r} signed out {scheme}", await axe(page)))
        await ctx.close()
    serious = [(w, v) for w, vs in scans for v in vs if v["impact"] in ("serious", "critical")]
    ok = (out["bar"] == tabs and out["sheet_rows"] == 5 and out["focus_in_sheet"] == "create-sheet-close-button" and out["focus_after_esc"] == "tab-create"
          and out["rail_light"] == tabs and out["rail_dark"] == tabs and not out["overflow_light"] and not out["overflow_dark"] and not out["storage_flagged"] and not serious)
    record("JRN-7 8w regression", ok, f"{out}; axe scans={len(scans)} serious+critical={len(serious)} {serious[:3]}")


async def step_focus(browser):
    """Keyboard place after the pressed control disappears. Rename is real; End and Remove answers are MOCKED with
    ctx.route (B has no second device or backup), only to drive the UI."""
    ctx, page = await new_ctx(browser, "B_web")
    me = await me_of(ctx)
    cur = me["session_id"]
    await page.goto(BASE + "/devices")
    await page.wait_for_selector(T("device-this-device"))
    await page.focus(T(f"device-rename-{cur}"))
    await page.keyboard.press("Enter")
    await page.fill(T(f"device-rename-input-{cur}"), "Desk")
    await page.keyboard.press("Enter")
    await page.wait_for_function(f"document.querySelector('[data-testid=device-name-{cur}]')?.innerText === 'Desk'")
    f_rename = await page.evaluate("document.activeElement.dataset.testid")
    dev = lambda ids: json.dumps({"devices": [{"id": i, "label": None, "device": "web", "created": "today", "last_active": "today", "current": i == cur} for i in ids], "next_cursor": None})  # noqa: E731
    two = {"n": 2}
    await ctx.route("**/api/v1/auth/devices", lambda r: r.fulfill(status=200, content_type="application/json", body=dev([cur, "ses_MOCKOTHER"][: two["n"]])))
    await ctx.route("**/api/v1/auth/devices/ses_MOCKOTHER", lambda r: (two.update(n=1), r.fulfill(status=204, body=""))[1])
    await page.reload()
    await page.wait_for_selector(T("device-end-ses_MOCKOTHER"))
    await page.focus(T("device-end-ses_MOCKOTHER"))
    await page.keyboard.press("Enter")
    await page.wait_for_selector(T("device-row-ses_MOCKOTHER"), state="detached")
    await page.wait_for_timeout(200)
    f_end = await page.evaluate("document.activeElement.dataset.testid")
    meth = lambda n: json.dumps({"methods": [{"id": f"idn_m{i}", "provider": "email_otp", "display": "d…@resend.dev", "removable": n > 1} for i in range(n)], "can_add_email": n < 2})  # noqa: E731
    await ctx.route("**/api/v1/auth/methods", lambda r: r.fulfill(status=200, content_type="application/json", body=meth(2)))
    await ctx.route("**/api/v1/auth/methods/idn_m1", lambda r: r.fulfill(status=200, content_type="application/json", body=meth(1)))
    await page.goto(BASE + "/sign-in-methods")
    await page.wait_for_selector(T("method-remove-idn_m1"))
    await page.focus(T("method-remove-idn_m1"))
    await page.keyboard.press("Enter")
    await page.wait_for_selector(T("method-row-idn_m1"), state="detached")
    await page.wait_for_timeout(200)
    f_remove = await page.evaluate("document.activeElement.dataset.testid")
    ok = f_rename == f"device-rename-{cur}" and f_end == f"device-rename-{cur}" and f_remove == "methods-add-button"
    record("JRN-6 focus kept", ok, f"after rename (real PATCH) focus={f_rename}; after End (MOCKED answers) focus={f_end}; "
           f"after Remove (MOCKED answers) focus={f_remove}; console={page.console_log}")
    await ctx.close()


async def step_jrn3owned(browser):
    """B (one email) adds A's address, which account A owns (code 4 of 6): no error before the code, Expo's message
    after it, nothing added."""
    a = st()["a"]
    ctx, page = await new_ctx(browser, "B_web")
    sid = (await me_of(ctx))["session_id"]
    await page.goto(BASE + "/sign-in-methods")
    await page.wait_for_selector(T("methods-add-button"))
    n0 = len(await method_rows(page))
    paths = []
    pre, err = await add_backup(page, ctx, a, sid, paths)
    n1 = len(await method_rows(page))
    await page.screenshot(path=str(HERE / "screens/methods-390-light-owned-refused.png"), mask=[page.locator(T("methods-code-input")), page.locator(T("methods-code-sent-to"))])
    record("JRN-3 owned address", pre == 0 and err == "This email can't be added" and n0 == n1 == 1,
           f"B adds A's address: error at the email step={pre}; after the code: '{err}'; methods {n0} -> {n1}; request path={paths}; console={page.console_log}")
    await ctx.close()


STEPS = {"a": step_a, "jrn1": step_jrn1, "jrn2": step_jrn2, "jrn3": step_jrn3, "jrn3b": step_jrn3b, "jrn3owned": step_jrn3owned,
         "jrn5": step_jrn5, "jrn4": step_jrn4, "jrn6": step_jrn6, "parity": step_parity, "jrn7": step_jrn7, "focus": step_focus}


async def main():
    step = sys.argv[1] if len(sys.argv) > 1 else ""
    if step == "cleanup":
        for f in TMP.glob("*.json"):
            f.unlink()
        return print("removed /tmp/tribe9w state")
    if step not in STEPS:
        return print(f"steps: {', '.join(STEPS)}, cleanup")
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        await STEPS[step](browser)
        await browser.close()


asyncio.run(main())
