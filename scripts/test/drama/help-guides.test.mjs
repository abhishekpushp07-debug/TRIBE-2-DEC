// VD-624.01, VD-624.02: the Studio's 25 guides, as files and as a creator with a refused upload sees them in a browser.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { GUIDES, guideOf, REASONS } from "@tribe/policy";
import { firstOf, HELP, LANGUAGES, openSite, strain } from "./help-site.ts";

/** Letters of the page's own language: a Hindi page is not an English one in another folder. */
const OWN = { en: /^[\p{Script=Latin}\p{Script=Common}]+$/u, hi: /\p{Script=Devanagari}/u };
const PICTURE = /<img src="([^"]+)" width="640" height="360" alt="([^"]+)">/gu;
/** @param {string} html */
const wordsOf = (html) => {
  const body = html.slice(html.indexOf("<main>"), html.indexOf("</main>"));
  const spoken = [...body.matchAll(PICTURE)].map(([, , alt]) => alt).join(" ");
  return `${body.replaceAll(/<[^>]+>/gu, " ")} ${spoken}`.trim().split(/\s+/u).length;
};
/** One guide against the list; what comes back are its title and its words. @param {"en" | "hi"} language @param {string} guide */
function look(language, guide) {
  const html = readFileSync(join(HELP, language, `${guide}.html`), "utf8");
  assert.ok(html.includes(`<html lang="${language}">`), guide);
  const words = wordsOf(html);
  assert.ok(words > 100 && words < 450, `${language}/${guide} has ${String(words)} words`);
  const pictures = [...html.matchAll(PICTURE)];
  assert.ok(pictures.length > 0, `${language}/${guide} has no picture`);
  for (const [, source, spoken] of pictures) {
    assert.ok(existsSync(join(HELP, language, String(source))), source);
    assert.match(String(spoken), OWN[language]);
    assert.ok(String(spoken).length > 40, `${language}/${guide}: ${String(spoken)}`);
  }
  return { title: /<h1>([^<]+)<\/h1>/u.exec(html)?.[1], words };
}

test("the 25 guides of the list stand there in Hindi and in English, each under 450 words and with a picture that has a spoken text", () => {
  const seen = LANGUAGES.flatMap((language) => {
    const files = readdirSync(join(HELP, language)).filter((file) => file !== "index.html");
    assert.deepEqual(files.toSorted(), GUIDES.map((guide) => `${guide}.html`).toSorted());
    return GUIDES.map((guide) => look(language, guide));
  });
  assert.equal(new Set(seen.map(({ title }) => title)).size, 50);
  const longest = Math.max(...seen.map(({ words }) => words));
  console.log(
    `50 guides, the longest with its spoken text and all its fixes has ${String(longest)} words`,
  );
});

test("each reason opens its own guide in both languages, and the fix is the first line on the glass; without a reason there is none", async (t) => {
  const { page, url } = await openSite(t);
  for (const language of LANGUAGES) {
    for (const code of REASONS) {
      const guide = String(guideOf(code));
      await page.goto(`${url}${language}/${guide}.html#${code}`);
      const first = await firstOf(page);
      assert.ok(first, `${language}/${guide}.html is empty`);
      assert.equal(first.id, code, `${language}/${guide}.html#${code} begins with something else`);
      assert.match(first.text, OWN[language]);
      assert.ok(first.text.length > 30, `${language} ${code}: ${first.text}`);
      assert.ok(first.top >= 0 && first.top < 200, `${code} begins ${String(first.top)} px down`);
    }
    for (const guide of GUIDES) {
      await page.goto(`${url}${language}/${guide}.html`);
      const first = await firstOf(page);
      assert.equal(first?.tag, "h1", `${language}/${guide}`);
      assert.equal(await page.locator(".fix:visible").count(), 0);
    }
  }
  assert.ok(REASONS.length >= 75, String(REASONS.length));
});

test("at 200% letters on a narrow phone no guide breaks a word or runs over the edge", async (t) => {
  const { page, url } = await openSite(t);
  for (const language of LANGUAGES)
    for (const guide of GUIDES) {
      const code = REASONS.find((reason) => guideOf(reason) === guide) ?? "";
      await page.goto(`${url}${language}/${guide}.html#${code}`);
      assert.deepEqual(await strain(page, 200), { broken: [], wider: 0 }, `${language}/${guide}`);
    }
});

test("a screen reader hears the fix, the title, the text, the picture's words and then the parts, each language in its own voice", async (t) => {
  const { page, url } = await openSite(t);
  for (const language of LANGUAGES) {
    const other = language === "en" ? "hi" : "en";
    for (const guide of GUIDES) {
      const code = REASONS.find((reason) => guideOf(reason) === guide);
      await page.goto(`${url}${language}/${guide}.html${code === undefined ? "" : `#${code}`}`);
      assert.equal(await page.locator("html").getAttribute("lang"), language);
      const heard = (await page.locator("main").ariaSnapshot()).split("\n").slice(1);
      const parts = heard.filter((line) => /^ {2}- /u.test(line));
      const first = code === undefined ? [] : ["paragraph"];
      const order = parts.map((line) => /\w+/u.exec(line)?.[0]).slice(0, first.length + 5);
      assert.deepEqual(order, [...first, "heading", "paragraph", "img", "heading", "list"], guide);
      assert.match(parts[first.length] ?? "", /\[level=1\]$/u);
      assert.match(parts[first.length + 2] ?? "", /img ".{40,}"/u);
      const link = page.locator(`nav a[lang="${other}"]`);
      await link.click();
      assert.ok(page.url().endsWith(`/${other}/${guide}.html`), page.url());
    }
  }
});
