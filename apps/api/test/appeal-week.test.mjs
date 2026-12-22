// VD-707.06: an open appeal wakes a person on day 5 of its 7, and its end names the reason and the way to the committee.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { appealed, judged, noticesOf, settled } from "../../../db/test/appeal-kit.ts";
import { served } from "../../../db/test/safety-api.ts";
import { shift } from "../../../db/test/safety-worker.ts";

const world = await served("week");
const { db } = world;
after(world.close);
const LINK = "https://gac.gov.in";
/** @param {string[]} lines @returns {string[]} */
const rung = (lines) =>
  lines
    .filter((l) => l.includes('"appeal_due"'))
    .map((l) => String(JSON.parse(l).appeal))
    .sort();

/** The thirtieth day from now, in words. @param {string} locale */
const last = (locale) =>
  new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "Asia/Kolkata" }).format(
    Date.now() + 30 * 86_400_000,
  );
/** The one notice about an end: its rule, the committee and the last day, in both languages.
 * @param {import("../../../db/test/safety-kit.ts").Person} owner @param {string} kind */
async function told(owner, kind) {
  const ends = (await noticesOf(world, owner)).filter((n) => n.kind !== "removed");
  assert.deepEqual(
    ends.map((n) => [n.kind, n.rule, n.link]),
    [[kind, "violence", LINK]],
  );
  const words = { en: ["violence", LINK, last("en-IN")], hi: ["हिंसा", LINK, last("hi-IN")] };
  for (const [language, parts] of Object.entries(words)) {
    const text = JSON.stringify(ends[0]?.[language]);
    for (const part of parts) assert.ok(text.includes(part), `${part} in ${text}`);
  }
}

test("twenty open appeals ring on day 5, once each; twenty ends name the reason, the committee and its last day in both languages", async () => {
  const all = [];
  for (let i = 0; i < 20; i++) {
    const { owner } = await judged(db);
    all.push({ owner, id: await appealed(world, owner, "removed") });
  }
  const ids = all.map((a) => a.id).sort();
  assert.deepEqual(rung(await shift(db, 4.99).round()), [], "not before day 5");
  assert.deepEqual(rung(await shift(db, 5.01).round()), ids);
  assert.deepEqual(rung(await shift(db, 5.02).round()), [], "and only once");
  const higher = { outcome: "rated", rating: "UA16", descriptors: ["violence"] };
  for (const [i, { owner, id }] of all.entries()) {
    await settled(world, id, i % 2 === 0 ? { outcome: "upheld" } : higher);
    await told(owner, i % 2 === 0 ? "appeal_refused" : "appeal_rated");
  }
  assert.deepEqual(rung(await shift(db, 6).round()), [], "what is decided is quiet");
});
