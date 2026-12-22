// VD-602.02, VD-602.04 (plan 08): a hundred films dropped in one go become a hundred drafts, and nothing is guessed or changed in silence.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, test } from "node:test";
import { creator, draft, key, mover, openApi, slots } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("set", startApi);
after(close);

/** @typedef {import("../../../db/test/drama.ts").Account} Account */
/** @typedef {{ name: string, number?: number, season?: number, title?: string, answer?: string }} File */
/** @param {{ name: string }} file */
const sign = ({ name }) => createHash("sha256").update(name).digest("hex");
const HUNDRED = Array.from({ length: 100 }, (_, i) => ({ name: `ep${i + 1} - Raat ${i + 1}.mp4` }));
/** The same in any order but the right one, and in every run the same. */
const MIXED = HUNDRED.toSorted((a, b) => (sign(a) < sign(b) ? -1 : 1));
/** @param {{ id: string, as: Account }} drama @param {File[]} files */
const drop = ({ id, as }, files, once = key()) =>
  call(`POST /api/v1/dramas/${id}/set`, { as, key: once, body: { files } });
/** A draft of a new creator. */
async function mine() {
  const { account: as } = await creator(s, call);
  return { as, id: (await draft(call, as)).id };
}
/** Every row of a drama, whole. @param {string} id */
const rows = async (id) =>
  (
    await s.seed(
      "select row_to_json(e)::text as word from app.episodes e where drama_id = $1 order by id",
      [id],
    )
  ).map(({ word }) => word);

test("VD-602.02 ep1 to ep100 in any order are 100 drafts with their numbers and titles; the same key again: still 100", async () => {
  const drama = await mine();
  const { as, id } = drama;
  const once = key();
  const made = await drop(drama, MIXED, once);
  assert.equal(made.status, 201, made.text);
  const list = (await call(`GET /api/v1/dramas/${id}/episodes`, { as })).body.episodes;
  assert.deepEqual(
    list.map(({ number, title, season, state }) => [number, title, season, state]),
    HUNDRED.map((_, i) => [i + 1, `Raat ${i + 1}`, 1, "draft"]),
  );
  // Each file is told its own episode, so its upload finds the right place.
  assert.deepEqual(
    made.body.files.map(({ name, episode_id }) => [
      name,
      list.find((e) => e.id === episode_id)?.title,
    ]),
    MIXED.map(({ name }) => [name, name.slice(name.indexOf("Raat"), -4)]),
  );
  const again = await drop(drama, MIXED, once);
  assert.deepEqual([again.status, again.text], [201, made.text]);
  assert.equal((await rows(id)).length, 100);
});

test("VD-602.02 a fault at row 60 leaves no row", async () => {
  const drama = await mine();
  await s.seed(`create function public.break_sixty() returns trigger language plpgsql as
    $$ begin if new.number = 60 then raise exception 'planted'; end if; return new; end $$`);
  await s.seed(
    "create trigger break_sixty before insert on app.episodes for each row execute function public.break_sixty()",
  );
  const broken = await drop(drama, MIXED);
  await s.seed("drop trigger break_sixty on app.episodes");
  assert.equal(broken.status, 500);
  assert.deepEqual(await rows(drama.id), []);
  assert.equal((await drop(drama, MIXED)).status, 201, "the same drop goes through afterwards");
});

const UNSURE = ["ep1.mp4", "ep2.mp4", "Episode 2 final.mp4", "Shaadi.mp4", "ep 4-5.mp4"];
test("VD-602.01 a doubtful, a missing and a double number are asked for, and nothing is made before the answer", async () => {
  const drama = await mine();
  const files = UNSURE.map((name) => ({ name }));
  const asked = await drop(drama, files);
  assert.deepEqual([asked.status, asked.body.code], [409, "SET_QUESTIONS"]);
  assert.deepEqual(
    asked.body.questions.map(({ file, doubt, choices }) => [file, doubt, choices]),
    [
      [1, "double", ["skip"]],
      [2, "double", ["skip"]],
      [3, "missing", ["skip"]],
      [4, "doubtful", ["skip"]],
    ],
  );
  assert.deepEqual(await rows(drama.id), []);
  const said = [
    {},
    {},
    { number: 3 },
    { answer: "skip" },
    { number: 4, title: "Milan", season: 2 },
  ];
  const answered = files.map((file, i) => ({ ...file, ...said[i] }));
  const made = await drop(drama, answered);
  assert.equal(made.status, 201, made.text);
  assert.deepEqual(
    made.body.episodes.map(({ number, season, title }) => `${number} ${season} ${title}`),
    ["1 1 ", "2 1 ", "3 1 ", "4 2 Milan"],
  );
  assert.equal(made.body.files[3]?.episode_id, null);
});

/** Ten episodes, the first two of them released. */
async function begun() {
  const drama = await mine();
  const move = mover(call, drama.as, drama.id);
  await slots(call, drama.as, [drama.id, 10]);
  await s.ready(drama.id);
  await move("episodes/release", { from: 1, to: 2 });
  await move("release");
  return { drama, before: await rows(drama.id) };
}
/** @param {number[]} numbers */
const films = (numbers) => numbers.map((n) => ({ name: `ep${n} - Naya ${n}.mp4` }));

test("VD-602.04 five taken numbers are five questions and no silent change; a released one is not renumbered", async () => {
  const { drama, before } = await begun();
  const asked = await drop(drama, films([1, 2, 3, 4, 5, 11, 12]));
  assert.deepEqual([asked.status, asked.body.code], [409, "SET_QUESTIONS"]);
  const all = ["replace", "renumber", "skip"];
  const released = ["replace", "skip"];
  assert.deepEqual(
    asked.body.questions.map(({ number, doubt, choices }) => [number, doubt, choices]),
    [1, 2, 3, 4, 5].map((n) => [n, "taken", n < 3 ? released : all]),
  );
  const forced = await drop(drama, [{ name: "ep1.mp4", answer: "renumber" }]);
  assert.deepEqual([forced.status, forced.body.questions[0]?.choices], [409, released]);
  assert.deepEqual(await rows(drama.id), before);
});

test("VD-602.04 replace keeps the episode and its number, renumber moves the old draft, skip leaves both alone", async () => {
  const { drama, before } = await begun();
  const answers = ["replace", "skip", "renumber", "replace", "skip"];
  const taken = films([1, 2, 3, 4, 5]).map((file, i) => ({ ...file, answer: answers[i] ?? "" }));
  const made = await drop(drama, [...taken, ...films([11, 12])]);
  assert.equal(made.status, 201, made.text);
  const { episodes, files } = made.body;
  assert.equal(
    episodes.map(({ number, title, state }) => `${number}:${title}:${state}`).join(" "),
    "1::published 2::published 3:Naya 3:draft 4::draft 5::draft 6::draft 7::draft 8::draft 9::draft 10::draft 11:Naya 11:draft 12:Naya 12:draft 13::draft",
  );
  const changed = (await rows(drama.id)).filter((row) => !before.includes(row));
  assert.equal(changed.length, 4, "three new ones and the old 3, now 13");
  // A replaced number keeps its episode: the new film goes to the same id.
  const ids = new Map(episodes.map(({ number, id }) => [number, id]));
  assert.deepEqual(
    files.map(({ episode_id }) => episode_id),
    [1, 0, 3, 4, 0, 11, 12].map((n) => ids.get(n) ?? null),
  );
  const old = before.find((row) => row.includes('"number":3,')) ?? "";
  assert.ok(old.includes(String(ids.get(13))), "the old draft of 3 is 13 now");
});

test("VD-602.04 in a drama of two seasons a moved draft and a file without a season stand in the season of their place", async () => {
  const drama = await mine();
  const begin = ["S01E01.mp4", "S01E02.mp4", "S02E03.mp4", "S02E04.mp4"].map((name) => ({ name }));
  assert.equal((await drop(drama, begin)).status, 201);
  const made = await drop(drama, [
    { name: "ep2 - Naya.mp4", answer: "renumber" },
    { name: "ep5.mp4" },
    { name: "S03E06.mp4" },
  ]);
  assert.equal(made.status, 201, made.text);
  assert.deepEqual(
    made.body.episodes.map(({ number, season, title }) => `${number} ${season} ${title}`),
    ["1 1 ", "2 1 Naya", "3 2 ", "4 2 ", "5 2 ", "6 3 ", "7 3 "],
  );
});

test("VD-602.02 nobody else makes a set: a stranger 404, no session 401, an ended session 401, a suspended channel 403", async () => {
  const [{ account: as, channel }, stranger, ended] = [
    await creator(s, call),
    await creator(s, call),
    await s.account(),
  ];
  await s.seed("update app.sessions set revoked_at = now() where account_id = $1", [ended.id]);
  const { id } = await draft(call, as);
  const send = { key: key(), body: { files: [{ name: "ep1.mp4" }] } };
  assert.equal((await call(`POST /api/v1/dramas/${id}/set`, send)).status, 401);
  assert.equal((await drop({ id, as: ended }, [{ name: "ep1.mp4" }])).status, 401);
  const refused = await drop({ id, as: stranger.account }, [{ name: "ep1.mp4" }]);
  assert.equal(refused.body.code, "NOT_FOUND");
  await s.asWorker("update app.channels set state = 'suspended' where id = $1", [channel.id]);
  assert.equal((await drop({ id, as }, [{ name: "ep1.mp4" }])).body.code, "CHANNEL_SUSPENDED");
  assert.deepEqual(await rows(id), []);
});

test("VD-602.02 more than 100 files, a cover and a wrong answer are a 400 that names the row", async () => {
  const drama = await mine();
  const many = Array.from({ length: 101 }, (_, i) => ({ name: `ep${i + 1}.mp4` }));
  assert.equal((await drop(drama, many)).status, 400);
  const cover = await drop(drama, [{ name: "ep1.mp4" }, { name: "ep2.jpg" }]);
  assert.deepEqual(
    [cover.status, cover.body.issues],
    [400, [{ path: "files.1.name", code: "NOT_VIDEO", row: 2 }]],
  );
  const wrong = await drop(drama, [{ name: "ep1.mp4", answer: "delete" }]);
  assert.deepEqual([wrong.status, wrong.body.issues[0]?.row], [400, 1]);
  assert.deepEqual(await rows(drama.id), []);
});
