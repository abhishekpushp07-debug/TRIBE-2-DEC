// VD-102.03: while payments are closed, no text a viewer reads says that something can be bought.
import assert from "node:assert/strict";
import { test } from "node:test";
import { check, copyOf } from "./tree.ts";

const SCRIPT = "words-check.ts";
const ENGLISH = "apps/android/app/src/main/res/values/strings.xml";
const HINDI = "apps/android/app/src/main/res/values-hi/strings.xml";
const API = "packages/policy/src/index.ts";
const CONTRACT = "packages/contracts/openapi.json";
const WEB = "apps/web/public/index.html";
const ALL = [ENGLISH, HINDI, API, CONTRACT, WEB];
const FORBIDDEN =
  `Buy it, Purchases, Best price, Pay now, Already paid, Payments, Subscribe, Go Premium, Checkout, Ten rupees,
  ₹49, Rs. 49, Kharidein, Keemat dekhein, Sahi daam, Paise lagenge, Bhugtan karein, Rupaye, अभी ख़रीदें, कीमत देखें, भुगतान करें,
  सही दाम, दस रुपये, पैसे लगेंगे`.split(/,\s+/u);

test("VD-102.03 no text of the app, the API, the contract or the web page says that something can be bought", () => {
  const { status, said } = check(SCRIPT);
  console.log(said.at(-1));
  assert.match(said[0] ?? "", /^words-check: 24 words, \d{3,} texts, 0 found$/u);
  assert.equal(status, 0);
});

test("VD-102.03 each of the 24 words is found, in English, in Hindi and in Hindi written in Latin letters", (t) => {
  assert.equal(FORBIDDEN.length, 24);
  const { dir, edit } = copyOf(t, ALL);
  const lines = FORBIDDEN.map((text, i) => `<string name="x${i}">${text}</string>`);
  edit(HINDI, () => ["<resources>", ...lines, "</resources>"].join("\n"));
  const { status, said } = check(SCRIPT, dir);
  assert.equal(status, 1);
  const found = said.slice(0, -1).map((line) => line.split(": ")[0]);
  assert.deepEqual(
    found,
    FORBIDDEN.map((_, i) => `${HINDI}:${i + 2}`),
  );
});

test("VD-102.03 one planted word in each place fails, and a word that only looks like one passes", (t) => {
  const { dir, edit } = copyOf(t, ALL);
  /** @type {[string, string, string][]} */
  const plants = [
    [ENGLISH, "Try again<", "Pay to watch<"],
    [API, 'title: "Not found"', 'title: "Not in your purchase"'],
    [CONTRACT, '"info": {', '"info": { "example": "Buy the drama",'],
    [WEB, "</body>", "<p>Checkout</p></body>"],
  ];
  for (const [file, was, planted] of plants) {
    edit(file, (text) => text.replace(was, planted));
    const { status, said } = check(SCRIPT, dir);
    assert.equal(status, 1, file);
    assert.ok(said[0]?.startsWith(`${file}:`) === true, said[0]);
    edit(file);
  }
  const near = "Display the players of Mars, दामाद, prepaid by nobody, Bupa";
  edit(ENGLISH, (text) => text.replace("Try again<", `${near}<`));
  assert.equal(check(SCRIPT, dir).status, 0);
});

test("VD-102.03 a check that found no text to read does not pass", (t) => {
  const { dir, edit } = copyOf(t, ALL);
  edit(HINDI, () => "<resources/>");
  const { status, err } = check(SCRIPT, dir);
  assert.deepEqual([status, err], [2, `words-check: no text in ${HINDI}`]);
});
