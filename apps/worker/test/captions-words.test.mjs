// VD-217.06: the word check stands before every caption that anybody but the creator could see, also when it is broken.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  captions,
  onAir,
  scene,
  seconds,
  settled,
  signed,
  srt,
  start,
  talk,
} from "../../../db/test/caption-lab.ts";
import { admin, asWorker, rowOf } from "../../../db/test/drama-lab.ts";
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
  await admin.query("alter function app.text_reason(jsonb) rename to text_reason_gone");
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
  await admin.query("alter function app.text_reason_gone(jsonb) rename to text_reason");
  await seconds(place, ({ texts }) => "hi" in texts);
  const held = await settled(place, "ur");
  assert.deepEqual([held.state, held.held_lines], ["held", [17]]);
  assert.deepEqual(await menu(place), ["hi"]);
  assert.doesNotMatch(run.out(), /नमस्ते|हरामी/u, "no word of a creator in the log");
});

test("VD-217.06 a language whose words nobody has signed waits, and its captions go out by themselves once it is open", async (t) => {
  start(t);
  const place = await scene();
  await put(place, "ta", { body: srt(talk("ta", 3)) });
  const waits = await settled(place, "ta");
  assert.deepEqual([waits.state, waits.held_lines, waits.live], ["waiting", [1, 2, 3], null]);
  await put(place, "hi", { body: srt(ABUSE) });
  assert.equal((await settled(place)).state, "held");
  assert.deepEqual(await menu(place), []);
  await signed("ta");
  await seconds(place, ({ texts }) => "ta" in texts);
  const { state, live } = await settled(place, "ta");
  assert.deepEqual([state, live], ["passed", 1]);
  assert.equal((await settled(place)).state, "held", "it was read again and holds the same word");
  await asWorker("delete from app.language_words where language = 'hi' and word like 'harami%'");
  await asWorker("delete from app.words where word like 'harami%' and owner_id is null");
  await seconds(place, ({ texts }) => "hi" in texts);
});
