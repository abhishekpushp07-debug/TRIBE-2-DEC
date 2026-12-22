// VD-217: who may touch a drama's captions, when nobody may, and what a wrong call is told.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  api,
  captions,
  creator,
  scene,
  settled,
  srt,
  start,
  talk,
  told,
} from "../../../db/test/caption-lab.ts";
import { admin, asActor, ask, failure, newAccount, rowsOf } from "../../../db/test/drama-lab.ts";

/** @typedef {import("../../../db/test/caption-lab.ts").Place} Place */
const FIRST = srt(talk("hi"));
/** An episode with a first Hindi file. */
async function subtitled(who = creator) {
  const place = await scene({}, who);
  assert.equal((await captions(place, "PUT /hi", { who, body: FIRST })).status, 201);
  return place;
}
/** Every call on the captions of an episode. @type {[string, object][]} */
const CALLS = [
  ["GET /hi", {}],
  ["PUT /en", { body: srt(talk("en")) }],
  ["PUT /hi", { body: srt(talk("hi", 3)), match: 1 }],
  ["PATCH /hi", { body: { lines: [{ number: 1, text: "मेरा" }] }, match: 1 }],
  ["DELETE /hi", { match: 1 }],
];
/** @param {Place} place @param {object} more */
const every = (place, more) =>
  Promise.all(
    CALLS.map(async ([line, how]) => told(await captions(place, line, { ...how, ...more }))),
  );

test("VD-217 only the drama's own people reach its captions, and a stranger learns nothing", async () => {
  const place = await subtitled();
  const [stranger, ended] = [await newAccount(), await newAccount()];
  await admin.query("update app.sessions set revoked_at = now() where account_id = $1", [ended.id]);
  const all = (/** @type {unknown} */ answer) => CALLS.map(() => answer);
  assert.deepEqual(await every(place, { who: stranger }), all([404, "NOT_FOUND"]));
  assert.deepEqual(await every(place, { who: null }), all([401, "NOT_AUTHENTICATED"]));
  assert.deepEqual(await every(place, { who: ended }), all([401, "SESSION_EXPIRED"]));
  const other = await scene();
  const crossed = { drama: other.drama, episode: place.episode };
  assert.deepEqual(await every(crossed, {}), all([404, "NOT_FOUND"]), "another drama's episode");
  const list = `GET /api/v1/dramas/${place.drama}/captions`;
  assert.equal((await ask(api, list, { who: stranger })).status, 404);
  assert.equal((await ask(api, list)).status, 401);
  assert.equal((await captions(place, "GET /hi")).body.version, 1);
});

test("VD-217 a wrong language, version or body is one clear refusal", async () => {
  const place = await subtitled();
  /** @type {[string, object, unknown[]][]} */
  const wrong = [
    ["PUT /xx", { body: FIRST }, [400, "VALIDATION_FAILED"]],
    ["GET /xx", {}, [400, "VALIDATION_FAILED"]],
    ["GET /hi?version=0", {}, [400, "VALIDATION_FAILED"]],
    ["GET /hi?version=9", {}, [404, "NOT_FOUND"]],
    ["PATCH /hi", { body: { version: 1 } }, [428, "PRECONDITION_REQUIRED"]],
    ["PATCH /hi", { body: FIRST, match: 1 }, [415, "UNSUPPORTED_MEDIA_TYPE"]],
  ];
  const bodies = [
    { lines: [] },
    { lines: [{ number: 1 }] },
    { lines: [{ number: 1, text: 5 }] },
    { lines: [{ number: 1, text: "\u0000" }] },
    { lines: [{ number: 1, text: "\uD800" }] },
    { version: 1, lines: [] },
    {},
  ];
  for (const body of bodies) {
    wrong.push(["PATCH /hi", { body, match: 1 }, [400, "VALIDATION_FAILED"]]);
  }
  for (const [line, how, expected] of wrong) {
    assert.deepEqual(told(await captions(place, line, how)), expected, JSON.stringify(how));
  }
});

test("VD-217 a stopped channel, a pause and a removed drama take no captions, and what is live stays", async (t) => {
  start(t);
  const who = await newAccount();
  const place = await subtitled(who);
  await settled(place, "hi", who);
  const save = async () => told(await captions(place, "PUT /en", { who, body: srt(talk("en")) }));
  const channel = "update app.channels set state = $2 where owner_id = $1";
  await admin.query(channel, [who.id, "suspended"]);
  assert.deepEqual(await save(), [403, "CHANNEL_SUSPENDED"]);
  await admin.query(channel, [who.id, "active"]);
  await admin.query(
    `insert into app.restrictions (target_kind, target_id, owner_id, effect, source, rule)
       values ('account', $1, $1, 'freeze', 'deletion', 'own_wish')`,
    [who.id],
  );
  assert.deepEqual(await save(), [403, "CHANNEL_PAUSED"]);
  const live = "select language, version from app.live_captions($1)";
  assert.deepEqual(await rowsOf(live, [place.episode]), [{ language: "hi", version: 1 }]);
  const away = await captions(place, "DELETE /hi", { who, match: 1 });
  assert.equal(away.status, 200, "in a pause a creator can still take captions away");
  await admin.query("update app.dramas set state = 'removed' where id = $1", [place.drama]);
  assert.deepEqual(await save(), [403, "REMOVED_BY_PLATFORM"]);
});

test("VD-217 the API's own login writes for nobody else, and never says that the words were read", async () => {
  const place = await subtitled();
  const stranger = await newAccount();
  /** The database's word on one statement of an account. @param {string} id @param {string} sql @param {unknown[]} values */
  const said = async (id, sql, ...values) => (await failure(asActor(id, sql, values)))?.code;
  /** @param {string} [more] */
  const add = (more = "") =>
    `insert into app.caption_versions (episode_id, language, version, lines, owner_id${more && `, ${more}`})
       values ($1, 'en', 1, '[]', $2${more && ", $3"})`;
  const mine = [place.episode, creator.id];
  assert.equal(await said(creator.id, add("state"), ...mine, "passed"), "42501");
  assert.equal(await said(creator.id, add("made_by"), ...mine, stranger.id), "42501");
  assert.equal(await said(stranger.id, add(), ...mine), "42501");
  assert.equal(await said(stranger.id, add(), place.episode, stranger.id), "42501");
  const pass = "update app.caption_versions set state = 'passed' where episode_id = $1";
  assert.equal(await said(creator.id, pass, place.episode), "42501");
  assert.deepEqual(await asActor(stranger.id, "select from app.caption_versions"), []);
});
