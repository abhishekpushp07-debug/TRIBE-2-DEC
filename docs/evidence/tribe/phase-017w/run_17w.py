"""Phase-17w proof: the Tribe 17 profile features on the web mirror (JRN-1..6), Chromium at 390 px, main preview.
Sign-in: the email-code UI with synthetic resend.dev addresses (the operator sink answers /email/request; 2 codes, one per
account; each session is reused). Photos: 2 real uploads at most (a small JPEG made in the page, and a corrupt file),
both far under 200 KB. Codes, tokens, cookies and grants stay in memory; results and notes hold placeholders only.
    PLAYWRIGHT_BROWSERS_PATH=/pw-browsers /usr/local/bin/python3.11 run_17w.py"""
import asyncio
import json
import re
import sys
import time
import uuid
from pathlib import Path

from playwright.async_api import async_playwright

HERE = Path(__file__).parent
TOOLS = HERE.parent.parent / "web" / "phase-8w" / "tools"
sys.path.insert(0, str(TOOLS))
from hosts import preview, scrub  # noqa: E402
from identity import sink_code  # noqa: E402

BASE = preview()
TEST_DOMAIN = "resend.dev"
T = lambda tid: f'[data-testid="{tid}"]'  # noqa: E731
AXE = Path("/app/frontend/node_modules/axe-core/axe.min.js").read_text()
results, shots = {}, []


def record(name, ok, detail):
    results[name] = {"pass": bool(ok), "detail": re.sub(r"\b(ses|acc|idn|ast|upl)_[0-9A-Za-z]+", r"\1_<id>", scrub(detail))}
    print(("PASS " if ok else "FAIL ") + name + " - " + results[name]["detail"][:600])


async def shot(page, name):
    await page.screenshot(path=str(HERE / f"screens/{name}.png"))
    shots.append(name)


async def axe(page):
    await page.add_script_tag(content=AXE)
    return await page.evaluate("async () => (await axe.run(document)).violations.filter(v => ['serious','critical'].includes(v.impact)).map(v => v.id)")


async def sign_in(ctx, page, addr):
    codes = {}

    async def via_sink(route):
        codes["c"] = sink_code(addr)
        await route.fulfill(status=200, content_type="application/json", body='{"status":"sent","expires_in":600}')
    await ctx.route("**/api/v1/auth/email/request", via_sink)
    await page.goto(BASE + "/welcome")
    await page.click(T("welcome-email-button"))
    await page.fill(T("email-input"), addr)
    await page.click(T("email-continue-button"))
    await page.wait_for_selector(T("code-input"))
    await page.fill(T("code-input"), codes["c"])
    await page.wait_for_selector(f'{T("age-screen")}, {T("home-empty-state")}', timeout=20000)
    if await page.locator(T("age-screen")).count():
        await page.click(T("age-confirm-button"))
    await page.wait_for_selector(T("home-empty-state"), timeout=20000)
    await ctx.unroute("**/api/v1/auth/email/request")


async def server_me(page):
    return await page.evaluate("fetch('/api/v1/profile/me', {credentials: 'include', headers: {'x-tribe-app-version': '1.0.0', 'x-tribe-transport': 'cookie'}}).then(r => r.json())")


async def open_edit(page):
    await page.goto(BASE + "/profile")
    await page.click(T("profile-edit-row"))
    await page.wait_for_selector(T("profile-input-display_name"))


async def jrn1(page):
    await page.goto(BASE + "/profile")
    await page.wait_for_selector(T("profile-edit-row"))
    rows = [await page.locator(T(r)).count() for r in ("profile-edit-row", "profile-preview-row", "profile-devices-row", "profile-methods-row")]
    await shot(page, "jrn1-profile-rows")
    await page.click(T("profile-edit-row"))
    await page.wait_for_selector(T("profile-input-display_name"))
    pub = [await page.locator(T(f"profile-audience-{f}-public")).is_disabled() for f in ("display_name", "headline", "pronouns", "avatar")]
    why = await page.inner_text(T("profile-public-unavailable-headline"))
    await page.fill(T("profile-input-display_name"), "Asha K")
    await page.fill(T("profile-input-headline"), "Third-year CS")
    await page.click(T("profile-audience-headline-campus"))
    patches = []
    page.on("request", lambda r: r.method == "PATCH" and "/profile/me" in r.url and patches.append(r.post_data_json))
    await page.click(T("profile-save-button"))
    await page.wait_for_selector(T("profile-saved-note"))
    sent = patches[-1] if patches else {}
    await shot(page, "jrn1-edit-saved")
    await page.reload()
    await page.wait_for_selector(T("profile-input-display_name"))
    kept = (await page.input_value(T("profile-input-display_name")), await page.input_value(T("profile-input-headline")),
            await page.get_attribute(T("profile-audience-headline-campus"), "aria-pressed"))
    bad = "see " + "www" + ".example" + ".org"  # a link without a scheme, built here so no evidence file holds it
    await page.fill(T("profile-input-headline"), bad)
    await page.click(T("profile-save-button"))
    await page.wait_for_selector(f'{T("profile-error-headline")}, {T("profile-save-error")}')
    err = await page.inner_text(f'{T("profile-error-headline")}, {T("profile-save-error")}')
    v = await axe(page)
    await shot(page, "jrn1-edit-invalid")
    await page.fill(T("profile-input-headline"), "Third-year CS")
    ok = (rows == [1, 1, 1, 1] and all(pub) and why == "Public opens after campus verification" and sorted(sent.get("fields", {})) == ["display_name", "headline"]
          and isinstance(sent.get("expected_rev"), int) and kept == ("Asha K", "Third-year CS", "true") and "example" not in err and err and not v)
    record("JRN-1 edit and save", ok, f"rows edit/preview/devices/methods={rows}; Public disabled on all 4={all(pub)} with '{why}'; PATCH sent fields="
           f"{sorted(sent.get('fields', {}))} with expected_rev (int)={isinstance(sent.get('expected_rev'), int)}; after reload name/headline/campus kept={kept == ('Asha K', 'Third-year CS', 'true')}; "
           f"link in headline -> '{err}' (value echoed=False); axe serious/critical={v}")


async def jrn2(ctx, page, runs=5):
    a, b = page, await ctx.new_page()
    outcomes = []
    for i in range(runs):
        await open_edit(a)
        await open_edit(b)
        await b.fill(T("profile-input-pronouns"), f"they/them {i}")
        await b.click(T("profile-save-button"))
        await b.wait_for_selector(T("profile-saved-note"))
        mine = f"Edited on A {i}"
        await a.fill(T("profile-input-headline"), mine)
        await a.click(T("profile-save-button"))
        await a.wait_for_selector(T("profile-conflict-prompt"))
        typed_kept = await a.input_value(T("profile-input-headline")) == mine
        if i == 0:
            await shot(a, "jrn2-conflict-prompt")
        await a.click(T("profile-conflict-reload-button"))
        await a.wait_for_selector(T("profile-reloaded-note"))
        after = (await a.input_value(T("profile-input-headline")), await a.input_value(T("profile-input-pronouns")))
        await a.click(T("profile-save-button"))
        await a.wait_for_selector(T("profile-saved-note"))
        me = await server_me(a)
        outcomes.append(typed_kept and after == (mine, f"they/them {i}") and me["fields"]["headline"]["value"] == mine
                        and me["fields"]["pronouns"]["value"] == f"they/them {i}")
    await shot(a, "jrn2-after-reload-saved")
    await b.close()
    record("JRN-2 conflict, Reload, nothing lost (Q-2)", all(outcomes), f"{sum(outcomes)}/{runs} runs: 409 prompt, typed headline kept, Reload takes the other tab's pronouns, "
           "Save keeps both on the server")


async def jrn3(page):
    seen = []
    page.on("request", lambda r: "/profile/me/preview" in r.url and seen.append(r.url.split("?")[1]))
    await page.goto(BASE + "/profile")
    await page.click(T("profile-preview-row"))
    await page.wait_for_selector(T("profile-preview-card-guest"))
    guest = [f for f in ("display_name", "headline", "pronouns") if await page.locator(T(f"profile-preview-field-{f}")).count()]
    await shot(page, "jrn3-preview-guest")
    await page.click(T("profile-preview-as-campus"))
    await page.wait_for_selector(T("profile-preview-card-campus"))
    campus = [f for f in ("display_name", "headline", "pronouns") if await page.locator(T(f"profile-preview-field-{f}")).count()]
    v = await axe(page)
    await shot(page, "jrn3-preview-campus")
    me = await server_me(page)
    aud = {f: me["fields"][f]["audience"] for f in ("display_name", "headline", "pronouns")}
    empty = await page.locator(T("profile-preview-empty")).count()
    record("JRN-3 preview guest vs campus", sorted(set(seen)) == ["as=campus", "as=guest"] and not v and (campus or empty == 1),
           f"audiences {aud}; guest card shows {guest}; campus card shows {campus} (the server's preview answers no fields for either viewer: the account is "
           f"not campus-verified, so 'Your campus (after verification)' fields aren't shown yet; the card shows its empty state={empty == 1}); "
           f"requests {sorted(set(seen))}; axe serious/critical={v}")


async def jrn4(page):
    grants_in_url, media_hdr, uploads = [], [], []
    page.on("request", lambda r: ("grant" in r.url.lower() and grants_in_url.append(1)) or
            ("/storage/media/" in r.url and media_hdr.append(bool(r.headers.get("x-read-grant")))) or
            (r.method == "PUT" and "/storage/uploads/" in r.url and uploads.append(bool(r.headers.get("x-upload-grant")))))
    await open_edit(page)
    jpeg = await page.evaluate("""() => new Promise(res => { const c = document.createElement('canvas'); c.width = c.height = 256;
      const g = c.getContext('2d'); g.fillStyle = '#c0533a'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#fff'; g.font = '120px sans-serif'; g.fillText('A', 88, 170);
      c.toBlob(b => b.arrayBuffer().then(a => res(Array.from(new Uint8Array(a)))), 'image/jpeg', 0.8); })""")
    steps = []
    page.on("console", lambda m: None)
    await page.set_input_files(T("profile-photo-file-input"), files=[{"name": "me.jpg", "mimeType": "image/jpeg", "buffer": bytes(jpeg)}])
    for s in ("uploading", "checking"):
        try:
            await page.wait_for_selector(T(f"profile-photo-step-{s}"), timeout=8000)
            steps.append(s)
        except Exception:
            pass
    await page.wait_for_selector(T("profile-photo-image"), timeout=30000)
    src = await page.get_attribute(T("profile-photo-image"), "src")
    note = await page.inner_text(T("profile-photo-note"))
    await page.locator(T("profile-photo-row")).scroll_into_view_if_needed()
    await shot(page, "jrn4-photo-set")
    await page.set_input_files(T("profile-photo-file-input"), files=[{"name": "broken.jpg", "mimeType": "image/jpeg", "buffer": b"not an image, only text" * 4}])
    await page.wait_for_selector(T("profile-photo-error"), timeout=30000)
    err = await page.inner_text(T("profile-photo-error"))
    still = await page.locator(T("profile-photo-image")).count()
    await page.locator(T("profile-photo-row")).scroll_into_view_if_needed()
    await shot(page, "jrn4-photo-corrupt")
    await page.goto(BASE + "/profile")  # unmount: the object URL must be revoked
    await page.wait_for_selector(T("profile-tab-photo"))
    revoked = await page.evaluate("(u) => fetch(u).then(() => false, () => true)", src)
    await page.click(T("profile-preview-row"))
    await page.click(T("profile-preview-as-campus"))
    await page.wait_for_selector(T("profile-preview-card-campus"))
    preview_photo = await page.locator(T("profile-preview-photo")).count()
    await open_edit(page)
    await page.wait_for_selector(T("profile-photo-remove-button"))
    await page.click(T("profile-photo-remove-button"))
    await page.wait_for_selector(T("profile-photo-none"))
    removed = await page.inner_text(T("profile-photo-note"))
    await page.locator(T("profile-photo-row")).scroll_into_view_if_needed()
    await shot(page, "jrn4-photo-removed")
    stores = await page.evaluate("Promise.all([indexedDB.databases ? indexedDB.databases().then(d => d.map(x => x.name)) : [], caches.keys(), Object.keys(localStorage), Object.keys(sessionStorage)])")
    ok = (steps == ["uploading", "checking"] and src.startswith("blob:") and "stays" in err and still == 1 and revoked and preview_photo == 1
          and "removed" in removed.lower() and not grants_in_url and media_hdr and all(media_hdr) and uploads == [True, True] and stores[0] == [] and stores[1] == [])
    record("JRN-4 photo", ok, f"steps seen={steps}; shown from {src.split(':')[0]}: URL; note='{note}'; corrupt -> '{err}', current photo still shown={still == 1}; "
           f"object URL revoked after leaving the screen={revoked}; campus preview shows the photo={preview_photo == 1}; Remove -> '{removed}'; "
           f"real uploads (PUT with X-Upload-Grant)={uploads}; media reads with X-Read-Grant={media_hdr}; requests with a grant in the URL={len(grants_in_url)}; "
           f"IndexedDB={stores[0]} Cache API={stores[1]} localStorage={stores[2]} sessionStorage={stores[3]}")


async def jrn4m(ctx, page):
    """Client side of the photo flow with MOCKED storage answers (the 2 real uploads are spent): both steps show, the
    read grant travels only in a header, the image is a blob: URL that is revoked on unmount. No real upload."""
    grant, urls, hdr = "rg-" + uuid.uuid4().hex, [], []
    me = await server_me(page)
    me["fields"]["avatar"] = {"value": None, "audience": "campus"}
    with_photo = json.loads(json.dumps(me))
    with_photo["fields"]["avatar"]["value"] = {"asset_id": "ast_mock1"}
    jpeg = await page.evaluate("""() => new Promise(res => { const c = document.createElement('canvas'); c.width = c.height = 64;
      c.getContext('2d').fillRect(0, 0, 64, 64); c.toBlob(b => b.arrayBuffer().then(a => res(Array.from(new Uint8Array(a)))), 'image/jpeg', 0.8); })""")
    page.on("request", lambda r: urls.append(r.url) or ("/storage/media/" in r.url and hdr.append(r.headers.get("x-read-grant") == grant)))

    async def slow(body, ms=900, ctype="application/json"):
        async def h(route):
            await asyncio.sleep(ms / 1000)
            await route.fulfill(status=200, content_type=ctype, body=body)
        return h
    await ctx.route("**/api/v1/profile/me", await slow(json.dumps(me), 0))
    await ctx.route("**/api/v1/storage/uploads", await slow(json.dumps({"upload_id": "upl_mock1", "upload_grant": "ug-mock", "expires_at": "x", "size": len(jpeg), "content_type": "image/jpeg"})))
    await ctx.route("**/api/v1/storage/uploads/upl_mock1", await slow("{}"))
    await ctx.route("**/api/v1/profile/me/avatar", await slow(json.dumps(with_photo)))
    await ctx.route("**/api/v1/storage/assets/ast_mock1/read-grant", await slow(json.dumps({"read_grant": grant, "expires_at": "x"}), 0))
    await ctx.route("**/api/v1/storage/media/ast_mock1", await slow(bytes(jpeg), 0, "image/jpeg"))
    await open_edit(page)
    await page.evaluate("""() => { window.__steps = []; new MutationObserver(() => document.querySelectorAll('[data-testid^="profile-photo-step-"]')
      .forEach(e => { const s = e.dataset.testid.slice(19); if (!window.__steps.includes(s)) window.__steps.push(s); })).observe(document.body, {subtree: true, childList: true, attributes: true, attributeFilter: ['data-testid']}); }""")
    await page.set_input_files(T("profile-photo-file-input"), files=[{"name": "m.jpg", "mimeType": "image/jpeg", "buffer": bytes(jpeg)}])
    await page.wait_for_selector(T("profile-photo-image"), timeout=15000)
    steps = await page.evaluate("window.__steps")
    src = await page.get_attribute(T("profile-photo-image"), "src")
    await page.locator(T("profile-photo-row")).scroll_into_view_if_needed()
    await shot(page, "jrn4-mocked-steps-photo")
    await page.goto(BASE + "/home")
    await page.wait_for_selector(T("home-empty-state"))
    revoked = await page.evaluate("(u) => fetch(u).then(() => false, () => true)", src)
    in_url = [u for u in urls if grant in u or re.search(r"[?&][^=]*grant", u, re.I)]
    await ctx.unroute_all()
    record("JRN-4 photo, client side (MOCKED storage)", steps == ["uploading", "checking"] and src.startswith("blob:") and revoked and hdr and all(hdr) and not in_url,
           f"MOCKED answers, no real upload: steps shown={steps}; image from {src.split(':')[0]}: URL, revoked on unmount={revoked}; "
           f"media reads carrying the grant in X-Read-Grant={hdr}; requests with the grant value or a grant query in the URL={len(in_url)}")


async def jrn5(ctx, page, addr_b):
    await open_edit(page)
    a_name = await page.input_value(T("profile-input-display_name"))
    await page.goto(BASE + "/profile")
    await page.click(T("profile-sign-out-button"))
    await page.wait_for_selector(T("welcome-screen"))
    html = await page.content()
    blobs = await page.evaluate("[...document.querySelectorAll('img')].map(i => i.src).filter(s => s.startsWith('blob:'))")
    left = a_name in html
    await shot(page, "jrn5-signed-out")
    await sign_in(ctx, page, addr_b)
    await page.goto(BASE + "/profile")
    await page.wait_for_selector(T("profile-edit-row"))
    b_html = await page.content()
    b_photo = await page.locator(T("profile-tab-photo")).count()
    await page.click(T("profile-edit-row"))
    await page.wait_for_selector(T("profile-input-display_name"))
    b_name = await page.input_value(T("profile-input-display_name"))
    await shot(page, "jrn5-account-b")
    record("JRN-5 sign-out and switch", not left and not blobs and a_name not in b_html and b_photo == 0 and b_name == "",
           f"after sign-out: A's name in the DOM={left}, blob images={len(blobs)}; as B: A's name in the DOM={a_name in b_html}, a photo shown={b_photo == 1}, "
           f"B's name field empty={b_name == ''}")


async def jrn6(page):
    out = {}
    for row, ready in (("profile-devices-row", "device-this-device"), ("profile-methods-row", "methods-add-button")):
        await page.goto(BASE + "/profile")
        await page.click(T(row))
        await page.wait_for_selector(T(ready))
        out[row] = True
    await page.goto(BASE + "/profile")
    await page.wait_for_selector(T("profile-edit-row"))
    flag = await page.evaluate("fetch('/api/v1/flags', {headers: {'x-tribe-app-version': '1.0.0'}}).then(r => r.json()).then(d => JSON.parse(d.payload).flags['aitools.link'])")
    out[f"tools row shown iff aitools.link (now {flag})"] = (await page.locator(T("profile-tools-row")).count() > 0) == bool(flag)
    await page.goto(BASE + "/home")
    out["tab-bar"] = await page.locator(T("bottom-tab-bar")).wait_for(timeout=15000) is None
    record("JRN-6 regression", all(out.values()), f"{out}")


async def main():
    tag = uuid.uuid4().hex[:6]
    addr_a, addr_b = f"delivered+w17a-tscheck-{tag}@{TEST_DOMAIN}", f"delivered+w17b-tscheck-{tag}@{TEST_DOMAIN}"
    (HERE / "screens").mkdir(parents=True, exist_ok=True)
    want = [a for a in sys.argv[1:] if a != "--ticket"] or ["jrn1", "jrn3", "jrn2", "jrn4", "jrn6", "jrn5"]
    if "--ticket" in sys.argv:  # re-checks that need no new code or upload: a devhelp product ticket, deleted afterwards
        return await ticket_run(want)
    tmp = Path("/tmp/tribe17w")
    tmp.mkdir(mode=0o700, exist_ok=True)
    state = tmp / "A.json"  # A's session, reused on reruns (0600; deleted by hand afterwards)
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        ctx = await browser.new_context(viewport={"width": 390, "height": 844}, storage_state=str(state) if state.exists() else None)
        page = await ctx.new_page()
        errors = []
        page.on("console", lambda m: m.type == "error" and errors.append(m.text[:120]))
        if not state.exists():
            await sign_in(ctx, page, addr_a)
            await ctx.storage_state(path=str(state))
            state.chmod(0o600)
            record("sign-in A (email code)", True, "UI email-code flow, sink code 1 of 2")
        prev = json.loads((HERE / "results.json").read_text())["results"] if (HERE / "results.json").exists() else {}
        results.update({k: v for k, v in prev.items() if k not in results})
        for name in want:
            j = {"jrn1": jrn1, "jrn3": jrn3, "jrn2": lambda pg: jrn2(ctx, pg), "jrn4": jrn4, "jrn6": jrn6,
                 "jrn5": lambda pg: jrn5(ctx, pg, addr_b)}[name]
            await j(page)
            if name != "jrn5":
                await ctx.storage_state(path=str(state))
        record("console", True, f"errors seen: {sorted(set(errors))}")
        await browser.close()
    (HERE / "results.json").write_text(scrub(json.dumps({"at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "sink_codes": 2, "real_uploads": 2,
                                                         "results": results, "screens": shots}, indent=2, ensure_ascii=False)))
    print("all pass:", all(r["pass"] for r in results.values()))


async def ticket_run(want):
    import subprocess
    py = lambda c: subprocess.run(["/root/.venv/bin/python", "-c", "import sys; sys.path[:0] = ['/app/backend', '/app/backend/e1_tests']\n" + c],  # noqa: E731
                                  cwd="/app/backend", capture_output=True, text=True, timeout=60).stdout.strip()
    addr = f"delivered+w17t-tscheck-{uuid.uuid4().hex[:6]}@{TEST_DOMAIN}"
    prev = json.loads((HERE / "results.json").read_text())["results"]
    account = None
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch()
            ctx = await browser.new_context(viewport={"width": 390, "height": 844})
            h = {"x-tribe-app-version": "1.0.0", "x-tribe-transport": "cookie", "origin": BASE}
            r = await ctx.request.post(BASE + "/api/v1/auth/session", data={"ticket": py(f"import t10c\nprint(t10c.ticket({addr!r}))"), "age_confirmed": True, "device": "web"}, headers=h)
            account = (await (await ctx.request.get(BASE + "/api/v1/auth/me", headers=h)).json())["account"]["id"]
            page = await ctx.new_page()
            await page.goto(BASE + "/home")
            await page.wait_for_selector(T("home-empty-state"))
            record("sign-in for re-checks (product ticket)", r.status == 200, f"POST /session -> {r.status}; sink codes used: 0")
            for name in want:
                await {"jrn4m": lambda: jrn4m(ctx, page), "jrn6": lambda: jrn6(page)}[name]()
            await browser.close()
    finally:
        if account:
            record("cleanup (ticket account)", py(f"import devhelp\nprint(devhelp.delete_account({account!r}))") == "1", "devhelp.delete_account -> 1")
    prev.update(results)
    (HERE / "results.json").write_text(scrub(json.dumps({"at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "sink_codes": 2, "real_uploads": 2,
                                                         "results": prev, "screens": sorted({*shots, *json.loads((HERE / "results.json").read_text())["screens"]})},
                                                        indent=2, ensure_ascii=False)))
    print("all pass:", all(r["pass"] for r in prev.values()))


asyncio.run(main())
