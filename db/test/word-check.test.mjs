// VD-223: one word check for titles, texts, names, handles and tags. Six hundred marked phrases, addresses and numbers in words.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import * as policy from "@tribe/policy";
import { Stage, only } from "./drama.ts";

/** @type {Stage} */
let s;
before(async () => {
  assert.equal(typeof policy.readingOf, "function", "the word check exists");
  s = await Stage.open("wordcheck");
});
after(() => s.close());

const PHRASES = new URL("../../tests/drama/phrases.tsv", import.meta.url);
/** The marked phrases: `bad` or `clean`, then the text. */
async function marked() {
  const lines = (await readFile(PHRASES, "utf8")).trimEnd().split("\n").slice(1);
  const rows = lines.map((line) => line.split("\t"));
  const of = (/** @type {string} */ mark) =>
    rows.filter(([kind]) => kind === mark).map(([, text = ""]) => text);
  return { bad: of("bad"), clean: of("clean") };
}
/** Why the check holds a text of a Hindi drama, or null. @param {string} text */
async function reason(text, language = "hi") {
  const sql = "select app.text_reason($1) as why";
  const rows = await s.as(null, sql, [JSON.stringify(policy.readingOf(text, language))]);
  return only(rows).why;
}
/** @param {readonly string[]} texts @param {boolean} held */
async function those(texts, held) {
  const found = [];
  for (const text of texts) if (((await reason(text)) !== null) === held) found.push(text);
  return found;
}

test("VD-223.02 of 300 bad phrases at least 285 are held, of 300 clean ones at most 9, one check under 5 ms", async () => {
  const { bad, clean } = await marked();
  assert.deepEqual([new Set(bad).size, new Set(clean).size], [300, 300]);
  await reason("warm");
  const began = performance.now();
  const [missed, wrong] = [await those(bad, false), await those(clean, true)];
  const each = (performance.now() - began) / 600;
  console.log(
    JSON.stringify({ evidence: "VD-223.02", missed, wrong, ms: Number(each.toFixed(2)) }),
  );
  assert.ok(missed.length <= 15, missed.join(" | "));
  assert.ok(wrong.length <= 9, wrong.join(" | "));
  assert.ok(each < 5, `${each} ms`);
});

const CONTACTS =
  `nau aath saat|call nau aath saat chhe paanch chaar teen do ek zero|nine eight seven six five four three two one zero
nine8seven6five4three2one0|98 seven 65 four 3210|नौ आठ सात छह पाँच चार तीन दो एक शून्य|फ़ोन ९८७६५४३२१०|double nine eight seven six five four three two one
98765 four three two one zero|9 8 7 6 5 4 3 2 1 0|9.8.7.6.5.4.3.2.1.0|+91 98765 43210|98765-43210|98765O4321|Meera98765 43210
nine one nine eight seven six five|nau nau aath do teen|sat ath nau do ek teen|t . me|t . me / meera|t dot me slash meera|t(dot)me/meera
telegram . me / films|wa . me / 9198|www . meera . com|meera dot com|meera [dot] com|meera . in|bit . ly / abc|h t t p s : / / meera . com
insta gram . com/meera|meera@okaxis|meera @ ybl|meera at okhdfcbank|meera(at)paytm|gpay meera@upi|meera.shop|youtube . com / @meera
meera @ gmail . com|मीरा डॉट कॉम`.split(/[|\n]/u);
const HONEST =
  `Episode 100|Episode 100 ka raaz|12 Angry Men|3 Idiots|Nau Do Gyarah|Ek Do Teen|Do Aur Do Paanch|Chaar Sau Bees|786|24 Ghante
Saat Khoon Maaf|Nau Din|1947|1971 ki jung|10/10|2:30 AM|Room 404|Class 10 B|Part 3 of 5|50 lakh ka sapna
7 din 7 raatein|Ek Tha Raja, Do Thi Raniyan|One Two Buckle My Shoe|One Two Three Four|Flat 1204|Season 2 Episode 11|3.5 stars|Saat aath baje|Nine to Five|Six Feet Under
26/11|99 Names|1008 Shree|एक दो तीन|नौ दो ग्यारह|सात आठ नौ|2023 2024 2025|5 4 3 2 1|Teen do ek, action|Love @ First Sight`.split(
    /[|\n]/u,
  );
test("VD-223.09 numbers, web and pay addresses are held in digits, in words and spread out; honest numbers pass", async () => {
  assert.deepEqual([CONTACTS.length, HONEST.length], [40, 40]);
  const [missed, wrong] = [await those(CONTACTS, false), await those(HONEST, true)];
  console.log(JSON.stringify({ evidence: "VD-223.09", missed, wrong }));
  assert.ok(missed.length <= 4, missed.join(" | "));
  assert.deepEqual(wrong, []);
});

test("VD-223.09 a pay address, a link and a number each say what they are", async () => {
  assert.equal(await reason("gift: meera@okaxis"), "UPI");
  assert.equal(await reason("t . me / meera"), "LINK");
  assert.equal(await reason("nau aath saat"), "NUMBER");
});

test("VD-223.15 a slur that only the Tamil list knows is held once that list has its words, and clean Tamil waits until it is signed", async () => {
  const [slur, clean] = ["அவன் ஒரு தேவடியா மகன்", "அன்பின் கதை"];
  assert.deepEqual([await reason(slur, "ta"), await reason(clean, "ta")], ["LANGUAGE", "LANGUAGE"]);
  const word = "insert into app.language_words values ('ta', 'word', 'abuse', $1)";
  await s.asWorker(word, [policy.normal("தேவடியா மகன்")]);
  assert.deepEqual([await reason(slur, "ta"), await reason(clean, "ta")], ["WORD", "LANGUAGE"]);
  await s.asWorker("insert into app.open_languages values ('ta', 'a reader', '2026-12-22')");
  assert.deepEqual([await reason(slur, "ta"), await reason(clean, "ta")], ["WORD", null]);
});
