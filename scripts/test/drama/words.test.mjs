// VD-102.03: while payments are closed, no text a viewer reads says that something can be bought.
import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { check, copyOf } from "./tree.ts";

const SCRIPT = "words-check.ts";
const ENGLISH = "apps/android/app/src/main/res/values/strings.xml";
const HINDI = "apps/android/app/src/main/res/values-hi/strings.xml";
const SCREEN = "apps/android/app/src/main/kotlin/dev/tribe/app/MainActivity.kt";
const TITLES = "packages/policy/src/index.ts";
const CONTRACT = "packages/contracts/openapi.json";
const API = "apps/api/src/main.ts";
const WORKER = "apps/worker/src/main.ts";
const DATABASE = "db/migrations/0017_catalogue.sql";
const WEB = "apps/web/public/index.html";
const ALL = [ENGLISH, HINDI, SCREEN, TITLES, CONTRACT, API, WORKER, DATABASE, WEB];
const FORBIDDEN =
  `Buy it, Purchases, Best price, Pay now, Already paid, Payments, Subscribe, Go Premium, Checkout, Ten rupees,
  ₹49, Rs. 49, Kharidein, Keemat dekhein, Sahi daam, Paise lagenge, Bhugtan karein, Rupaye, अभी ख़रीदें, कीमत देखें, भुगतान करें,
  सही दाम, दस रुपये, पैसे लगेंगे`.split(/,\s+/u);

test("VD-102.03 no Hindi or English text of the app, the API, the worker, the database, the contract or the web page says that something can be bought", () => {
  const { status, said } = check(SCRIPT);
  console.log(said.at(-1));
  assert.match(said[0] ?? "", /^words-check: 24 words, \d{2,} files, 0 found$/u);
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

test("VD-102.03 one planted word fails in every place that holds a text, wherever in the file it stands", (t) => {
  const { dir, edit } = copyOf(t, ALL);
  assert.equal(check(SCRIPT, dir).status, 0, "the copy itself is clean");
  /** @type {[string, string][]} */
  const plants = [
    [ENGLISH, '<string name="x">Pay to watch</string>'],
    [SCREEN, 'val label = "Buy now"'],
    [TITLES, 'export const X = { title: "Not in your purchase" };'],
    [API, 'export const NOTICE = { en: "Watch it", hi: "ड्रामा ख़रीदें" };'],
    [WORKER, "export const page = `<p>\n${day} checkout</p>`;"],
    [DATABASE, "insert into app.labels values ('Orders / ख़रीद');"],
    [WEB, '<input placeholder="Best price">'],
    [CONTRACT, '{ "example": "Buy the drama" }'],
  ];
  for (const [file, planted] of plants) {
    edit(file, (text) => `${text}\n${planted}\n`);
    const { status, said } = check(SCRIPT, dir);
    assert.equal(status, 1, file);
    assert.equal(said.length, 2, said.join("; "));
    assert.ok(said[0]?.startsWith(`${file}:`) === true, said[0]);
    edit(file);
  }
});

test("VD-102.03 a word that only looks like one, a comment and a value of the database pass", (t) => {
  const { dir, edit } = copyOf(t, ALL);
  edit(ENGLISH, (text) =>
    text.replace("Try again<", "Display the players of Mars, दामाद, prepaid by nobody, Bupa<"),
  );
  edit(API, (text) => `// Payments are closed.\n/* No price\n is paid. */\n${text}`);
  edit(DATABASE, (text) => `${text}\nselect 'purchase';\n`);
  edit(WEB, (text) => `<!-- no checkout\n yet -->${text}`);
  assert.deepEqual(check(SCRIPT, dir).said.length, 1);
  assert.equal(check(SCRIPT, dir).status, 0);
});

test("VD-102.03 a check that lost one of its places does not pass", (t) => {
  const { dir } = copyOf(t, ALL);
  rmSync(join(dir, HINDI));
  const { status, err } = check(SCRIPT, dir);
  const place = "apps/android/app/src/main/res/values-hi/*.xml";
  assert.deepEqual([status, err], [2, `words-check: nothing to read in ${place}`]);
});
