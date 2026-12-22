// VD-217: what happens to a creator's caption file at the door: read whole, or refused with one line and one reason.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  captions,
  scene,
  SENTENCES,
  srt,
  talk,
  told,
  tracks,
  vtt,
} from "../../../db/test/caption-lab.ts";
import { rowsOf } from "../../../db/test/drama-lab.ts";

/** @typedef {import("../../../db/test/caption-lab.ts").Place} Place */
/** @param {Place} place @param {string} language */
const linesOf = async (place, language) =>
  (await captions(place, `GET /${language}`)).body.lines ?? [];
/** How many versions there are. @param {Place} place @returns {Promise<number>} */
const kept = async ({ episode }) =>
  (await rowsOf("select from app.caption_versions where episode_id = $1", [episode])).length;

test("VD-217.01 two files for each of 14 languages are taken, every line and every time to the millisecond", async () => {
  const [one, two] = [await scene(), await scene()];
  for (const language of Object.keys(SENTENCES)) {
    const lines = talk(language);
    for (const [place, file] of /** @type {const} */ ([
      [one, srt(lines)],
      [two, vtt(lines)],
    ])) {
      const made = await captions(place, `PUT /${language}`, { body: file });
      assert.deepEqual(told(made), [201, "unchecked"], language);
      assert.deepEqual(await linesOf(place, language), lines);
    }
  }
  assert.equal((await kept(one)) + (await kept(two)), 28);
  const named = (await tracks(one)).map((track) => track.language);
  assert.deepEqual(named.toSorted(), Object.keys(SENTENCES).toSorted());
});

test("VD-217.01 what real files hold besides captions is read past: numbers out of order, names, notes, styles, short times", async () => {
  const file = `WEBVTT - made by hand
Kind: captions
Language: hi

STYLE
::cue { color: lime }

NOTE a word
for the editor

opening
00:01.000 --> 00:02.500 line:0 position:20% align:start
पहली पंक्ति
और दूसरी

7
01:00:03.000 --> 01:00:04.000
तीसरी
`;
  const place = await scene({ durationMs: 7_200_000 });
  assert.equal((await captions(place, "PUT /hi", { body: file })).status, 201);
  assert.deepEqual(await linesOf(place, "hi"), [
    { start_ms: 1000, end_ms: 2500, text: "पहली पंक्ति\nऔर दूसरी" },
    { start_ms: 3_603_000, end_ms: 3_604_000, text: "तीसरी" },
  ]);
});

const marked = {
  utf16le: (/** @type {string} */ text) => Buffer.from(`\uFEFF${text}`, "utf16le"),
  utf16be: (/** @type {string} */ text) => Buffer.from(`\uFEFF${text}`, "utf16le").swap16(),
  "a hidden mark and Windows line ends": (/** @type {string} */ text) =>
    Buffer.from(`\uFEFF${text.replaceAll("\n", "\r\n")}`),
  "old line ends": (/** @type {string} */ text) => Buffer.from(text.replaceAll("\n", "\r")),
};
const HINDI = srt(talk("hi", 10));
const UTF32 = Buffer.concat(
  Array.from(`\uFEFF${HINDI}`, (letter) => {
    const four = Buffer.alloc(4);
    four.writeUInt32LE(letter.codePointAt(0) ?? 0);
    return four;
  }),
);
/** The same with the four bytes of each letter the other way round. */
const UTF32_TURNED = Buffer.concat(
  Array.from({ length: UTF32.length / 4 }, (_, i) =>
    Buffer.from(UTF32.subarray(i * 4, i * 4 + 4)).swap32(),
  ),
);
const NOT_UTF8 = {
  "UTF-16 without its mark": Buffer.from(HINDI, "utf16le"),
  "the other UTF-16 without its mark": Buffer.from(HINDI, "utf16le").swap16(),
  "UTF-32": UTF32,
  "the other UTF-32": UTF32_TURNED,
  "Windows letters of Europe": Buffer.from(
    srt([{ start_ms: 0, end_ms: 900, text: "café" }]),
    "latin1",
  ),
  "the old Indian code": Buffer.concat([
    Buffer.from("1\n00:00:01,000 --> 00:00:02,000\n"),
    Buffer.from([0xc6, 0xcc, 0xd7, 0xe8, 0xc2, 0xe1]),
  ]),
  "a Japanese code": Buffer.concat([
    Buffer.from("1\n00:00:01,000 --> 00:00:02,000\n"),
    Buffer.from([0x82, 0xb1, 0x82, 0xf1]),
  ]),
  "half a letter": Buffer.concat([Buffer.from(HINDI).subarray(0, 60), Buffer.from("\n")]),
  "letters lost before": HINDI.replace("नमस्ते", "नम\uFFFDस्ते"),
  "question marks for letters": HINDI.replace(/[\p{L}\p{M}]/gu, "?"),
};

test("VD-217.04 twenty files in odd letter codes are read letter for letter", async () => {
  const places = [await scene(), await scene(), await scene(), await scene()];
  for (const language of ["hi", "ta", "ur", "bn", "en"]) {
    const lines = talk(language, 10);
    for (const [i, [name, write]] of Object.entries(marked).entries()) {
      const place = places[i];
      assert.ok(place);
      const made = await captions(place, `PUT /${language}`, { body: write(srt(lines)) });
      assert.deepEqual(told(made), [201, "unchecked"], `${language} ${name}`);
      const read = await linesOf(place, language);
      assert.deepEqual(read, lines, `${language} ${name}`);
      assert.doesNotMatch(JSON.stringify(read), /[?\uFFFD]/u);
    }
  }
});

test("VD-217.04 ten files in an unknown letter code are refused and not guessed", async () => {
  const place = await scene();
  for (const [name, body] of Object.entries(NOT_UTF8)) {
    const { status, body: said } = await captions(place, "PUT /hi", { body });
    assert.deepEqual([status, said.code, said.reason], [400, "CAPTIONS_BROKEN", "NOT_UTF8"], name);
    assert.ok(Number.isInteger(said.line), name);
  }
  assert.equal(Object.keys(NOT_UTF8).length, 10);
  assert.equal(await kept(place), 0);
});

const HINDI_IN_LATIN = talk("en", 10).map((line) => ({
  ...line,
  text: "namaste, aaj baarish hogi",
}));

test("VD-217.07 letters that do not fit the chosen language are asked about before anything is saved", async () => {
  const place = await scene();
  const tamil = srt(talk("ta", 10));
  const asked = await captions(place, "PUT /hi", { body: tamil });
  assert.deepEqual([asked.status, asked.body.code], [409, "LANGUAGE_DOUBT"]);
  assert.deepEqual(asked.body.fits, ["ta"]);
  const latin = await captions(place, "PUT /hi", { body: srt(HINDI_IN_LATIN) });
  assert.deepEqual([latin.status, latin.body.code], [409, "LANGUAGE_DOUBT"]);
  assert.deepEqual(latin.body.fits, ["en"]);
  assert.equal(await kept(place), 0);
  assert.deepEqual(told(await captions(place, "PUT /hi", { body: HINDI })), [201, "unchecked"]);
  const other = await scene();
  const sure = await captions(other, "PUT /hi?sure=1", { body: srt(HINDI_IN_LATIN) });
  assert.deepEqual([...told(sure), sure.body.language], [201, "unchecked", "hi"]);
  // A drama full of English words is still a Hindi one.
  const mixed = talk("hi", 10).map((line) => ({ ...line, text: `${line.text} OK, sorry` }));
  assert.equal((await captions(await scene(), "PUT /hi", { body: srt(mixed) })).status, 201);
});
