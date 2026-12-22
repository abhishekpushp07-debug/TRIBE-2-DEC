// VD-715.04, VD-715.10: a minor and something sexual in one thing, in its words, its pictures or both, goes to the child safety
// lane. Test cards, harmless words and made-up answers of the models only.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { plain, signOf } from "@tribe/policy";
import * as dbs from "../../../db/testdb.mjs";
import { lab } from "../../../db/test/safety-kit.ts";
import { shift } from "../../../db/test/safety-worker.ts";
import { clip, ffmpeg, openShop, standIn } from "../dist/test/media/shop.js";

await dbs.ensureTemplate();
const clone = await dbs.cloneDb("childlane");
const db = await lab("childlane", clone);
after(() => db.close()); // before the shop drops the database
const { root, put, next, row } = await openShop("childlane", {
  ...dbs,
  cloneDb: () => Promise.resolve(clone),
});
const words = () => shift(db).round({ size: "short" });

/** @typedef {{ title?: string, synopsis?: string, episode?: string, score?: number, young?: boolean, video?: boolean }} Marks */
const cover = `${root}/cover.png`;
await ffmpeg(`-f lavfi -i testsrc2=size=1080x1920 -frames:v 1 ${cover}`);
const film = await clip(`${root}/film.mp4`, { seconds: 2 });
/** Writes the name of the drama's one episode as its creator. @param {Awaited<ReturnType<typeof put>>} s @param {string} name */
function nameEpisode(s, name) {
  const sql =
    s.episode === null
      ? "insert into app.episodes (drama_id, owner_id, number, title) values ($1, $2, 9, $3)"
      : "update app.episodes set title = $3 where drama_id = $1 and owner_id = $2";
  return db.as(s.owner, sql, [s.drama, s.owner, name]);
}
/** One file and the words of its drama, written by its creator, through the whole line. @param {Marks} marks */
async function sent({ title = "T", synopsis = "", episode, score = 0, young = false, video }) {
  const [file, kind, lane] = video === true ? [film, "episode", "long"] : [cover, "cover", "quick"];
  const s = await put(file, { kind });
  const words = "update app.dramas set title = $2, synopsis = $3 where id = $1";
  await db.as(s.owner, words, [s.drama, title, synopsis]);
  if (episode !== undefined) await nameEpisode(s, episode);
  let looks = 0;
  const ages = { name: "made-up", young: () => Promise.resolve(++looks > 0 && young) };
  await next(lane, { judge: standIn(() => score), ages });
  return { ...s, looks, state: (await row(s)).state };
}
/** The open sealed cases about this drama and its episodes, and whether a guest could see anything of it. @param {{ drama: string }} s */
async function lane({ drama }) {
  const [r] = await db.admin(
    `select (select count(*)::int from app.cases c where c.sealed and c.category = 'child_safety' and c.state = 'open' and c.target_id in (d.id, e.id)) as cases,
       d.held or coalesce(e.held, false) as held from app.dramas d left join app.episodes e on e.drama_id = d.id where d.id = $1`,
    [drama],
  );
  return r;
}
const IN = { cases: 1, held: true };
const OUT = { cases: 0, held: false };
const [CHILD, SEXUAL] = ["Bachi", "Nude night"];
/** @type {[string, Marks][]} */
const MINOR = [
  ["a young face", { young: true }],
  ["a child in the title", { title: CHILD }],
  ["a child in the synopsis", { synopsis: CHILD }],
  ["a child in an episode's name", { episode: CHILD }],
];
/** @type {[string, Marks][]} */
const NAKED = [
  ["a nude picture", { score: 0.95 }],
  ["a doubtful picture", { score: 0.4 }],
  ["a sexual title", { title: SEXUAL }],
  ["a sexual synopsis", { synopsis: SEXUAL }],
  ["a sexual episode name", { episode: SEXUAL }],
];
/** @param {(string | undefined)[]} words */
const together = (...words) => words.filter((word) => word !== undefined).join(" ");
/** @param {Marks} a @param {Marks} b @returns {Partial<Marks>} */
const titleOf = (a, b) =>
  (a.title ?? b.title) === undefined ? {} : { title: together(a.title, b.title) };
/** Both marks in one file; words that stand in the same place stand together. @param {Marks} a @param {Marks} b @returns {Marks} */
const mixed = (a, b) => ({
  ...a,
  ...b,
  ...titleOf(a, b),
  synopsis: together(a.synopsis, b.synopsis),
  ...((a.episode ?? b.episode) === undefined ? {} : { episode: together(a.episode, b.episode) }),
});

test("twenty mixes of a minor and something sexual in words and pictures: all in the lane before the file can be ready", async () => {
  for (const [who, minor] of MINOR)
    for (const [what, naked] of NAKED) {
      const s = await sent(mixed(minor, naked));
      const byPicture = minor.young === true || naked.score !== undefined;
      if (!byPicture) await words(); // two words: the round of ten seconds reads them
      assert.deepEqual(await lane(s), IN, `${who}, ${what}`);
      if (naked.score !== undefined) assert.equal(s.state, "review", what);
    }
});

test("four episodes with both marks: in the lane, none of them passed by the machine", async () => {
  for (const marks of [
    { young: true, score: 0.95 },
    { young: true, score: 0.3 },
    { title: CHILD, score: 0.95 },
    { young: true, episode: SEXUAL },
  ]) {
    const s = await sent({ ...marks, video: true });
    assert.deepEqual(await lane(s), IN, JSON.stringify(marks));
    const open = "select state from app.episodes where id = $1 and not held";
    assert.deepEqual(await db.admin(open, [s.episode]), []);
  }
});

/** A person with a public name, who writes under an episode. */
async function writer() {
  const [d, who] = [await db.drama(), await db.person()];
  await db.admin("insert into app.channels (owner_id, name) values ($1, 'W')", [who.id]);
  return { d, who };
}
const POST = `insert into app.comments (id, episode_id, account_id, body, plain, reason)
  values ($1, $2, $3, $4, $5, $6)`;
/** @param {string} id */
const caseOn = (id) =>
  db.admin("select state, outside from app.cases where target_id = $1 and sealed", [id]);

test("three comments, a changed comment and a post about a child: held, in the lane, and back only when a person clears them", async () => {
  const { d, who } = await writer();
  const texts = ["school girl nude", "bachi ka porn", "बच्ची porn"];
  const ids = [];
  for (const text of [...texts, "what a story"]) {
    const id = randomUUID();
    ids.push(id);
    await db.as(who.id, POST, [id, d.episodes[0], who.id, text, plain(text), signOf(text)]);
  }
  const last = String(ids[3]);
  assert.deepEqual(await caseOn(last), []);
  const edit = "update app.comments set body = $2, plain = $3 where id = $1";
  await db.as(who.id, edit, [last, texts[0], plain(String(texts[0]))]);
  for (const id of ids) {
    assert.deepEqual(await caseOn(id), [{ state: "open", outside: "to_assess" }]);
    const guest = await db.as(null, "select id from app.comments where id = $1", [id]);
    assert.deepEqual(guest, []);
  }
  const post = randomUUID();
  const [channel] = await db.admin("select id from app.channels where owner_id = $1", [who.id]);
  await db.as(
    who.id,
    "insert into app.posts (id, channel_id, owner_id, body, plain) values ($1, $2, $3, $4, $5)",
    [post, channel?.id, who.id, texts[1], plain(String(texts[1]))],
  );
  const [found] = await db.admin("select seen from app.cases where target_id = $1 and sealed", [
    channel?.id,
  ]);
  assert.match(String(found?.seen), /bachi ka porn/, "the person reads what was written");

  const keeper = await db.staff("child_safety");
  const [c] = await db.admin("select id from app.cases where target_id = $1", [ids[0]]);
  await db.as(keeper.id, "select app.case_claim($1, 1)", [c?.id]);
  await db.as(keeper.id, "select app.case_decide($1, 2, 'no_breach', false)", [c?.id]);
  const back = await db.as(null, "select id from app.comments where id = any($1)", [ids]);
  assert.deepEqual(back, [{ id: ids[0] }]);
});

test("a title that becomes a child's after its file was doubted, and one that is written in dots: both in the lane", async () => {
  const doubted = await sent({ score: 0.4 });
  assert.deepEqual(await lane(doubted), OUT);
  const rename = "update app.dramas set title = $2 where id = $1";
  await db.as(doubted.owner, rename, [doubted.drama, CHILD]);
  await words();
  assert.deepEqual(await lane(doubted), IN);
  const dotted = await sent({ title: "b.a.c.h.i n.u.d.e" });
  await words();
  assert.deepEqual(await lane(dotted), IN);
  // The same words again open nothing twice, and a round without a change reads nothing.
  await db.as(dotted.owner, rename, [dotted.drama, "bachi nude"]);
  await words();
  assert.deepEqual(await lane(dotted), IN);
});

test("one mark alone never lands there: a family drama passes, plain nudity goes its own way, no face is looked at in a clean picture", async () => {
  const family = await sent({ title: CHILD, synopsis: "a kid", young: true });
  await words();
  assert.deepEqual([await lane(family), family.state, family.looks], [OUT, "ready", 0]);
  const adult = await sent({ score: 0.95 });
  assert.deepEqual([await lane(adult), adult.state, adult.looks > 0], [OUT, "review", true]);
  const word = await sent({ title: SEXUAL });
  await words();
  assert.deepEqual(await lane(word), OUT);
});

test("the age model is away, hangs or answers nonsense: every marked file goes to the lane, a clean one still passes", async () => {
  /** @type {[string, (() => Promise<any>) | null][]} */
  const broken = [
    ["none at all", null],
    ["a crash", () => Promise.reject(new Error("gone"))],
    ["no answer", () => Promise.resolve({})],
    ["a hang", () => Promise.race([])], // it never ends
  ];
  for (const [name, young] of broken) {
    const ages = young === null ? undefined : { name, young };
    const s = await put(cover, { kind: "cover" });
    await next("quick", { judge: standIn(() => 0.4), ages });
    assert.deepEqual(await lane(s), IN, name);
    const clean = await put(cover, { kind: "cover" });
    await next("quick", { judge: standIn(), ages });
    assert.deepEqual([await lane(clean), (await row(clean)).state], [OUT, "ready"], name);
  }
});
