// VD-711.05 to .07 and .10: which uploads the comparison holds, and which it lets pass.
import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import { after, before, test } from "node:test";
import { copies, film, folder, pictures, stills } from "../../../db/test/clips.ts";
import { compared, isHeld } from "../../../db/test/copies.ts";
import { lab } from "../../../db/test/safety-kit.ts";
import { plain } from "../../../db/test/songs.ts";
import { PRINT_FILTER, printOf } from "../dist/src/safety/print.js";

/** @type {import("../../../db/test/safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("holds");
  assert.equal(await db.has("app.sound_uses"), true, "the known sounds have a table");
});
after(() => db.close());

/** The ten kinds of the plan. A logo and a line of text take turns; the dubbed one keeps the pictures. @param {number} work */
const kinds = (work) => ({
  "re-encoded": "re-encoded",
  360: "smaller",
  "10% crop": "cropped",
  border: "border",
  "logo or text": work % 2 === 0 ? "text" : "logo",
  "1.1 speed": "1.1 speed",
  mirrored: "mirrored",
  "new intro": "new intro",
  "30 s part": "30 s part",
  "dubbed sound": "original",
});
/** One film and its ten copies as prints. @param {number} work */
async function changed(work) {
  const dir = await folder();
  const names = ["original", ...new Set(Object.values(kinds(work)))];
  const dirs = await pictures(await copies(dir, film(work, 40), names), PRINT_FILTER);
  const raw = await Promise.all(dirs.map((d) => readFile(`${d}/print.gray`)));
  await rm(dir, { recursive: true });
  /** @param {string} name @param {Int16Array} [pcm] */
  const of = (name, pcm) => printOf(raw[names.indexOf(name)] ?? Buffer.alloc(0), pcm);
  /** @param {string} kind */
  const sound = (kind) => (kind === "dubbed sound" ? plain(5000 + work, 40) : undefined);
  return {
    original: of("original", plain(4000 + work, 40)),
    copied: Object.entries(kinds(work)).map(
      ([kind, name]) => /** @type {const} */ ([kind, of(name, sound(kind))]),
    ),
  };
}

test("VD-711.05 altered copies that a second account uploads are held before release, ten kinds of change", async () => {
  const works = Number(process.env.COPY_WORKS ?? 6);
  const [first, thief] = [await db.drama(0, 0), await db.drama(0, 0)];
  /** @type {Record<string, number>} */
  const held = {};
  for (let work = 1; work <= works; work++) {
    const { original, copied } = await changed(work);
    const mine = await compared(db, { drama: first.id, print: original });
    assert.equal(await isHeld(db, mine.episode), false, "the work itself");
    for (const [kind, made] of copied) {
      const theirs = await compared(db, { drama: thief.id, print: made });
      held[kind] = (held[kind] ?? 0) + Number(await isHeld(db, theirs.episode));
    }
  }
  const all = Object.values(held).reduce((a, b) => a + b, 0);
  console.log("altered copies held", { works, files: works * 10, all, ...held });
  assert.equal(Object.keys(held).length, 10);
  assert.ok(all >= 0.95 * works * 10);
});

test("VD-711.06 honest uploads are not held as copies, a creator's own new upload never is; the closest miss is told", async () => {
  const [clips, accounts] = [Number(process.env.COPY_CLIPS ?? 200), 40];
  const dramas = [];
  for (let i = 0; i < accounts; i++) dramas.push((await db.drama(0, 0)).id);
  let [held, own, closest] = [0, 0, 0];
  for (let n = 0; n < clips; n++) {
    const drama = dramas[n % accounts] ?? "";
    const made = printOf(stills(10_000 + n, 30));
    const { matches, closest: near } = await compared(db, { drama, print: made });
    held += Number(matches.length > 0);
    closest = Math.max(closest, near);
    if (n % 20 !== 0) continue;
    const again = await compared(db, { drama, print: made });
    own += Number(await isHeld(db, again.episode));
  }
  console.log("honest uploads", { clips, accounts, held, own, again: clips / 20, closest, of: 9 });
  assert.ok(held <= clips / 1000);
  assert.equal(own, 0);
});

test("VD-711.07 an intro of 8 s and a song that twenty channels share hold nobody; a stolen episode that begins with the intro is held", async () => {
  const [intro, title] = [stills(20_000, 8), plain(6000, 40)];
  const channels = [];
  for (let i = 0; i < 20; i++) channels.push((await db.drama(0, 0)).id);
  /** @param {number} n */
  const clip = (n) => printOf(Buffer.concat([intro, stills(21_000 + n, 32)]), title);
  let held = 0;
  for (let n = 0; n < 200; n++) {
    const { episode } = await compared(db, {
      drama: channels[n % 20] ?? "",
      print: clip(n),
    });
    held += Number(await isHeld(db, episode));
  }
  assert.equal(held, 0);
  const thief = await db.drama(0, 0);
  const stolen = await compared(db, { drama: thief.id, print: clip(77) });
  assert.equal(await isHeld(db, stolen.episode), true);
  const uses =
    "select count(distinct sound_id)::int as sounds, count(*)::int as uses from app.sound_uses";
  assert.deepEqual(await db.admin(uses), [{ sounds: 1, uses: 201 }], "the song is one known sound");
});

test("VD-711.07 black pictures and a still card that many share are no match", async () => {
  const [a, b] = [await db.drama(0, 0), await db.drama(0, 0)];
  const card = Buffer.concat(Array.from({ length: 30 }, () => stills(20_500, 1)));
  for (const raw of [Buffer.alloc(64 * 64 * 30, 16), card])
    for (const drama of [a.id, b.id]) {
      const { episode } = await compared(db, { drama, print: printOf(raw) });
      assert.equal(await isHeld(db, episode), false);
    }
});
