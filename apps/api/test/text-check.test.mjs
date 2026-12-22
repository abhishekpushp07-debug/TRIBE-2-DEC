// VD-223: what a creator writes passes one word check before anyone else reads it, and a pass belongs to the exact words.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { only } from "../../../db/test/drama.ts";
import { creator, draft, freshHandle, key, openApi } from "../../../db/test/drama-api.ts";
import { prepared, released } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("textcheck", startApi);
after(close);
const { account: as } = await creator(s, call);
const BAD = "Chutiya Kumar";

/** @param {string} id @param {object} body */
async function edit(id, body) {
  const { revision } = (await call(`GET /api/v1/dramas/${id}`, { as })).body;
  return call(`PATCH /api/v1/dramas/${id}`, { as, match: revision, body });
}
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
/** A cover that was uploaded; its state is the worker's word. @param {string} drama @param {string} state */
const cover = async (drama, state) =>
  only(
    await s.seed(
      `insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state, reason)
       select owner_id, id, 'cover', 1, '{x}', 'm/' || gen_random_uuid(), $2, 'SAFETY_REVIEW' from app.dramas where id = $1 returning id`,
      [drama, state],
    ),
  ).id;
/** The worker's end of a cover that passed. @param {string} id */
const passCover = (id) =>
  s.seed(
    `with v as (insert into app.safety_verdicts (asset_id, sha256, verdict, judge, policy, worst) values ($1, repeat('c', 64), 'pass', 'test', 'test', 0))
     update app.media_assets set sha256 = repeat('c', 64), package = replace($1::text, '-', ''), digest = repeat('d', 64), manifest = '{"v":1}' where id = $1`,
    [id],
  );

test("VD-223.03 an unsafe cover, an unsafe title or both hold the release of a clean video, each named; mended, it goes out", async () => {
  const cases = [
    { bad: ["cover"], title: "Rang" },
    { bad: ["title"], title: BAD },
    { bad: ["cover", "title"], title: BAD },
  ];
  for (const { bad, title } of cases) {
    const id = await prepared(s, call, [as, 1]);
    const file = bad.includes("cover") ? await cover(id, "review") : null;
    assert.equal((await edit(id, { title })).status, 200, "a draft keeps what its creator wrote");
    await post(`/api/v1/dramas/${id}/episodes/release`, { from: 1 });
    const refused = await post(`/api/v1/dramas/${id}/release`);
    assert.deepEqual(named(refused), [409, "RELEASE_HELD", bad]);
    assert.equal((await call(`GET /api/v1/public/dramas/${id}`)).status, 404);
    if (file !== null) {
      await passCover(file);
      await s.asWorker("select app.settle_media($1)", [file]);
    }
    if (title === BAD) assert.equal((await edit(id, { title: "Rang" })).status, 200);
    assert.equal((await post(`/api/v1/dramas/${id}/release`)).status, 200, bad.join());
  }
});

test("VD-223.03 the text of a drama and the words of an episode hold it as its title does", async () => {
  const id = await prepared(s, call, [as, 2]);
  await edit(id, { synopsis: "Ek ladka, ek gaanv aur ek madarchod dushman" });
  const { episodes } = (await call(`GET /api/v1/dramas/${id}/episodes`, { as })).body;
  const names = episodes.map(({ id: slot }, i) => ({ id: slot, title: i === 1 ? BAD : "Shuru" }));
  const renamed = await post(`/api/v1/dramas/${id}/episodes/rename`, { episodes: names });
  assert.deepEqual(renamed.body.episodes.map(waits), [[], [["title", "WORD"]]]);
  const range = { from: 1, to: 2 };
  const slots = await post(`/api/v1/dramas/${id}/episodes/release`, range);
  assert.deepEqual(named(slots), [409, "RELEASE_HELD", ["episodes.2.title"]]);
  const whole = await post(`/api/v1/dramas/${id}/release`);
  assert.deepEqual(named(whole), [409, "RELEASE_HELD", ["synopsis"]]);
});

test("VD-223.05 a pass belongs to the exact words: A passes, B written past the API is refused, A again goes out without a new check", async () => {
  await s.seed("drop trigger declare_texts on app.dramas"); // the tests' own pass for rows made by SQL
  const { id } = await draft(call, as);
  const checks = () =>
    s.seed("select sha256, checked_at from app.text_checks where target_id = $1", [id]);
  const before = await checks();
  assert.equal(before.length, 1, "the title of the draft was checked when it was written");
  /** @param {string} change */
  const set = (change) => s.as(as, `update app.dramas set ${change} where id = $1`, [id]);
  await set("title = 'Another, clean title'");
  const refused = { code: "TR162", detail: '[{"code": "held", "path": "title"}]' };
  await assert.rejects(set("state = 'published'"), refused);
  assert.equal(
    only(await s.seed("select state from app.dramas where id = $1", [id])).state,
    "draft",
  );
  await set("title = 'Rang'");
  await set("state = 'published'");
  assert.deepEqual(await checks(), before, "no new check");
  await assert.rejects(set("title = 'Another, clean title'"), refused, "nor once it is out");
  await assert.rejects(set("language = 'ta'"), { code: "TR162" }, "nor in another language");
  await assert.rejects(set("synopsis = 'New words'"), { code: "TR162" });
});

/** A guest who reads the pages again and again, a tenth of a second between; the answer stops the guest and tells what was seen. */
function guest(/** @type {() => Promise<string[]>} */ read) {
  const [seen, stop] = [new Set(), new AbortController()];
  const reading = (async () => {
    while (!stop.signal.aborted) {
      for (const title of await read()) seen.add(title);
      await new Promise((next) => setTimeout(next, 100));
    }
  })();
  return async () => {
    stop.abort();
    await reading;
    return [...seen];
  };
}

test("VD-223.04 fifty titles changed after release, twenty of them bad: a guest who reads every 100 ms sees only checked words", async () => {
  const good = Array.from({ length: 30 }, (_, i) => `Kahani ${i + 1}`);
  const bad = Array.from({ length: 20 }, (_, i) => `Gandu ${i + 1}`);
  const dramas = [];
  for (const title of [...good, ...bad])
    dramas.push({ title, id: (await released(s, call, [as, 1])).id });
  const page = async (/** @type {{ id: string }} */ { id }) =>
    (await call(`GET /api/v1/public/dramas/${id}?fresh=${Math.random()}`)).body.title;
  const live = () => Promise.all(dramas.map(page));
  const leave = guest(live);
  for (const { id, title } of dramas) {
    const { status, body } = await edit(id, { title });
    const held = bad.includes(title);
    assert.deepEqual([status, body.title], [200, held ? "Rang" : title]);
    assert.deepEqual(waits(body), held ? [["title", "WORD"]] : []);
  }
  const wanted = [...good, ...bad.map(() => "Rang")];
  await soon(async () => (await live()).join() === wanted.join());
  assert.deepEqual(await live(), wanted);
  const seen = await leave();
  assert.deepEqual(
    seen.filter((title) => bad.includes(title)),
    [],
  );
});

test("VD-223.04 a held title goes live when a person passes it, and an older one that waited does not come back", async () => {
  const { id } = await released(s, call, [as, 1]);
  await edit(id, { title: BAD });
  const [waiting] = (await edit(id, { title: "Harami Raja" })).body.held_texts;
  assert.deepEqual([waiting.field, waiting.text], ["title", "Harami Raja"]);
  const rows = await s.seed(
    "select body, sha256, wanted::text from app.text_checks where target_id = $1 and verdict = 'review' order by checked_at",
    [id],
  );
  assert.deepEqual(
    rows.map(({ body, wanted }) => [body, wanted]),
    [
      [null, "false"],
      ["Harami Raja", "true"],
    ],
  );
  const staff = await s.account();
  const decide = async (
    /** @type {string | undefined} */ sum,
    /** @type {string} */ word,
    who = staff,
  ) =>
    only(
      await s.asWorker("select app.decide_text($1, 'title', $2, $3, $4) as answer", [
        id,
        sum,
        word,
        who.id,
      ]),
    ).answer;
  assert.equal(await decide(rows[1]?.sha256, "pass", as), "self", "nobody judges their own words");
  assert.equal(await decide(rows[0]?.sha256, "pass"), "stale");
  assert.equal(await decide(rows[1]?.sha256, "pass"), "pass");
  const title = async () => (await call(`GET /api/v1/public/dramas/${id}`)).body.title;
  assert.ok(await soon(async () => (await title()) === "Harami Raja"));
  assert.equal(await decide(rows[1]?.sha256, "block"), "stale", "decided once");
});

test("VD-223.15 the texts of a language without a signed list wait for a person, five of five", async () => {
  const [title, synopsis] = ["அன்பின் கதை", "ஒரு கிராமத்தின் கதை"];
  const details = { genres: ["family"], rating: "U", ai_made: false };
  const body = { title, synopsis, language: "ta", ...details };
  const { id } = (await post("/api/v1/dramas", body)).body;
  const episodes = ["ஒன்று", "இரண்டு", "மூன்று"].map((name) => ({ title: name }));
  await post(`/api/v1/dramas/${id}/episodes`, { episodes });
  await s.ready(id);
  const list = await s.seed(
    "select target_id, field, sha256, reason from app.text_checks where owner_id = $1 and wanted and verdict = 'review' and language = 'ta'",
    [as.id],
  );
  assert.deepEqual(
    list.map((t) => t.reason),
    Array.from({ length: 5 }, () => "LANGUAGE"),
  );
  const slots = () => post(`/api/v1/dramas/${id}/episodes/release`, { from: 1, to: 3 });
  const release = () => post(`/api/v1/dramas/${id}/release`);
  assert.equal((await slots()).body.code, "RELEASE_HELD");
  assert.deepEqual(named(await release()), [409, "RELEASE_HELD", ["title", "synopsis"]]);
  const staff = await s.account();
  for (const { target_id, field, sha256 } of list) {
    const text = [target_id, field, sha256, staff.id];
    await s.asWorker("select app.decide_text($1, $2, $3, 'pass', $4)", text);
  }
  assert.equal((await slots()).status, 200);
  assert.equal((await release()).status, 200);
  assert.equal((await call(`GET /api/v1/public/dramas/${id}`)).body.title, title);
});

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
