// VD-602.07 (plan 08): language, genre, rating, AI statement and rights are said once for a set; single episodes may differ, and nothing goes public.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { creator, key, openApi } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("form", startApi);
after(close);

/** @typedef {import("../../../db/test/drama.ts").Account} Account */
/** @typedef {{ id: string, as: Account }} Mine */
const RIGHTS = {
  picture: "own",
  story: "own",
  music: "licensed",
  realPerson: false,
  personConsent: false,
};
const FORM = {
  language: "hi",
  genres: ["family", "comedy"],
  rating: "UA7",
  descriptors: ["themes"],
  ai_made: true,
  rights: { ...RIGHTS, proof: "Licence 12 of the label" },
};
/** A drama that says nothing yet but its title and language. */
async function bare() {
  const { account: as } = await creator(s, call);
  const body = { title: "Rang", language: "hi" };
  const made = await call("POST /api/v1/dramas", { as, key: key(), body });
  return { as, id: made.body.id };
}
/** The episodes of a hundred films from this number on. @param {Mine} drama @param {number} first */
async function hundred({ id, as }, first) {
  const files = Array.from({ length: 100 }, (_, i) => ({ name: `ep${first + i}.mp4` }));
  const made = await call(`POST /api/v1/dramas/${id}/set`, { as, key: key(), body: { files } });
  assert.equal(made.status, 201, made.text);
  return made.body.files.map(({ episode_id }) => ({ id: episode_id ?? "" }));
}
/** @param {Mine} drama @param {object} body */
const fill = ({ id, as }, body) =>
  call(`POST /api/v1/dramas/${id}/set/form`, { as, key: key(), body });
/** What each episode says of itself; an empty word is the drama's. @param {string} id */
const rows = async (id) =>
  (
    await s.seed(
      `select concat_ws(' ', number, coalesce(language, '-'), coalesce(rating, '-'), descriptors) as word
       from app.episodes where drama_id = $1 order by number`,
      [id],
    )
  ).map(({ word }) => word);
/** @param {string} id */
const drama = async (id) =>
  (
    await s.seed(
      `select concat_ws(' ', d.language, d.genres, d.rating, d.descriptors, d.ai_made, d.state, r.picture, r.story, r.music, r.proof) as word
       from app.dramas d left join app.drama_rights r on r.drama_id = d.id where d.id = $1`,
      [id],
    )
  )[0]?.word;

test("VD-602.07 100 drafts, one form, 3 exceptions: 97 and 3 right rows, and no guest finds any of the 100", async () => {
  const mine = await bare();
  const { id, as } = mine;
  const episodes = await hundred(mine, 1);
  const apart = new Map([
    [4, { language: "ta" }],
    [50, { rating: "UA13", descriptors: ["violence", "language"] }],
    [100, { language: "en", rating: "U" }],
  ]);
  const said = episodes.map((one, i) => ({ ...one, ...apart.get(i + 1) }));
  const saved = await fill(mine, { ...FORM, episodes: said });
  assert.equal(saved.status, 200, saved.text);
  const plain = Array.from({ length: 100 }, (_, i) => `${i + 1} - - {}`);
  const expected = plain
    .with(3, "4 ta - {}")
    .with(49, "50 - UA13 {violence,language}")
    .with(99, "100 en U {}");
  assert.deepEqual(await rows(id), expected);
  assert.equal(
    await drama(id),
    "hi {family,comedy} UA7 {themes} t draft own own licensed Licence 12 of the label",
  );
  assert.deepEqual(
    saved.body.episodes.map(({ number, language, rating }) => [number, language, rating]).at(3),
    [4, "ta", null],
  );
  assert.equal(saved.body.drama.rating, "UA7");
  // Nothing of it is public: not for a guest, and not for somebody else who is signed in.
  const stranger = (await creator(s, call)).account;
  assert.equal((await call(`GET /api/v1/public/dramas/${id}`)).status, 404);
  assert.equal((await call(`GET /api/v1/public/dramas/${id}/episodes?after=0`)).status, 404);
  assert.equal((await call(`GET /api/v1/dramas/${id}/episodes`, { as: stranger })).status, 404);
  const count = "select count(*)::int as n from app.episodes where drama_id = $1";
  assert.deepEqual(await s.as(null, count, [id]), [{ n: 0 }]);
  assert.equal((await s.as(stranger, count, [id]))[0]?.n, 0);
  assert.equal((await s.as(as, count, [id]))[0]?.n, 100);
});

test("VD-602.07 a second set says its own language and rating, and the first hundred stay as they were", async () => {
  const mine = await bare();
  const first = await hundred(mine, 1);
  assert.equal((await fill(mine, { ...FORM, episodes: first })).status, 200);
  const before = await rows(mine.id);
  const second = await hundred(mine, 101);
  const form = {
    ...FORM,
    language: "ta",
    rating: "UA13",
    descriptors: ["violence"],
    episodes: second,
  };
  assert.equal((await fill(mine, form)).status, 200);
  const now = await rows(mine.id);
  assert.deepEqual(now.slice(0, 100), before);
  assert.deepEqual(
    new Set(now.slice(100).map((row) => row.replace(/^\d+ /u, ""))),
    new Set(["ta UA13 {violence}"]),
  );
  assert.match((await drama(mine.id)) ?? "", /^hi \{family,comedy\} UA7 /u);
});

test("VD-602.07 the last saved form is offered for the next set, without the licence, and to nobody else", async () => {
  const mine = await bare();
  /** @param {Account} [as] */
  const offered = (as) => call("GET /api/v1/me/studio/form", { as });
  assert.equal((await offered(mine.as)).body.form, null);
  const episodes = await hundred(mine, 1);
  await fill(mine, { ...FORM, episodes });
  await fill(mine, { ...FORM, genres: ["crime"], episodes: episodes.slice(0, 2) });
  assert.deepEqual((await offered(mine.as)).body.form, {
    ...FORM,
    genres: ["crime"],
    rights: RIGHTS,
  });
  assert.equal((await offered(await s.account())).body.form, null);
  assert.equal((await offered()).status, 401);
});

test("VD-602.07 one wrong or foreign episode and nothing of the form is saved", async () => {
  const [mine, theirs] = [await bare(), await bare()];
  const [episodes, foreign] = [await hundred(mine, 1), await hundred(theirs, 1)];
  const before = [await rows(mine.id), await drama(mine.id)];
  const some = episodes.slice(0, 3);
  const wrong = await fill(mine, {
    ...FORM,
    episodes: [...some.slice(0, 2), { ...some[2], rating: "UA13" }],
  });
  assert.deepEqual(
    [wrong.status, wrong.body.issues],
    [400, [{ path: "episodes.2.descriptors", code: "custom", row: 3 }]],
  );
  assert.equal(
    (await fill(mine, { ...FORM, rating: "UA16", descriptors: [], episodes: some })).status,
    400,
  );
  assert.equal(
    (await fill(mine, { ...FORM, rights: RIGHTS, episodes: some })).status,
    400,
    "no licence",
  );
  const over = [...episodes, { id: randomUUID() }];
  assert.equal((await fill(mine, { ...FORM, episodes: over })).status, 400);
  const mixed = await fill(mine, { ...FORM, episodes: [...some, ...foreign.slice(0, 1)] });
  assert.deepEqual([mixed.status, mixed.text.includes(foreign[0]?.id ?? "")], [404, false]);
  assert.equal((await fill({ ...mine, as: theirs.as }, { ...FORM, episodes: some })).status, 404);
  const send = { key: key(), body: { ...FORM, episodes: some } };
  assert.equal((await call(`POST /api/v1/dramas/${mine.id}/set/form`, send)).status, 401);
  assert.deepEqual([await rows(mine.id), await drama(mine.id)], before);
});
