// VD-110.13, VD-422.05, VD-822.02 (plan 07): what somebody chose on his phone goes to his account by being sent again after
// sign-in, and the account brings it to his next phone.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { FeedApp } from "./feed-app.ts";
import { Member, ask } from "./feed-member.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const app = await FeedApp.open("feed_choices_join", startApi, buildFeed);
after(() => app.close());
const CHOICES = "/api/v1/me/choices";
const SCREEN = "/api/v1/me/choices/screen";
const at = (/** @type {number} */ minutes) => new Date(Date.now() + minutes * 60_000).toISOString();
/** "hi en: crime": languages and genres. @type {(who: Member, words: string, minutes: number) => Promise<string[]>} */
const choose = async (who, words, minutes) => {
  const [languages, genres] = words.split(":").map((part) => part.split(" ").filter(Boolean));
  const said = { languages, genres: genres ?? [], chosen_at: at(minutes) };
  const { status, body, text } = await who.ask(`PUT ${CHOICES}`, said);
  assert.equal(status, 200, text);
  return body.languages;
};
/** @type {(who: Member) => Promise<string[]>} */
const chosen = async (who) => (await who.ask(`GET ${CHOICES}`)).body.languages;
/** @type {(who: Member, language: string | null, minutes: number) => Promise<any>} */
const show = async (who, language, minutes) => {
  const said = await who.ask(`PUT ${SCREEN}`, { language, chosen_at: at(minutes) });
  assert.equal(said.status, 200, said.text);
  return said.body;
};

test("VD-110.13 a guest's three languages stand whole over the two of his account, five can be chosen and a sixth is refused", async () => {
  const phone = await Member.join(app);
  assert.deepEqual(await choose(phone, "hi en", -600), ["hi", "en"], "the account knew two");
  assert.deepEqual(await choose(phone, "ta te ml", -5), ["ta", "te", "ml"]);
  assert.deepEqual(await choose(phone, "ta te ml", -5), ["ta", "te", "ml"], "sent twice");
  const five = ["ta", "te", "ml", "hi", "en"];
  assert.deepEqual(await choose(phone, five.join(" "), -4), five);
  const six = { languages: [...five, "bn"], genres: [], chosen_at: at(-3) };
  assert.equal((await phone.ask(`PUT ${CHOICES}`, six)).status, 400);
  assert.deepEqual(await chosen(phone), five);
});

test("VD-422.05 a change, a sign-in, a second phone and a second account: the newest change wins four times, and B has his own", async () => {
  const [a, b] = [await Member.join(app), await Member.join(app)];
  const other = await a.again();
  await choose(a, "hi: crime", -60);
  assert.deepEqual(await chosen(other), ["hi"], "a change on one phone is there on the next");
  await choose(other, "bn: youth", -30);
  assert.deepEqual(await chosen(a), ["bn"], "what was chosen before the sign-in was newer");
  assert.deepEqual(await choose(a, "en: comedy", -45), ["bn"], "an older one that came late");
  await choose(b, "ta: history", -1);
  assert.deepEqual(
    [await chosen(a), await chosen(other), await chosen(b)],
    [["bn"], ["bn"], ["ta"]],
  );
});

test("VD-822.02 the language of the app goes with the account to a second install, and the newest one stands", async () => {
  const a = await Member.join(app);
  const none = (await a.ask(`GET ${CHOICES}`)).body;
  assert.deepEqual([none.screen, none.screen_at, none.chosen_at], [null, null, null]);
  assert.equal((await show(a, "hi", -20)).screen, "hi");
  const next = await a.again();
  assert.equal((await next.ask(`GET ${CHOICES}`)).body.screen, "hi");
  assert.equal((await show(next, "en", -10)).screen, "en");
  assert.equal((await show(a, "hi", -15)).screen, "en", "the older one came late");
  const phone = await show(a, null, -5);
  assert.equal(phone.screen, null, "to follow the phone is a choice too");
  assert.notEqual(phone.screen_at, null);
  assert.equal((await show(next, "hi", 600)).screen, "hi");
  await new Promise((done) => setTimeout(done, 20));
  assert.equal((await show(a, "en", 0)).screen, "en", "a phone's fast clock holds nothing up");
});

test("VD-822.02 the language of the app and the languages to watch in never move each other", async () => {
  const a = await Member.join(app);
  await show(a, "hi", -1);
  assert.deepEqual(await choose(a, "ta: crime", -50), ["ta"], "older than the other choice");
  const { screen, languages, genres } = await show(a, "en", 0);
  assert.deepEqual([screen, languages, genres], ["en", ["ta"], ["crime"]]);
});

test("VD-822.02 a language the app has no words for is refused, and nobody without a session has any", async () => {
  const [a, b] = [await Member.join(app), await Member.join(app)];
  await show(a, "hi", 0);
  const chosen_at = at(0);
  for (const wrong of [
    { language: "ta", chosen_at },
    { language: "hi" },
    { chosen_at },
    { language: "hi", chosen_at, genres: [] },
  ])
    assert.equal((await a.ask(`PUT ${SCREEN}`, wrong)).status, 400, JSON.stringify(wrong));
  assert.equal((await b.ask(`GET ${CHOICES}`)).body.screen, null);
  assert.equal((await app.s.as(b.account, "select screen from app.choices")).length, 0);
  assert.equal(
    (await ask(app, `PUT ${SCREEN}`, { body: { language: "hi", chosen_at } })).status,
    401,
  );
  await app.s.seed("update app.sessions set revoked_at = now() where account_id = $1", [
    b.account.id,
  ]);
  assert.equal(
    (await b.ask(`PUT ${SCREEN}`, { language: "hi", chosen_at })).body.code,
    "SESSION_EXPIRED",
  );
});
