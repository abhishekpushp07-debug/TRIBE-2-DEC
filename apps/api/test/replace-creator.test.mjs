// VD-220 for the creator: the way back, how often a video may change, what the studio shows of it, and who may ask.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ask, newAccount, read, rowOf, rowsOf } from "../../../db/test/drama-lab.ts";
import { api, converted, open, own, site, upload, video } from "../../../db/test/replace-api.ts";

/** @typedef {import("../../../db/test/replace-api.ts").Site} Site */
/** The first episode of a drama as viewers get it. @param {Site} s @param {typeof api} [at] */
const shown = async ({ drama }, at = api) =>
  (await read(await ask(at, `GET /api/v1/public/dramas/${drama}`))).episodes[0];
/** Whether viewers get this package. @param {Site} s @param {string} folder @returns {Promise<boolean>} */
const plays = async (s, folder) => String((await shown(s)).play.base).includes(folder);
const liveOf = async (/** @type {string} */ episode) =>
  String((await rowOf("select media_id from app.episodes where id = $1", [episode])).media_id);
/** What the studio shows of an episode. @param {Site} s @param {string} episode */
const studio = async ({ who }, episode) => (await own(who, `GET episodes/${episode}/files`))[1];
/** An episode whose first video was replaced `ago` ago. Its first video and the new one. */
async function replaced(/** @type {string} */ ago) {
  const s = await site();
  const episode = s.episodes[0] ?? "";
  const old = await liveOf(episode);
  const id = await upload(s, episode);
  assert.equal(await converted(id), "ready");
  await rowsOf("update app.media_assets set replaced_at = now() - $2::interval where id = $1", [
    old,
    ago,
  ]);
  const { package: folder } = await rowOf("select package from app.media_assets where id = $1", [
    old,
  ]);
  return { s, episode, old, id, folder: String(folder) };
}

test("VD-220.05 one tap brings the old video back: live for viewers within 60 s at day 1 and at day 6", async () => {
  for (const days of [1, 6]) {
    const { s, episode, old, id, folder } = await replaced(`${days} days`);
    assert.equal(await plays(s, folder), false);
    const { files } = await studio(s, episode);
    const button = files.find((/** @type {any} */ file) => file.id === old);
    assert.deepEqual([button.live, button.offer], [false, "back"]);
    const left = (Date.parse(button.until) - Date.now()) / 86_400_000;
    assert.ok(Math.abs(left - (7 - days)) < 0.01, `${left} days are left`);

    const from = Date.now();
    const [status, after] = await own(s.who, `POST uploads/${old}/use`);
    assert.equal(status, 200, JSON.stringify(after));
    while (!(await plays(s, folder))) assert.ok(Date.now() - from < 60_000, "live within 60 s");
    assert.deepEqual(
      after.files.map((/** @type {any} */ file) => [file.id, file.live, file.offer]),
      [
        [id, false, "back"],
        [old, true, null],
      ],
    );
    // The same tap again changes nothing, and the new one can come back in its turn.
    assert.equal((await own(s.who, `POST uploads/${old}/use`))[0], 200);
    assert.equal((await own(s.who, `POST uploads/${id}/use`))[0], 200);
    assert.equal(await liveOf(episode), id);
  }
});

test("VD-220.05 at day 8 the button is gone and the API says 410", async () => {
  const { s, episode, old, id } = await replaced("8 days");
  const { files } = await studio(s, episode);
  const { offer, until } = files.find((/** @type {any} */ file) => file.id === old);
  assert.deepEqual([offer, until], [null, null]);
  const [status, { code }] = await own(s.who, `POST uploads/${old}/use`);
  assert.deepEqual([status, code], [410, "GONE"]);
  assert.equal(await liveOf(episode), id);
});

test("VD-220.03 a video that waits goes out when its creator says yes, and one that is not ready cannot", async () => {
  const s = await site(1);
  const episode = s.episodes[8] ?? "";
  await rowsOf(
    "update app.episodes set state = 'scheduled', release_at = now() + interval '1 hour' where id = $1",
    [episode],
  );
  const first = await liveOf(episode);
  const id = await upload(s, episode);
  assert.deepEqual((await own(s.who, `POST uploads/${id}/use`))[1].code, "VIDEO_NOT_READY");
  assert.equal(await converted(id), "ready");
  assert.equal(await liveOf(episode), first, "it was sent after the date was set: it waits");
  const { files } = await studio(s, episode);
  assert.deepEqual([files[0].id, files[0].offer, files[0].until], [id, "use", null]);
  assert.equal((await own(s.who, `POST uploads/${id}/use`))[0], 200);
  assert.equal(await liveOf(episode), id);
});

test("VD-220.08 a released episode gets three new videos a day, each with its reason; the fourth is refused", async () => {
  const s = await site(1);
  const [episode = "", other = ""] = s.episodes;
  const start = (/** @type {object[]} */ ...files) =>
    own(s.who, `POST dramas/${s.drama}/uploads`, { files });
  const [wrong, { code, issues }] = await start(video(episode, { why: undefined }));
  assert.deepEqual(
    [wrong, code, issues],
    [400, "VALIDATION_FAILED", [{ path: "files.0.why", code: "required" }]],
  );
  const [many, limit] = await start(...Array.from({ length: 4 }, () => video(episode)));
  assert.deepEqual([many, limit.code, limit.changes_max], [429, "UPLOAD_LIMIT", 3]);

  const failed = await upload(s, episode);
  await rowsOf("update app.media_assets set state = 'rejected', reason = 'DAMAGED' where id = $1", [
    failed,
  ]);
  for (let i = 0; i < 3; i++) assert.equal(await converted(await upload(s, episode)), "ready");
  const [status, again] = await start(video(episode));
  assert.deepEqual(
    [status, again.code],
    [429, "UPLOAD_LIMIT"],
    "a failed one did not count, three did",
  );
  assert.equal((await start(video(other)))[0], 201, "every episode has its own three");
  const draft = Array.from({ length: 4 }, () => video(s.episodes[8] ?? "", { why: undefined }));
  assert.equal(
    (await start(...draft))[0],
    201,
    "before the release there is no limit and no reason",
  );
  await rowsOf(
    "update app.media_assets set created_at = created_at - interval '1 day' where episode_id = $1",
    [episode],
  );
  assert.equal((await start(video(episode)))[0], 201, "a day later");
});

test("VD-220.12 each replacement has its date, person and reason in English and Hindi", async () => {
  const s = await site();
  const episode = s.episodes[0] ?? "";
  const old = await liveOf(episode);
  await converted(await upload(s, episode, { why: "sound" }));
  await converted(await upload(s, episode, { why: "cut", note: "The last scene is longer" }));
  assert.equal((await own(s.who, `POST uploads/${old}/use`))[0], 200);
  const { changes } = await studio(s, episode);
  const by = { id: s.who.id, name: "Test" };
  const said = (/** @type {string} */ en, /** @type {string} */ hi) => ({
    by,
    note: null,
    reason: { en, hi },
  });
  assert.deepEqual(
    changes.map((/** @type {any} */ { at: _, ...change }) => change),
    [
      said("The earlier video was brought back", "पहले वाला वीडियो वापस लाया गया"),
      { ...said("A new cut", "एडिट बदला गया"), note: "The last scene is longer" },
      said("Better sound", "आवाज़ बेहतर की गई"),
    ],
  );
  /** @type {number[]} */
  const dates = changes.map((/** @type {any} */ change) => Date.parse(change.at));
  assert.ok(dates.every((at) => Date.now() - at < 60_000));
  assert.deepEqual(
    dates,
    dates.toSorted((a, b) => b - a),
    "the newest first",
  );
});

test("VD-220.12 viewers see the note of the creator and nothing else of a change", async () => {
  const s = await site();
  const episode = s.episodes[0] ?? "";
  const before = await shown(s);
  await converted(await upload(s, episode, { why: "sound" }), before.duration_ms);
  const silent = await shown(s, await open());
  assert.deepEqual({ ...silent, play: 0, poster: 0 }, { ...before, play: 0, poster: 0 });
  await converted(
    await upload(s, episode, { note: "The last scene is longer" }),
    before.duration_ms,
  );
  const told = await shown(s, await open());
  const note = "The last scene is longer";
  assert.deepEqual({ ...told, play: 0, poster: 0 }, { ...before, play: 0, poster: 0, note });
});

test("VD-220.12 a stranger is told 404, someone signed out 401, for the list and for the tap", async () => {
  const s = await site();
  const episode = s.episodes[0] ?? "";
  const old = await liveOf(episode);
  await converted(await upload(s, episode));
  const lines = [`GET episodes/${episode}/files`, `POST uploads/${old}/use`];
  const refused = async (/** @type {typeof s.who | null} */ who) =>
    (await Promise.all(lines.map((line) => own(who, line)))).map(
      ([status, { code }]) => `${status} ${String(code)}`,
    );
  assert.deepEqual(await refused(await newAccount()), ["404 NOT_FOUND", "404 NOT_FOUND"]);
  assert.deepEqual(await refused(null), ["401 NOT_AUTHENTICATED", "401 NOT_AUTHENTICATED"]);
  await rowsOf("update app.sessions set revoked_at = now() where account_id = $1", [s.who.id]);
  assert.deepEqual(await refused(s.who), ["401 SESSION_EXPIRED", "401 SESSION_EXPIRED"]);
});

test("VD-220.12 one who writes the captions sees the videos without a button, and is told 403 when they try one", async () => {
  const s = await site();
  const episode = s.episodes[0] ?? "";
  const old = await liveOf(episode);
  await converted(await upload(s, episode));
  const writer = await newAccount();
  // The team of VD-623 as far as these two doors ask for it: a right for the role, and the rows behind it.
  await rowsOf(`do $$ begin
    create policy test_team on app.media_assets for select to app_user using ((select app.me()) = '${writer.id}');
    create or replace function app.may_studio(p_channel uuid, p_wanted text) returns boolean language sql stable security definer set search_path = '' as $f$
      select exists (select from app.channels c where c.id = p_channel and c.owner_id = (select app.me())) or (select app.me()) = '${writer.id}' and p_wanted in ('read', 'captions') $f$;
  end $$`);
  const [status, { files, changes }] = await own(writer, `GET episodes/${episode}/files`);
  assert.deepEqual([status, files.length, changes.length], [200, 2, 1]);
  assert.deepEqual(
    files.map((/** @type {any} */ file) => file.offer),
    [null, null],
  );
  const [refused, { code }] = await own(writer, `POST uploads/${old}/use`);
  assert.deepEqual([refused, code], [403, "FORBIDDEN"]);
  assert.notEqual(await liveOf(episode), old);
  assert.equal((await own(s.who, `POST uploads/${old}/use`))[0], 200, "its creator may");
});
