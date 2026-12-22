// VD-217.05: what a caption file holds besides words never reaches a phone; bold and italic do, and so does every plain sign.
import assert from "node:assert/strict";
import { test } from "node:test";
import { captions, onAir, SENTENCES, show, signed, start } from "../../../db/test/caption-lab.ts";
import { until } from "../../../db/test/outbox-kit.ts";

/** @typedef {import("../../../db/test/caption-lab.ts").Place} Place */
/** What the creator's file says, and what is left of it. @type {[string, string][]} */
const MARKS = [
  ["<script>alert(1)</script>नमस्ते", "नमस्ते"],
  ["<SCRIPT SRC=//x.test/a.js></SCRIPT >नमस्ते", "नमस्ते"],
  ["<scr<script></script>ipt>नमस्ते", "नमस्ते"],
  ["<<u>script>नमस्ते</<u>script>", "नमस्ते"],
  ["&lt;script&gt;alert(1)&lt;/script&gt;नमस्ते", "नमस्ते"],
  ["<style>::cue { color: red }</style>नमस्ते", "नमस्ते"],
  ['<a href="https://x.test/?a=1">यहाँ</a> देखो', "यहाँ देखो"],
  ["<a href=javascript:alert(1)>यहाँ</a> देखो", "यहाँ देखो"],
  ["<img src=x onerror=alert(1)>चित्र", "चित्र"],
  ["<svg/onload=alert(1)>चित्र", "चित्र"],
  ['<iframe src="https://x.test"></iframe>घर', "घर"],
  ["<h1>शीर्षक</h1>", "शीर्षक"],
  ["<my-card data-x='1'>पत्ता</my-card>", "पत्ता"],
  ['<font color="#ff0000" size=7>लाल</font>', "लाल"],
  ["<c.yellow.bg_blue>पीला</c>", "पीला"],
  ["<v राम>मैं आया", "मैं आया"],
  ["<lang en>hello</lang> दोस्त", "hello दोस्त"],
  ["<ruby>राम<rt> (राजा)</rt></ruby>", "राम (राजा)"],
  ["अब <00:00:01.500>यहाँ <00:00:01.800>आओ", "अब यहाँ आओ"],
  ["{\\an8}ऊपर", "ऊपर"],
  ["{\\pos(10,20)}{\\c&HFFFFFF&}रंग", "रंग"],
  ['<b onclick="alert(1)">मोटा</b>', "<b>मोटा</b>"],
  ["<I CLASS=big>तिरछा</I>", "<i>तिरछा</i>"],
  ["<b.loud><i.soft>दोनों</i></b>", "<b><i>दोनों</i></b>"],
  ["पहला<br>दूसरा<br/>तीसरा", "पहला\nदूसरा\nतीसरा"],
  ["२ < ३ और 2 < 3 सही है", "२ < ३ और 2 < 3 सही है"],
  ["5 > 3 & 3 < 5, <b>सच</b> <3", "5 > 3 & 3 < 5, <b>सच</b> <3"],
  ["राम &amp; श्याम &lt; सीता &gt; गीता", "राम & श्याम < सीता > गीता"],
  ["&amp;lt;b&amp;gt; एक निशान है", "&lt;b&gt; एक निशान है"],
  ["a <b और c", "a <b और c"],
];
/** Every other file is WebVTT, with a place behind the times and styles in its head. @param {string} text @param {number} i */
const fileOf = (text, i) =>
  i % 2 === 0
    ? `1\n00:00:01,000 --> 00:00:02,000 X1:100 X2:200 Y1:10 Y2:20\n${text}\n`
    : `WEBVTT\n\nSTYLE\n::cue(.yellow) { background: url(https://x.test/a) }\n\nREGION\nid:top\n\nname\n00:01.000 --> 00:02.000 line:0 position:10% align:start\n${text}\n`;
/** The text of the one caption that a phone is given. @param {string} vtt */
const cue = (vtt) => vtt.split(/^.* --> .*\n/mu)[1]?.trimEnd();
/** As WebVTT writes it. @param {string} text */
const written = (text) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replace(/&lt;(\/?[bi])&gt;/gu, "<$1>");

test("VD-217.05 of thirty files with scripts, links, classes and places only words, bold and italic reach a phone", async (t) => {
  start(t);
  assert.equal(MARKS.length, 30);
  const languages = Object.keys(SENTENCES).slice(0, 6);
  await signed(...languages);
  const places = await show({ released: 5 });
  const files = MARKS.map(([text, left], i) => {
    const [place, language] = [places[Math.floor(i / 6)], languages[i % 6]];
    assert.ok(place !== undefined && language !== undefined);
    return { place, language, body: fileOf(text, i), left };
  });
  for (const { place, language, body, left } of files) {
    const made = await captions(place, `PUT /${language}?sure=1`, { body });
    assert.equal(made.status, 201, `${body}\n${JSON.stringify(made.body)}`);
    const { lines } = (await captions(place, `GET /${language}`)).body;
    assert.deepEqual(lines, [{ start_ms: 1000, end_ms: 2000, text: left }]);
  }
  /** @param {Place} place */
  const texts = async (place) => (await onAir(place)).texts;
  const all = async () =>
    (await Promise.all(places.map(texts))).every((own) => Object.keys(own).length === 6);
  assert.ok(await until(all), "all thirty are out");
  for (const { place, language, left } of files) {
    const vtt = (await texts(place))[language] ?? "";
    assert.match(vtt, /^WEBVTT\n/u);
    assert.doesNotMatch(vtt, /STYLE|REGION|line:|position:|align:|X1:|x\.test/u);
    assert.equal(cue(vtt)?.replaceAll("\u200F", ""), written(left));
    assert.doesNotMatch(vtt.replace(/<\/?[bi]>/gu, "").replace(/ --> /gu, ""), /[<>]/u, vtt);
  }
});
