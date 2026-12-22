// VD-223.02, VD-223.09: the names of a channel and the other names of a drama pass the same word check as its title.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { creator, draft, freshHandle, key, openApi } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("textnames", startApi);
after(close);
const { account: as } = await creator(s, call);
const BAD = "Chutiya Kumar";

/** @param {string} route */
const post = (route, body = {}, who = as) => call(`POST ${route}`, { as: who, key: key(), body });
/** @param {import("../../../db/test/drama-api.ts").Answer} answer */
const named = ({ status, body }) => [status, body.code, body.issues.map(({ path }) => path)];
/** What waits for its check, as its creator reads it. @param {import("../../../db/test/drama-api.ts").Body} body */
const waits = (body) => body.held_texts.map(({ field, reason }) => [field, reason]);
/** A page is copied for some seconds: asks again until it says what it should. @param {() => Promise<boolean>} right */
async function soon(right) {
  for (const end = Date.now() + 15_000; Date.now() < end;) {
    if (await right()) return true;
    await new Promise((next) => setTimeout(next, 200));
  }
  return false;
}

test("VD-223.02 a channel shows its handle until its name has passed; a bad handle is refused by name", async () => {
  const [who, handle] = [await s.account(), freshHandle()];
  const refused = await post(
    "/api/v1/me/channel",
    { handle: "madarchod_films", name: "Asha" },
    who,
  );
  assert.deepEqual(named(refused), [409, "TEXT_REFUSED", ["handle"]]);
  const made = await post("/api/v1/me/channel", { handle, name: BAD, bio: "t . me / asha" }, who);
  assert.deepEqual([made.status, made.body.name], [201, handle]);
  assert.deepEqual(waits(made.body), [
    ["name", "WORD"],
    ["bio", "LINK"],
  ]);
  const page = async () =>
    (await call(`GET /api/v1/public/channels/${handle}?n=${Math.random()}`)).text;
  assert.doesNotMatch(await page(), /Chutiya|t \. me/u);
  const patch = (/** @type {object} */ body, /** @type {number} */ match) =>
    call("PATCH /api/v1/me/channel", { as: who, match, body });
  const kept = await patch({ name: "Asha Films" }, made.body.revision);
  assert.deepEqual([kept.body.name, waits(kept.body)], ["Asha Films", [["bio", "LINK"]]]);
  const again = await patch({ name: "Randi Films", bio: "Plays" }, kept.body.revision);
  assert.deepEqual([again.body.name, waits(again.body)], ["Asha Films", [["name", "WORD"]]]);
  assert.ok(await soon(async () => (await page()).includes("Plays")));
  await s.seed("drop trigger if exists declare_texts on app.channels");
  await assert.rejects(
    s.as(who, "update app.channels set name = 'Past the API' where owner_id = $1", [who.id]),
    { code: "TR162" },
  );
});

test("VD-223.02, VD-223.09 a tag of a drama with a bad word is held, one with a number in words or an address is refused", async () => {
  const { id } = await draft(call, as);
  const write = (/** @type {string[]} */ story, /** @type {object | null} */ title = null) =>
    post(`/api/v1/dramas/${id}/names`, { title, spellings: [], actors: [], story });
  const shown = async () => {
    const { text } = await call(`GET /api/v1/dramas/${id}/names`, { as });
    return JSON.parse(text).held;
  };
  assert.equal((await write(["badla", "r a n d i", "चूत"])).status, 200);
  assert.deepEqual(await shown(), ["r a n d i", "चूत"]);
  for (const bad of ["nau aath saat chhe paanch", "t . me", "meera@okaxis"])
    assert.deepEqual(named(await write(["badla", bad])), [400, "VALIDATION_FAILED", ["story"]]);
  assert.equal((await write(["badla"], { name: "அன்பின் கதை", language: "ta" })).status, 200);
  assert.deepEqual(await shown(), ["அன்பின் கதை"], "Tamil has no signed list yet");
  await s.asWorker("insert into app.open_languages values ('ta', 'a reader', '2026-12-22')");
  await s.asWorker("select app.reread_done(app.words_edition())");
  assert.deepEqual(await shown(), []);
});
