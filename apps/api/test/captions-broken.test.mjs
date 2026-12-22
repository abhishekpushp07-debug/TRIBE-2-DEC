// VD-217: broken and oversized caption files: one row, one reason, at once, and nothing that is live moves.
import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateRawSync } from "node:zlib";
import { calm } from "../dist/test/harness.js";
import { api, captions, scene, settled, srt, start, talk } from "../../../db/test/caption-lab.ts";
import { rowsOf } from "../../../db/test/drama-lab.ts";

/** @typedef {import("../../../db/test/caption-lab.ts").Place} Place */
const MB = 1_048_576;
/** How many versions there are. @param {Place} place @returns {Promise<number>} */
const kept = async ({ episode }) =>
  (await rowsOf("select from app.caption_versions where episode_id = $1", [episode])).length;

const GOOD = srt(talk("hi", 10)).split("\n");
/** The good file with one of its rows changed; rows count from 1, four to a caption. @param {number} row @param {string[]} now */
const swap = (row, ...now) => GOOD.toSpliced(row - 1, 1, ...now).join("\n");
/** The good file with other times for caption 5. @param {string} times */
const timed = (times) => swap(18, times);
/** Its reason, the row to look at, and the file. @type {[string, number, string][]} */
const BROKEN = [
  ["EMPTY", 1, ""],
  ["EMPTY", 1, "\n \n\n"],
  ["EMPTY", 1, "WEBVTT\n"],
  ["EMPTY", 1, "WEBVTT\n\nNOTE nothing yet\n"],
  ["NOT_CAPTIONS", 1, "नमस्ते, यह एक चिट्ठी है।\nऔर कुछ नहीं।\n"],
  ["NOT_CAPTIONS", 1, '{"captions": [{"start": 1, "text": "नमस्ते"}]}'],
  ["NOT_CAPTIONS", 1, "{\\rtf1\\ansi नमस्ते}"],
  ["NOT_CAPTIONS", 1, "[Script Info]\nTitle: x\n\n[Events]\nDialogue: 0,0:00:01.00,0:00:02.00,x"],
  ["BAD_TIME", 18, timed("00:00:08 --> 00:00:09")],
  ["BAD_TIME", 18, timed("00:00:0a,137 --> 00:00:09,893")],
  ["BAD_TIME", 18, timed("00:61:08,137 --> 00:61:09,893")],
  ["BAD_TIME", 18, timed("00:00:75,137 --> 00:00:76,893")],
  ["BAD_TIME", 18, timed("00:00:08,137 -> 00:00:09,893")],
  ["BAD_TIME", 18, timed("00:00:08,137 00:00:09,893")],
  ["BAD_TIME", 18, timed("00:00:08,137 -->")],
  ["BAD_TIME", 18, timed("00:00:08:12 --> 00:00:09:20")],
  ["NO_TIME", 18, swap(18, "नमस्ते")],
  ["NO_TIME", 21, swap(20, "", "एक और बात", "")],
  ["NO_TIME", 17, GOOD.toSpliced(17, 2).join("\n")],
  ["NO_TIME", 1, `आरंभ\n\n${GOOD.join("\n")}`],
  ["ENDS_BEFORE_START", 18, timed("00:00:09,893 --> 00:00:08,137")],
  ["ENDS_BEFORE_START", 18, timed("00:00:08,137 --> 00:00:08,137")],
  ["ENDS_BEFORE_START", 18, timed("00:00:08,137 --> 00:00:08,136")],
  ["ENDS_BEFORE_START", 18, timed("01:00:08,137 --> 00:00:09,893")],
  ["OVERLAP", 18, timed("00:00:07,393 --> 00:00:09,893")],
  ["OVERLAP", 18, timed("00:00:07,792 --> 00:00:09,893")],
  ["OVERLAP", 18, timed("00:00:06,137 --> 00:00:07,893")],
  ["OVERLAP", 18, timed("00:00:00,000 --> 00:00:00,100")],
  ["OVERLAP", 22, timed("00:00:08,137 --> 00:00:10,900")],
  ["PAST_END", 38, swap(38, "00:01:29,000 --> 00:01:31,000")],
  ["PAST_END", 38, swap(38, "00:01:30,000 --> 00:01:30,050")],
  ["PAST_END", 38, swap(38, "00:02:00,000 --> 00:02:01,000")],
  ["PAST_END", 38, swap(38, "02:00:00,000 --> 02:00:01,000")],
  ["NO_TEXT", 18, swap(19)],
  ["NO_TEXT", 18, swap(19, "  \t ")],
  ["NO_TEXT", 18, swap(19, "<font color=red></font>")],
  ["NO_TEXT", 18, swap(19, "<script>alert(1)</script>")],
  ["NO_GAP", 21, GOOD.toSpliced(19, 1).join("\n")],
  ["NO_GAP", 2, "WEBVTT\n00:01.000 --> 00:02.000\nनमस्ते\n"],
  ["NO_GAP", 5, "WEBVTT\n\n00:01.000 --> 00:02.000\nनमस्ते\n00:03.000 --> 00:04.000\nफिर\n"],
];

test("VD-217.02 forty broken files are refused with the row and one reason, and the live captions stay", async (t) => {
  start(t);
  assert.equal(BROKEN.length, 40);
  const place = await scene();
  const live = talk("hi", 7);
  assert.equal((await captions(place, "PUT /hi", { body: srt(live) })).status, 201);
  for (const [reason, line, body] of BROKEN) {
    const refused = await captions(place, "PUT /hi", { body, match: 1 });
    const said = [refused.status, refused.body.code, refused.body.reason, refused.body.line];
    assert.deepEqual(said, [400, "CAPTIONS_BROKEN", reason, line], body.slice(0, 300));
  }
  const track = await settled(place);
  assert.deepEqual([track.version, track.live, track.lines], [1, 1, live]);
  assert.equal(await kept(place), 1);
});

const OVERLAP = "00:00:07,393 --> 00:00:09,893";
const UNREAD = "00:00:0x,137 --> 00:00:11,893";
const LONG = "न".repeat(1001);
/** The fault to name, its row, and rows of the good file that are wrong. @type {[string, number, Record<number, string>][]} */
const TWICE = [
  ["OVERLAP", 18, { 18: OVERLAP, 22: UNREAD }],
  ["BAD_TIME", 14, { 14: UNREAD, 18: OVERLAP }],
  ["LINE_TOO_LONG", 11, { 11: LONG, 14: UNREAD }],
  ["NO_TEXT", 6, { 7: " ", 11: LONG }],
];
test("VD-217.02 of several faults the first in the file is the one that is named", async () => {
  const place = await scene();
  for (const [reason, line, rows] of TWICE) {
    const file = GOOD.map((row, i) => rows[i + 1] ?? row).join("\n");
    const { body } = await captions(place, "PUT /hi", { body: file });
    assert.deepEqual([body.reason, body.line], [reason, line]);
  }
});

/** A zip as a computer makes one, cut in its middle. @param {string} text */
function cutZip(text) {
  const packed = deflateRawSync(Buffer.from(text));
  const head = Buffer.alloc(30);
  head.writeUInt32LE(0x04034b50);
  head.writeUInt16LE(8, 8);
  head.writeUInt32LE(packed.length, 18);
  head.writeUInt16LE(5, 26);
  const whole = Buffer.concat([head, Buffer.from("a.srt"), packed]);
  return whole.subarray(0, whole.length / 2);
}
const many = Array.from({ length: 5001 }, (_, i) => `00:00.000 --> 00:00.001\n${i}`);
/** What is wrong, the answer, and the file. @type {[string, (string | number | undefined)[], string | Buffer][]} */
const TOO_MUCH = [
  ["over 1 MB", [413, "UPLOAD_TOO_LARGE", undefined, MB], Buffer.alloc(MB + 1, "a")],
  [
    "over 5,000 lines",
    [400, "CAPTIONS_BROKEN", "TOO_MANY_LINES", 5000],
    srt(
      Array.from({ length: 5001 }, (_, i) => ({ start_ms: i * 10, end_ms: i * 10 + 9, text: "a" })),
    ),
  ],
  [
    "a line of 100,000 letters",
    [400, "CAPTIONS_BROKEN", "LINE_TOO_LONG", 1000],
    swap(19, "न".repeat(100_000)),
  ],
  ["a cut zip", [400, "CAPTIONS_BROKEN", "NOT_CAPTIONS", undefined], cutZip(many.join("\n\n"))],
];

test("VD-217.03 a file over 1 MB, over 5,000 lines or with a line of 100,000 letters is refused at once with its limit", async () => {
  const place = await scene();
  for (const [name, expected, body] of TOO_MUCH) {
    const from = performance.now();
    const refused = await captions(place, "PUT /hi", { body });
    const ms = performance.now() - from;
    const { code, reason, limit, max_bytes: most } = refused.body;
    assert.deepEqual([refused.status, code, reason, limit ?? most], expected, name);
    assert.ok(ms < 1000, `${name}: ${Math.round(ms)} ms`);
  }
  assert.equal(await kept(place), 0);
});

/** The slowest but one of a hundred of these calls. @param {number} count */
async function p99(count) {
  /** @type {number[]} */
  const times = [];
  for (let i = 0; i < count; i++) {
    const from = performance.now();
    await (await fetch(`${api.url}/api/health`)).arrayBuffer();
    times.push(performance.now() - from);
  }
  return times.sort((a, b) => a - b)[Math.floor(count * 0.99)] ?? Infinity;
}

test("VD-217.03 the other calls on that process keep their p99 while such files arrive", async (t) => {
  const place = await scene();
  await p99(200);
  const before = await p99(1000);
  const state = { on: true, sent: 0 };
  const flood = async () => {
    while (state.on) {
      const [, , body] = TOO_MUCH[state.sent++ % TOO_MUCH.length] ?? ["", [], ""];
      await captions(place, "PUT /hi", { body });
    }
  };
  const sender = flood();
  const during = await p99(1000);
  state.on = false;
  await sender;
  const told = `p99 ${before.toFixed(1)} ms alone, ${during.toFixed(1)} ms beside ${state.sent} such files`;
  t.diagnostic(told);
  if (calm(t)) assert.ok(during < before + 15, told);
});
