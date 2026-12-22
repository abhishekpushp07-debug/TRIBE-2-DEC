// VD-422.05 (plan 07): the languages and genres a viewer chose. The phone keeps them for a guest and sends them at sign-in.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { FeedApp } from "./feed-app.ts";
import { Member, ask } from "./feed-member.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const app = await FeedApp.open("feed_choices", startApi, buildFeed);
after(() => app.close());
const ROUTE = "/api/v1/me/choices";
const at = (/** @type {number} */ minutes) => new Date(Date.now() + minutes * 60_000).toISOString();

test("VD-422.05 the newest choice stands whichever phone sends it last, and a second account has its own", async () => {
  const [a, b] = [await Member.join(app), await Member.join(app)];
  const none = await a.ask(`GET ${ROUTE}`);
  assert.deepEqual([none.body.languages, none.body.genres, none.body.chosen_at], [[], [], null]);
  const say = (/** @type {string} */ genre, /** @type {number} */ minutes) =>
    a.ask(`PUT ${ROUTE}`, { languages: ["hi", "bho"], genres: [genre], chosen_at: at(minutes) });
  assert.deepEqual((await say("crime", -10)).body.genres, ["crime"]);
  assert.deepEqual((await say("comedy", -20)).body.genres, ["crime"], "the older one came late");
  assert.deepEqual((await say("history", -5)).body.genres, ["history"]);
  assert.deepEqual((await say("action", 600)).body.genres, ["action"]);
  await new Promise((done) => setTimeout(done, 20));
  assert.deepEqual(
    (await say("youth", 0)).body.genres,
    ["youth"],
    "a phone's fast clock holds nothing up",
  );
  assert.deepEqual((await b.ask(`GET ${ROUTE}`)).body.genres, []);
  assert.equal((await app.s.as(b.account, "select * from app.choices")).length, 0);
  assert.equal((await app.s.as(null, "select * from app.choices")).length, 0);
});

test("VD-422.02 nothing chosen is a choice too; an unknown word, a repeat or a sixth is refused", async () => {
  const a = await Member.join(app);
  const chosen_at = at(0);
  const skipped = await a.ask(`PUT ${ROUTE}`, { languages: [], genres: [], chosen_at });
  assert.deepEqual([skipped.status, skipped.body.languages], [200, []]);
  const six = ["family", "crime", "comedy", "action", "youth", "history"];
  for (const wrong of [
    { languages: ["fr"], genres: [], chosen_at },
    { languages: ["hi", "hi"], genres: [], chosen_at },
    { languages: ["hi"], genres: six, chosen_at },
    { languages: ["hi"], genres: [], chosen_at: "yesterday" },
    { languages: ["hi"], genres: [] },
  ])
    assert.equal((await a.ask(`PUT ${ROUTE}`, wrong)).status, 400, JSON.stringify(wrong));
});

test("VD-422.05 without a session or with an ended one: 401", async () => {
  const ended = await Member.join(app);
  await app.s.seed("update app.sessions set revoked_at = now() where account_id = $1", [
    ended.account.id,
  ]);
  const body = { languages: ["hi"], genres: [], chosen_at: at(0) };
  assert.equal((await ask(app, `GET ${ROUTE}`)).status, 401);
  assert.equal((await ask(app, `PUT ${ROUTE}`, { body })).status, 401);
  assert.equal((await ended.ask(`GET ${ROUTE}`)).body.code, "SESSION_EXPIRED");
  assert.equal((await ended.ask(`PUT ${ROUTE}`, body)).body.code, "SESSION_EXPIRED");
});
