// VD-711: the media worker asks before it converts (a known abuse file) and before a file may become ready (a copy).
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { copies, film } from "../../../db/test/clips.ts";
import { song, tool, wav } from "../../../db/test/songs.ts";
import * as dbs from "../../../db/testdb.mjs";
import { one, openShop, seed } from "../dist/test/media/shop.js";

const bench = await openShop("copy", dbs);
const { root, admin, put, next, row, stored, logs } = bench;

/** A film as a phone sends it, upright and with sound; `filter` is what a thief did to it. @param {number} seed @param {string} name @param {string} filter */
async function upload(seed, name, filter) {
  const [small = ""] = await copies(root, film(seed, 20), ["original"]);
  const heard = await wav(`${root}/${name}.wav`, song(seed, 20));
  const file = `${root}/${name}.mp4`;
  const codec = ["-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac", "-shortest"];
  await tool("-i", small, "-i", heard, "-vf", `${filter},scale=360:640,fps=24`, ...codec, file);
  return file;
}
/** What the database says about one upload. @param {{ asset: string, episode: string | null }} s */
const facts = async ({ asset, episode }) => ({
  held: (await one(admin, "select held from app.episodes where id = $1", [episode])).held,
  prints: await one(
    admin,
    "select seconds, length(hashes) as pictures, length(sound) as sound, compared_at is not null as compared from app.fingerprints where media_id = $1",
    [asset],
  ),
});

test("VD-711 a file is printed and compared on its way to ready: the first is free, a changed copy of a second account is held with both places", async () => {
  const mine = await put(await upload(1, "mine", "null"));
  assert.equal(await next(), "ready");
  const print = { seconds: 20, pictures: 20 * 24, sound: 20 * 16, compared: true };
  assert.deepEqual(await facts(mine), { held: false, prints: print });
  const theirs = await put(await upload(1, "theirs", "crop=iw*0.9:ih*0.9,hflip"));
  assert.equal(await next(), "ready", "a person can look at all of it");
  assert.deepEqual(await facts(theirs), { held: true, prints: print });
  const match = await one(
    admin,
    "select abs(m.at_second - m.other_second) <= 1 as moment, m.change, f.media_id = $2 as of_mine from app.print_matches m join app.fingerprints f on f.seq = m.other_id where m.media_id = $1",
    [theirs.asset, mine.asset],
  );
  assert.deepEqual(match, { moment: true, change: "mirrored", of_mine: true });
  assert.ok(logs.some((line) => line.includes('"media_compared"') && line.includes('"matches":1')));
});

test("VD-715.07 a file on the list of known abuse is sealed before anything is converted; a person's pass lets it go on", async () => {
  const file = await upload(2, "known", "null");
  const sha = createHash("sha256")
    .update(await readFile(file))
    .digest("hex");
  await admin.query("insert into app.known_files (list, sha256) values ('test', $1)", [sha]);
  const s = await put(file);
  assert.equal(await next(), "review");
  const { state, reason, package: id } = await row(s);
  assert.deepEqual([state, reason, id], ["review", "SAFETY_BLOCKED", null]);
  assert.deepEqual(await stored(`p/${s.drama}`), [], "nothing was converted");
  assert.equal(
    (await one(admin, "select held from app.episodes where id = $1", [s.episode])).held,
    true,
  );
  assert.equal((await one(admin, "select app.frozen($1) as yes", [s.owner])).yes, true);
  const { owner: person } = await seed(admin, { kind: "cover" });
  const pass = "select app.decide_media($1, $2, 'pass', $3) as answer";
  assert.equal((await one(admin, pass, [s.asset, sha, person])).answer, "queued");
  assert.equal(await next(), "ready", "this time the list does not stop it");
  assert.equal((await facts(s)).held, true, "the hold is a decision of its own");
});
