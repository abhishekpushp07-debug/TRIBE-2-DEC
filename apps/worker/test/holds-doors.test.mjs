// VD-703.03: a file that is held in one place stays private at every other door, with the reason of the first hold.
import assert from "node:assert/strict";
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import * as dbs from "../../../db/testdb.mjs";
import { PRINT_FILTER, bands, fingerprint } from "../dist/src/safety/print.js";
import { asWorker, clip, ffmpeg, openShop, seed } from "../dist/test/media/shop.js";

const { root, admin, pool, put, next, row, stored } = await openShop("doors", dbs);
/** @typedef {import("../dist/test/media/kit.js").Seeded} Seeded */
const worker = asWorker(pool, "doors");
/** @param {string} sql @param {unknown[]} [args] */
const ask = async (sql, args) => (await admin.query(sql, args)).rows;
/** @param {string} kind @param {string | null} id @param {string} rule */
const hold = (kind, id, rule) =>
  worker((c) =>
    c.query("select app.restrict($1, $2, 'hold', 'match', $3, null)", [kind, id, rule]),
  );
/** Another drama of the same creator, still without an episode. @param {Seeded} s */
const another = async (s) => {
  const [d] = await ask(
    `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made)
      select channel_id, owner_id, 'Other', 'hi', '{family}', 'U', false from app.dramas where id = $1 returning id`,
    [s.drama],
  );
  return { ...s, drama: String(d?.id), episode: null };
};
/** Prints as the conversion writes them, of the film that lies at `file`. @param {string} file @param {string} asset */
const printed = async (file, asset) => {
  const dir = `${root}/print-${asset}`;
  await mkdir(dir);
  await ffmpeg(`-i ${file} -vf ${PRINT_FILTER} -f rawvideo ${dir}/print.gray`);
  const { hashes, seconds } = await fingerprint(dir);
  const [about] = await ask("select sha256 from app.media_assets where id = $1", [asset]);
  const save = "select app.save_print($1, $2, $3, $4, $5)";
  await worker((c) => c.query(save, [asset, about?.sha256, seconds, hashes, bands(hashes)]));
};
const film = await clip(`${root}/film.mp4`, { seconds: 3, picture: "mandelbrot" });
/** One second of the film as a picture that somebody could upload. */
const still = `${root}/still.jpg`;
await ffmpeg(`-ss 1 -i ${film} -frames:v 1 -vf scale=720:1280 -q:v 4 ${still}`);
const CASES = "select count(*)::int as n from app.cases";

/** One try at a door: this file goes through the whole line, beside or without the others of its creator.
 * @param {string} file @param {{ beside?: Seeded, kind?: "episode" | "trailer" | "cover" }} [about] */
const tried = async (file, about = {}) => {
  const s = await seed(admin, { ...about, bytes: await readFile(file) });
  await mkdir(`${root}/store/m/${s.drama}`, { recursive: true });
  await copyFile(file, `${root}/store/${s.key}`);
  const cover = about.kind === "cover";
  const answer = await next(cover ? "quick" : "long");
  const { state, reason, package: left } = await row(s);
  const at = await stored(`${cover ? "c" : "p"}/${s.drama}`);
  return { answer, state, reason, left, stored: at };
};

test("the creator tries the same file by 5 doors: each stays private with the reason of the first hold, no new case, and the old case shows the tries", async () => {
  const first = await put(film);
  assert.equal(await next(), "ready");
  await printed(film, first.asset);
  await hold("episode", first.episode, "violence");
  const [before] = await ask(CASES);
  const own = await stored(`p/${first.drama}`);
  const refused = { answer: "refused", state: "rejected", reason: "HELD_VIOLENCE", left: null };
  const beside = { ...first, episode: null };
  assert.deepEqual(await tried(film, { beside }), { ...refused, stored: own }, "a new episode");
  const other = await tried(film, { beside: await another(first) });
  assert.deepEqual(other, { ...refused, stored: [] }, "another drama");
  const trailer = await tried(film, { beside, kind: "trailer" });
  assert.deepEqual(trailer, { ...refused, stored: own }, "a trailer");
  const cover = await tried(still, { beside, kind: "cover" });
  assert.deepEqual(cover, { ...refused, stored: [] }, "a still as the cover");
  const again = await tried(film, { beside: first });
  assert.deepEqual(again, { ...refused, stored: own }, "in place of itself");
  assert.deepEqual(await ask(CASES), [before], "no new case");
  const tries = await ask(
    "select t.door, t.account_id, c.target_id from app.hold_tries t join app.restrictions r on r.id = t.restriction_id join app.cases c on c.id = r.case_id order by t.created_at",
  );
  assert.deepEqual(
    tries.map((t) => t.door),
    ["episode", "episode", "trailer", "cover", "replacement"],
  );
  assert.ok(tries.every((t) => t.account_id === first.owner && t.target_id === first.episode));
  // A stranger with the same bytes meets the same reason; only the rights to a work may be somebody else's.
  assert.deepEqual(await tried(film), { ...refused, stored: [] });
  // Once a person has cleared it, the doors are open again.
  await worker((c) => c.query("select app.lift(r.id, 'CLEARED') from app.restrictions r"));
  assert.equal((await tried(film, { beside, kind: "trailer" })).answer, "ready");
});

test("the rights to a work bind the account that has none: a stranger's own copy goes through the usual line", async () => {
  const clipped = await clip(`${root}/second.mp4`, { seconds: 2, picture: "smptehdbars" });
  const first = await put(clipped);
  assert.equal(await next(), "ready");
  await hold("drama", first.drama, "copyright");
  const mine = await tried(clipped, { beside: await another(first) });
  assert.deepEqual([mine.state, mine.reason], ["rejected", "HELD_COPYRIGHT"]);
  assert.equal((await tried(clipped)).state, "ready");
});

test("a hold that comes while the same file is converted elsewhere: nothing goes live, the package is left to the sweep, and a file of a case about a child names no accusation", async () => {
  const clipped = await clip(`${root}/third.mp4`, { seconds: 2, picture: "rgbtestsrc" });
  const first = await put(clipped);
  assert.equal(await next(), "ready");
  const late = await put(clipped);
  /** The judge is asked in the middle of the conversion. */
  let asked = 0;
  const score = async () => {
    if (asked++ === 0) await hold("episode", first.episode, "child_safety");
    return 0;
  };
  assert.equal(await next("long", { judge: { name: "slow", score } }), "rejected");
  const { state, reason, package: left, stray } = await row(late);
  assert.deepEqual([state, reason, left], ["rejected", "HELD_SAFETY_REVIEW", null]);
  assert.match(String(stray), /^[0-9a-f]{32}$/, "the job names the folder that has to go");
  const [e] = await ask("select media_id from app.episodes where id = $1", [late.episode]);
  assert.equal(e?.media_id, null);
});
