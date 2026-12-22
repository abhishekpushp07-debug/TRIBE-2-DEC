// VD-120.05 (plan 07): whatever a creator writes into a title, the page behind a sent link shows it as text. Read in a browser,
// without the page's own rule against scripts, so that only its text stands between a title and the reader.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { after, test } from "node:test";
import { chromium } from "playwright";
import { creator, openApi, released } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

let api = "";
const { s, call, close } = await openApi("titles", async (env) => {
  const started = await startApi(env);
  api = started.url;
  return started;
});
after(close);
const { account: as } = await creator(s, call);

const HOSTILE = [
  "<script>window.hit=1</script>",
  "</title><script>window.hit=1</script>",
  '"><script>window.hit=1</script>',
  "'><img src=x onerror=window.hit=1>",
  '<img src=x onerror="window.hit=1">',
  "<svg onload=window.hit=1>",
  '"><svg/onload=window.hit=1>',
  '" onmouseover="window.hit=1" x="',
  "' onfocus='window.hit=1' autofocus='",
  "</h1></body><script>window.hit=1</script>",
  "<!--<script>window.hit=1</script>",
  "--><script>window.hit=1</script><!--",
  "<![CDATA[<script>window.hit=1</script>]]>",
  "&lt;script&gt;window.hit=1&lt;/script&gt;",
  "&#60;script&#62;window.hit=1&#60;/script&#62;",
  "&quot;&gt;&lt;b&gt; &amp;amp; &nbsp",
  "javascript:window.hit=1",
  "{{constructor.constructor('window.hit=1')()}}",
  "`${window.hit=1}`",
  '<iframe srcdoc="<script>parent.hit=1</script>"></iframe>',
  '<meta http-equiv="refresh" content="0;url=https://elsewhere.example">',
  '<base href="https://elsewhere.example/">',
  "<style>*{display:none}</style>",
  "</textarea></noscript></template><script>window.hit=1</script>",
  "one line\nand another\r\n<script>window.hit=1</script>",
  'a tab\tand\u2028other\u2029ends"\n>',
  "👩‍👩‍👧‍👦 घर 🇮🇳 🔥 <3 & </3",
  'رنگ <b>اور</b> "روشنی" & خواب',
  "\u202Egpj.exe\u202C \u200F<i>'",
  "<\"'>&".repeat(24),
];

/** A drama that says this in its title, its text and its episode; its code and the episode's. @param {string} title */
async function links(title) {
  const { id } = await released(s, call, [as, 1]);
  await s.seed("update app.dramas set title = $2, synopsis = $2 where id = $1", [id, title]);
  await s.seed("update app.episodes set title = $2 where drama_id = $1", [id, title]);
  const codes = await s.seed(
    "select code from app.share_codes where drama_id = $1 order by episode_id nulls first",
    [id],
  );
  return codes.map((row) => `${api}/api/v1/public/preview/${row.code}`);
}

/** Every element of the page with the names of its attributes, as the browser understood it. */
const TREE = `[...document.querySelectorAll("*")].map((e) => [e.tagName, ...e.getAttributeNames()].join(" ")).join("|")`;

test("VD-120.05 thirty hostile titles are shown as text: no script runs, no tag breaks, nothing is fetched", async (t) => {
  assert.equal(new Set(HOSTILE).size, 30);
  const installed = "/opt/pw-browsers/chromium"; // where the machine brings one along, it is another build than Playwright's own
  const browser = await chromium.launch(existsSync(installed) ? { executablePath: installed } : {});
  t.after(() => browser.close());
  const page = await (await browser.newContext({ bypassCSP: true })).newPage();
  /** @type {string[]} */
  const strange = [];
  page.on("dialog", (dialog) => strange.push(dialog.message()));
  page.on("request", (request) => {
    if (!request.url().startsWith(api)) strange.push(request.url());
  });
  /** @type {unknown[]} */
  const plain = [];
  for (const link of await links("Colour")) {
    await page.goto(link);
    plain.push(await page.evaluate(TREE));
  }
  assert.match(plain.join(""), /\|H1 dir\|P dir\|P dir/u);
  for (const title of HOSTILE) {
    const line = title.replaceAll(/\s+/gu, " ");
    const names = [line, `${line} · एपिसोड 1: ${line}`];
    for (const [i, link] of (await links(title)).entries()) {
      assert.equal((await page.goto(link))?.status(), 200);
      assert.equal(await page.evaluate("'hit' in window"), false, title);
      assert.equal(await page.evaluate(TREE), plain[i], title);
      assert.equal(await page.locator("h1").textContent(), line);
      assert.equal(await page.locator("h1").isVisible(), true);
      assert.equal(await page.title(), names[i]);
      const shared = page.locator('meta[property="og:title"]');
      assert.equal(await shared.getAttribute("content"), names[i]);
    }
  }
  assert.deepEqual(strange, []);
});
