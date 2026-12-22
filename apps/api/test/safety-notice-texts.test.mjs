// VD-706.02: what a creator reads, in Hindi and in English, for each kind of decision.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { ACTS, Desk, noticesOf } from "../../../db/test/safety-acts.ts";
import { served } from "../../../db/test/safety-api.ts";
import { databaseClock, inIndia } from "../../../db/test/safety-clock.ts";

/** @type {import("../../../db/test/safety-clock.ts").DatabaseClock} */
let clock;
const world = await served("texts", {}, async (db) => {
  clock = await databaseClock(db);
});
after(world.close);
const { db } = world;

const RULES = {
  held: ["a private picture of a person", "किसी व्यक्ति की निजी तस्वीर"],
  removed: ["violence", "हिंसा"],
  frozen: ["our safety check", "हमारी सुरक्षा जाँच"],
  warning: ["violence", "हिंसा"],
  strike: ["violence", "हिंसा"],
  channel_ended: ["three strikes within 90 days", "90 दिनों में तीन स्ट्राइक"],
  labelled: ["AI-made content without its label", "बिना लेबल के AI से बनी सामग्री"],
  rated: ["a wrong age rating", "ग़लत आयु रेटिंग"],
};
/** Every text ends with one of these: what the creator can do now, or that nothing is to be done. */
const STEP = {
  en: /(appeal here before \d{1,2} [A-Z][a-z]+ \d{4}\. Another person decides within 7 days|We tell you here how it ends|Please read our rules[a-z ]*|You do not have to do anything|You can choose a higher rating, not a lower one|You can still watch)\.$/u,
  hi: /(\d{1,2} \p{L}\p{M}*[\p{L}\p{M}]* \d{4} से पहले यहीं अपील करें। 7 दिनों में कोई दूसरा व्यक्ति फ़ैसला करेगा|नतीजा आपको यहीं बताया जाएगा|हमारे नियम पढ़ें|आपको कुछ नहीं करना है|इससे नीची नहीं|आप देख सकते हैं)।$/u,
};

/** One text of a notice, whole and without a gap. @param {{ title: string, body: string }} said @param {RegExp} step @param {(string | undefined)[]} parts */
function whole({ title, body }, step, parts) {
  assert.ok(title.length > 3, title);
  for (const part of parts) assert.ok(body.includes(String(part)), `${String(part)}: ${body}`);
  assert.match(body, step);
  assert.doesNotMatch(title + body, /[{}]\w|\w_\w|undefined|null|NaN/, "no raw code");
}
test("eight kinds in two languages: 16 texts with the rule, the episode, the second, the date and the next step", async () => {
  await clock.set(inIndia("2027-03-05 12:00"));
  const desk = await Desk.open(world);
  let read = 0;
  for (const [kind, [en, hi]] of Object.entries(RULES)) {
    const { d, owner } = await desk.creator();
    await (
      await ACTS[kind]?.ready(desk, { ...d, owner: owner.id })
    )?.();
    const [n] = await noticesOf(world, owner, kind);
    /** @type {Record<"en" | "hi", { title: string, body: string }>} */
    const said = JSON.parse(JSON.stringify({ en: n?.en, hi: n?.hi }));
    whole(said.en, STEP.en, [en, "episode 3", "1:05", "5 March 2027"]);
    whole(said.hi, STEP.hi, [hi, "एपिसोड 3", "1:05", "5 मार्च 2027"]);
    read += 2;
    const all = JSON.stringify(n);
    assert.doesNotMatch(all, /marker/i, "nothing of a reporter");
    const tickets = await db.admin("select receipt from app.reports");
    assert.ok(tickets.length > 0 && tickets.every((r) => !all.includes(String(r.receipt))));
  }
  assert.equal(read, 16);
});

test("the last day of an appeal stands in the text of a removal, by the calendar of India", async () => {
  await clock.set(inIndia("2027-03-05 23:59"));
  const people = await Desk.open(world);
  const { d, owner } = await people.creator();
  await (
    await people.judged(String(d.episodes[0]), "hate", { decision: "remove" })
  )();
  const [n] = await noticesOf(world, owner, "removed");
  assert.match(JSON.stringify(n?.en), /appeal here before 4 March 2028/);
  assert.match(JSON.stringify(n?.hi), /4 मार्च 2028 से पहले यहीं अपील करें/);
});
