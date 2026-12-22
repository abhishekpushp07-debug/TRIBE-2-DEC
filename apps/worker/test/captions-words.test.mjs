// VD-217.06: the word check stands before every caption that anybody but the creator could see, also when it is broken.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  captions,
  onAir,
  scene,
  seconds,
  settled,
  srt,
  start,
  talk,
} from "../../../db/test/caption-lab.ts";
import { admin, rowOf } from "../../../db/test/drama-lab.ts";
import { until } from "../../../db/test/outbox-kit.ts";

/** @typedef {import("../../../db/test/caption-lab.ts").Place} Place */
const CLEAN = talk("hi");
const ABUSE = CLEAN.map((line, i) => (i === 16 ? { ...line, text: "अबे <b>हरा</b>मी, रुक" } : line));
/** @param {Place} place */
const menu = async (place) => Object.keys((await onAir(place)).texts);
/** @param {Place} place @param {string} language @param {object} how */
async function put(place, language, how) {
  const { status } = await captions(place, `PUT /${language}`, how);
  assert.ok(status < 300, `${status}`);
}

test("VD-217.06 one abusive line of forty holds the file and is named; the same file without it is public", async (t) => {
  start(t);
  const place = await scene();
  await put(place, "hi", { body: srt(ABUSE) });
  const held = await settled(place);
  assert.deepEqual([held.state, held.held_lines, held.live], ["held", [17], null]);
  // Another track goes out, so the playlist was written after the first one was held.
  await put(place, "en", { body: srt(talk("en")) });
  await seconds(place, ({ texts }) => "en" in texts);
  assert.deepEqual(await menu(place), ["en"]);
  await put(place, "hi", { body: srt(CLEAN), match: 1 });
  await seconds(place, ({ texts }) => "hi" in texts);
  const passed = await settled(place);
  assert.deepEqual([passed.state, passed.held_lines, passed.live], ["passed", [], 2]);
  // A mend that brings the word in is held as well, and what is live stays.
  const lines = [{ number: 3, text: "हरामी" }];
  await captions(place, "PATCH /hi", { match: 2, body: { lines } });
  const again = await settled(place);
  assert.deepEqual([again.state, again.held_lines, again.live], ["held", [3], 2]);
  assert.match((await onAir(place)).texts.hi ?? "", new RegExp(CLEAN[2]?.text ?? "never", "u"));
});

test("VD-217.06 with the word check dead every file is held, a removal still goes out, and all is well when it is back", async (t) => {
  const run = start(t);
  const place = await scene();
  await put(place, "en", { body: srt(talk("en")) });
  await seconds(place, ({ texts }) => "en" in texts);
  await admin.query("alter function app.held_word(text, uuid) rename to held_word_gone");
  await put(place, "hi", { body: srt(CLEAN) });
  await put(place, "ur?sure=1", { body: srt(ABUSE) });
  await captions(place, "DELETE /en", { match: 1 });
  await seconds(place, ({ texts }) => !("en" in texts));
  const tries = () =>
    rowOf(
      "select max(attempts) as most from app.outbox_events where topic = 'captions.changed' and subject_id = $1 and state <> 'done'",
      [place.episode],
    );
  assert.ok(await until(async () => (await tries()).most > 2), "it was tried again and again");
  assert.deepEqual(await menu(place), []);
  assert.equal((await captions(place, "GET /hi")).body.state, "unchecked");
  await admin.query("alter function app.held_word_gone(text, uuid) rename to held_word");
  await seconds(place, ({ texts }) => "hi" in texts);
  const held = await settled(place, "ur");
  assert.deepEqual([held.state, held.held_lines], ["held", [17]]);
  assert.deepEqual(await menu(place), ["hi"]);
  assert.doesNotMatch(run.out(), /नमस्ते|हरामी/u, "no word of a creator in the log");
});
