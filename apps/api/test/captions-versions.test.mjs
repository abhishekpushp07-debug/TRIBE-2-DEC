// VD-217: the captions of one language after the first file: mended, brought back, saved by two at once, taken away.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  captions,
  scene,
  settled,
  srt,
  start,
  talk,
  told,
  tracks,
} from "../../../db/test/caption-lab.ts";

/** @typedef {import("../../../db/test/caption-lab.ts").Place} Place */
/** @typedef {{ version: number, state: string, at: string, by: string | null }} Version */
const FIRST = talk("hi");
/** @param {Place} place @param {number} match @param {object} body */
const mend = (place, match, body) => captions(place, "PATCH /hi", { match, body });
/** An episode with a first Hindi file. */
async function subtitled() {
  const place = await scene();
  assert.equal((await captions(place, "PUT /hi", { body: srt(FIRST) })).status, 200);
  return place;
}

test("VD-217.10 line 12 is mended and version 1 comes back: three versions with date and person", async (t) => {
  start(t);
  const place = await subtitled();
  await settled(place);
  const to = { text: "यह <b>नई</b> पंक्ति है", start_ms: 22_200, end_ms: 23_700 };
  const mended = FIRST.with(11, to);
  const second = await mend(place, 1, { lines: [{ number: 12, ...to }] });
  assert.deepEqual([...told(second), second.body.version], [200, "unchecked", 2]);
  const now = await settled(place);
  assert.deepEqual([now.live, now.lines], [2, mended]);
  const back = await mend(place, 2, { version: 1 });
  assert.deepEqual([...told(back), back.body.version], [200, "unchecked", 3]);
  const { live, lines, versions } = await settled(place);
  assert.deepEqual([live, lines], [3, FIRST]);
  assert.deepEqual(
    versions.map((/** @type {Version} */ { version, state, by }) => [version, state, by]),
    [3, 2, 1].map((version) => [version, "passed", "Test"]),
  );
  for (const { at } of versions) assert.ok(Math.abs(Date.now() - Date.parse(at)) < 60_000, at);
  const { body: older } = await captions(place, "GET /hi?version=2");
  assert.deepEqual([older.version, older.lines], [3, mended]);
});

test("VD-217.10 a mend that would break the captions is refused with the number of the line, and nothing is saved", async () => {
  const place = await subtitled();
  /** @type {[string, number, object][]} */
  const wrong = [
    ["OVERLAP", 12, { number: 12, start_ms: 21_000 }],
    ["OVERLAP", 13, { number: 12, end_ms: 26_000 }],
    ["ENDS_BEFORE_START", 12, { number: 12, end_ms: 22_137 }],
    ["PAST_END", 40, { number: 40, end_ms: 95_000 }],
    ["NO_TEXT", 12, { number: 12, text: "<i> </i>" }],
    ["LINE_TOO_LONG", 12, { number: 12, text: "अ".repeat(1001) }],
    ["NO_LINE", 41, { number: 41, text: "और" }],
  ];
  for (const [reason, caption, line] of wrong) {
    const { status, body } = await mend(place, 1, { lines: [line] });
    const said = [status, body.code, body.reason, body.caption];
    assert.deepEqual(said, [400, "CAPTIONS_BROKEN", reason, caption]);
  }
  assert.deepEqual(told(await mend(place, 1, { version: 7 })), [404, "NOT_FOUND"]);
  const { body } = await captions(place, "GET /hi");
  assert.deepEqual([body.version, body.lines], [1, FIRST]);
});

test("VD-217.11 of two saves on version 3 one is taken and the other is given the newer text, ten times", async () => {
  const place = await subtitled();
  for (const number of [2, 3]) await mend(place, number - 1, { lines: [{ number, text: "हाँ" }] });
  for (let version = 3; version < 13; version++) {
    const both = await Promise.all(
      ["राम", "सीता"].map((name, i) =>
        mend(place, version, { lines: [{ number: 20 + i, text: `${name} ${version}` }] }),
      ),
    );
    const [won, lost] = both.toSorted((a, b) => a.status - b.status);
    assert.deepEqual([won?.status, lost?.status, lost?.body.code], [200, 412, "REVISION_CHANGED"]);
    const { body } = await captions(place, "GET /hi");
    assert.deepEqual([body.version, lost?.body.version], [version + 1, version + 1]);
    assert.deepEqual(lost?.body.lines, body.lines, "the newer text comes with the refusal");
  }
});

test("VD-217.11 a second track of a language is refused, and a call that comes twice changes nothing twice", async () => {
  const place = await subtitled();
  const second = await captions(place, "PUT /hi", { body: srt(talk("hi", 5)) });
  assert.deepEqual([...told(second), second.body.version], [409, "TRACK_EXISTS", 1]);
  const again = await captions(place, "PUT /hi", { body: srt(FIRST) });
  assert.deepEqual(
    [again.status, again.body.version],
    [200, 1],
    "the answer was lost, not the file",
  );
  const line = { lines: [{ number: 5, text: "दो बार" }] };
  assert.equal((await mend(place, 1, line)).body.version, 2);
  const repeat = await mend(place, 1, line);
  assert.deepEqual([repeat.status, repeat.body.version], [200, 2]);
  const next = await captions(place, "PUT /hi", { body: srt(talk("hi", 6)), match: 2 });
  assert.deepEqual([next.status, next.body.version], [200, 3]);
});

test("VD-217.11 a removed track is gone from the list, and a new file of its language starts again", async (t) => {
  start(t);
  const place = await subtitled();
  await captions(place, "PUT /en", { body: srt(talk("en")) });
  assert.equal((await captions(place, "DELETE /hi")).status, 428);
  assert.equal((await captions(place, "DELETE /hi", { match: 9 })).status, 412);
  assert.equal((await captions(place, "DELETE /hi", { match: 1 })).status, 200);
  await settled(place, "en");
  const left = await tracks(place);
  assert.deepEqual(
    left.map(({ language, version, state, live }) => [language, version, state, live]),
    [["en", 1, "passed", 1]],
  );
  /** @type {[string, object][]} */
  const calls = [
    ["GET /hi", {}],
    ["DELETE /hi", { match: 1 }],
    ["PATCH /hi", { match: 1, body: { version: 1 } }],
  ];
  for (const [line, how] of calls) {
    assert.deepEqual(told(await captions(place, line, how)), [404, "NOT_FOUND"], line);
  }
  const fresh = await captions(place, "PUT /hi", { body: srt(FIRST) });
  assert.deepEqual([fresh.status, fresh.body.version], [200, 3]);
  const { live, versions } = await settled(place);
  assert.equal(live, 3);
  assert.deepEqual(
    versions.map((/** @type {Version} */ { state }) => state),
    ["passed", "removed", "passed"],
  );
});
