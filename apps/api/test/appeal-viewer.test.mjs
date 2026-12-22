// VD-707.11: a viewer whose comment, public name or right to comment was taken away reads why and may ask another person once.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { appeal, noticesOf, settled } from "../../../db/test/appeal-kit.ts";
import { edgeEnv } from "../../../db/test/edge-lab.ts";
import { decide } from "../../../db/test/removal-kit.ts";
import { served } from "../../../db/test/safety-api.ts";
import { named, owned, rowsOf } from "../../../db/test/safety-kit.ts";

const world = await served("viewer", {
  ...(await edgeEnv("cloudfront")),
  RATE_LIMIT_PER_MIN: "100000",
});
const { db, call } = world;
after(world.close);

/** @typedef {import("../../../db/test/safety-kit.ts").Person} Person */
/** Somebody who only watches and has chosen a public name; the account and its channel row. @param {string} name */
async function viewer(name) {
  const who = await db.person();
  const handle = `v${who.id.replaceAll("-", "").slice(0, 20)}`;
  const made = await call("POST /me/channel", { handle, name }, who);
  assert.equal(made.status, 201, JSON.stringify(made.body));
  return { who, name: String(made.body.id) };
}
/** @param {string} episode @param {Person} who @param {string} text */
const says = (episode, who, text) => {
  const id = randomUUID();
  return call(`POST /episodes/${episode}/comments`, { id, text }, who).then((answer) => ({
    id,
    status: answer.status,
  }));
};
/** What everyone reads below an episode, once a second has made the page anew. @param {string} episode */
async function read(episode) {
  await new Promise((done) => setTimeout(done, 1_300));
  return rowsOf((await call(`GET /public/episodes/${episode}/comments?order=newest`)).body.items);
}
/** Taken away by a decision of this person. @param {[kind: string, id: string]} what @param {object} [more] */
async function taken([kind, id], more = {}) {
  const by = await db.staff("reviewer");
  const c = await db.report(id, "harassment", { kind });
  const done = await decide(call, [by, c.id], more);
  assert.equal(done.status, 200, JSON.stringify(done.body));
  return by;
}
/** The words of each notice in both languages. */
const WORDS = {
  comment: [
    /we removed your comment\. Reason: harassment/u,
    /आपकी टिप्पणी को हटा दिया। कारण: उत्पीड़न/u,
  ],
  name: [
    /we removed your public name\. Reason: harassment/u,
    /आपके सार्वजनिक नाम को हटा दिया। कारण: उत्पीड़न/u,
  ],
  right: [
    /you cannot comment for now\. Reason: harassment/u,
    /अभी आप टिप्पणी नहीं कर सकते। कारण: उत्पीड़न/u,
  ],
};

/** The notice in both languages, then one appeal: not by the first reviewer, and won. @param {Person} who
 * @param {{ notice: import("../../../db/test/safety-kit.ts").Row, words: RegExp[], first: { token: string } }} what */
async function wins(who, { notice, words, first }) {
  for (const [i, language] of ["en", "hi"].entries())
    assert.match(JSON.stringify(notice[language]), words[i] ?? /-/u);
  const sent = await appeal(world, who, notice);
  assert.equal(sent.status, 201);
  assert.equal((await appeal(world, who, notice)).status, 409, "one appeal");
  const [id, result] = [String(sent.body.id), { outcome: "overturned" }];
  const own = await call(`POST /staff/appeals/${id}/decide`, result, first);
  assert.deepEqual([own.status, own.body.code], [403, "SAME_REVIEWER"]);
  await settled(world, id, result);
}

test("comment, name and right taken away: three notices in two languages, one appeal each for another person, and a won one gives it back", async () => {
  const [{ d }, mine, other] = [await owned(db), await viewer("Asha"), await viewer("Ravi")];
  await named(db, d);
  const episode = String(d.episodes[0]);
  await says(episode, other.who, "the first word");
  const { id } = await says(episode, mine.who, "the word in between");
  await says(episode, other.who, "the last word");
  const before = await read(episode);
  assert.deepEqual(
    before.map((c) => c.text),
    ["the last word", "the word in between", "the first word"],
  );
  const watches = async () => {
    const page = await call(`GET /public/dramas/${d.id}`, null, mine.who);
    assert.match(JSON.stringify(page.body.episodes), /"play":\{/u);
  };

  const comment = await taken(["comment", id]);
  const right = await taken(["comment", id], { only: { kind: "acts", acts: ["comment"] } });
  const name = await taken(["channel", mine.name]);
  await watches();
  assert.equal((await read(episode)).length, 2);
  assert.equal((await says(episode, mine.who, "and one more")).status, 403);
  const inbox = rowsOf((await call("GET /me/inbox", null, mine.who)).body.items);
  assert.deepEqual(
    inbox.map((e) => e.kind),
    ["decision", "decision", "decision"],
  );
  const [third = {}, second = {}, first = {}] = await noticesOf(world, mine.who);
  await wins(mine.who, { notice: third, words: WORDS.name, first: name });
  await wins(mine.who, { notice: second, words: WORDS.right, first: right });
  assert.equal((await says(episode, other.who, "somebody else")).status, 200);
  await wins(mine.who, { notice: first, words: WORDS.comment, first: comment });
  await watches();
  const [last, ...rest] = await read(episode);
  assert.equal(last?.text, "somebody else");
  assert.deepEqual(rest, before, "the same words, name, time and place");
  assert.equal((await says(episode, mine.who, "and one more")).status, 200, "at once");
});
