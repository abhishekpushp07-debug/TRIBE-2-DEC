// VD-717.05 on the web: the rules for a guest in two languages, with the server gone, and again in airplane mode.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { texts } from "../../../db/test/rule-texts.ts";
import { served } from "../../../db/test/safety-api.ts";
import { browser, built, site } from "../../../db/test/web-lab.ts";

/** @type {import("../../../db/test/safety-api.ts").Served} */
let api;
/** @type {import("../../../db/test/web-lab.ts").Site} */
let web;
/** @type {import("playwright").Browser} */
let chrome;
before(async () => {
  const { folder, said } = built();
  assert.equal(said, "", "the pages compile");
  api = await served("rulesweb");
  web = await site(folder, api.api.url);
  chrome = await browser();
  const admin = await api.db.staff("admin");
  for (const [scope, mark] of [
    ["community"],
    ["community", "\n\nNew."],
    ["creator"],
    ["privacy"],
  ]) {
    const made = await api.call("POST /staff/rules", texts(String(scope), mark), admin);
    assert.equal(made.status, 201);
  }
});
after(async () => {
  await chrome.close();
  await web.close();
  await api.close();
});
/** A phone's browser that nobody signed in to. @param {string} locale */
async function guest(locale) {
  const phone = await chrome.newContext({ locale, viewport: { width: 360, height: 740 } });
  const page = await phone.newPage();
  /** @type {string[]} */
  const faults = [];
  page.on("pageerror", (error) => faults.push(error.message));
  page.on("console", (line) => line.type() === "error" && faults.push(line.text()));
  return { phone, page, faults };
}
const RULES = "/legal/rules.html";
const heading = (/** @type {string} */ text) => ({ name: text, exact: true });

test("VD-717.05 a guest reads the rules in Hindi and in English, with their date and the older editions", async () => {
  const { page, faults } = await guest("hi-IN");
  const answer = await page.goto(web.url + RULES);
  assert.equal(answer?.status(), 200);
  await page.getByRole("heading", heading("समुदाय के नियम")).waitFor();
  assert.equal(await page.getByRole("heading", heading("Community rules")).count(), 0);
  await page.getByRole("button", { name: "English" }).click();
  await page.getByRole("heading", heading("Community rules")).waitFor();
  await page.getByRole("heading", heading("Creator terms")).waitFor();
  await page.getByRole("heading", heading("Privacy notice")).waitFor();
  const today = new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" });
  const current = page.getByText(`Edition 2, ${today.format(new Date())}`);
  assert.ok((await current.count()) >= 1, "number and date stand at the text");
  assert.match(await page.locator("main").innerText(), /\nNew\.\n/u);
  await page.getByRole("link", { name: /^Community rules, edition 1/u }).click();
  await page.getByText("This is an older edition").waitFor();
  assert.doesNotMatch(await page.locator("main").innerText(), /\nNew\.\n/u);
  assert.deepEqual(faults, []);
});

test("VD-717.05 the notice names a language that is not ready in one line and shows it in English", async () => {
  const { page, faults } = await guest("en-IN");
  await page.goto(web.url + RULES);
  const languages = page.getByRole("combobox");
  await languages.waitFor();
  assert.equal(await languages.locator("option").count(), 23);
  await languages.selectOption("ta");
  await page.getByText("This notice is not ready in Tamil yet").waitFor();
  assert.deepEqual(faults, []);
});

test("VD-717.04 a link with the name of a code or a paragraph opens that paragraph", async () => {
  const { page } = await guest("en-IN");
  for (const name of ["CHANNEL_PAUSED", "strikes"]) {
    await page.goto("about:blank");
    await page.goto(`${web.url}${RULES}#${name}`);
    const strikes = page.locator("#strikes");
    await strikes.waitFor();
    const top = () => strikes.evaluate((it) => it.getBoundingClientRect().top);
    while ((await top()) > 200) await page.waitForTimeout(50);
    assert.ok((await top()) >= 0, name);
  }
});

test("VD-717.05 after one read the page opens in airplane mode, and at 200% text nothing is cut off", async () => {
  const { phone, page } = await guest("hi-IN");
  await page.goto(web.url + RULES);
  await page.getByRole("heading", heading("समुदाय के नियम")).waitFor();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await phone.setOffline(true);
  await page.goto("about:blank");
  await page.goto(web.url + RULES);
  await page.getByRole("heading", heading("समुदाय के नियम")).waitFor();
  await page.getByText("यह सूचना अभी हिंदी में तैयार नहीं है").waitFor();
  const cut = await page.locator("html").evaluate((root) => {
    root.style.fontSize = "200%";
    return [root, ...root.querySelectorAll("body, body *")]
      .filter((at) => at.scrollWidth > at.clientWidth + 1 && at.clientWidth > 0)
      .map((at) => `${at.tagName} ${at.textContent.slice(0, 40)}`);
  });
  assert.deepEqual(cut, [], "no word leaves the screen");
});
